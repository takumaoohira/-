"""予定時刻を過ぎた ready 投稿を Instagram 公式 API で公開する。GitHub Actions から毎時実行する想定。

- 予定から 6 時間以上過ぎた投稿（設定前に予定日が過ぎた等）は一気に連投せず、次の空き枠に自動で付け替える
- 失敗した投稿があると終了コード 1 で終わる（GitHub から失敗のお知らせメールが届く）

  python system/publish.py            # 期限の来た ready を公開
  python system/publish.py --dry-run  # 何が投稿されるかだけ表示
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta

from common import (JST, MEDIA, InstagramAPI, build_caption, load_config, load_queue, media_base_url,
                    now_jst, parse_dt, save_queue)

GRACE = timedelta(hours=6)


def reschedule_overdue(cfg: dict, q: list[dict]) -> int:
    now = now_jst()
    overdue = sorted((p for p in q if p["status"] == "ready" and parse_dt(p["scheduled_at"]) < now - GRACE),
                     key=lambda p: p["scheduled_at"])
    if not overdue:
        return 0
    taken = {parse_dt(p["scheduled_at"]).date() for p in q
             if p["status"] in ("draft", "ready") and p not in overdue and parse_dt(p["scheduled_at"]) >= now}
    times = cfg["schedule"]["times"]
    day = now.date()
    for p in overdue:
        while True:
            hh, mm = map(int, times[day.toordinal() % len(times)].split(":"))
            slot = datetime(day.year, day.month, day.day, hh, mm, tzinfo=JST)
            if slot > now and day not in taken:
                break
            day += timedelta(days=1)
        p["scheduled_at"] = slot.isoformat()
        taken.add(day)
    return len(overdue)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--max", type=int, default=1, help="1回の実行で公開する上限（連投防止）")
    a = ap.parse_args()

    cfg = load_config()
    q = load_queue()
    moved = reschedule_overdue(cfg, q)
    if moved:
        print(f"予定を過ぎていた {moved} 件を次の空き枠に付け替えました")
    due = [p for p in q if p["status"] == "ready" and parse_dt(p["scheduled_at"]) <= now_jst()][: a.max]
    if not due:
        print("公開予定の投稿はありません。")
        if moved and not a.dry_run:
            save_queue(q)
        return
    base = media_base_url(cfg)
    if "<" in base and not a.dry_run:
        raise SystemExit("画像の公開 URL（MEDIA_BASE_URL か config の media_base_url）が未設定です。")

    api = None if a.dry_run else InstagramAPI(cfg)
    failed = False
    for p in due:
        caption = build_caption(p, cfg)
        urls = [base + f for f in p["media"]]
        if a.dry_run:
            print(f"--- {p['id']} {p['type']} {urls}\n{caption}\n")
            continue
        try:
            p["ig_media_id"] = api.publish(p["type"], urls, caption, files=[MEDIA / f for f in p["media"]])
            p["status"], p["published_at"], p["error"] = "published", now_jst().isoformat(), None
            print(f"公開しました：{p['id']} → {p['ig_media_id']}")
        except Exception as e:  # 1件の失敗で他を止めない
            p["status"], p["error"] = "failed", str(e)[:500]
            failed = True
            print(f"失敗：{p['id']}：{e}")
    if not a.dry_run:
        save_queue(q)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
