"""予定時刻を過ぎた ready 投稿を Instagram 公式 API で公開する。GitHub Actions から毎時実行する想定。

  python system/publish.py            # 期限の来た ready を公開（1回の実行で最大 max 件）
  python system/publish.py --dry-run  # 何が投稿されるかだけ表示
"""
from __future__ import annotations

import argparse

from common import InstagramAPI, build_caption, load_config, load_queue, now_jst, parse_dt, save_queue


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--max", type=int, default=2, help="1回の実行で公開する上限（連投防止）")
    a = ap.parse_args()

    cfg = load_config()
    q = load_queue()
    due = [p for p in q if p["status"] == "ready" and parse_dt(p["scheduled_at"]) <= now_jst()][: a.max]
    if not due:
        print("公開予定の投稿はありません。")
        return
    base = cfg["media_base_url"].rstrip("/") + "/"
    if "<" in base and not a.dry_run:
        raise SystemExit("config の media_base_url を公開 URL に設定してください。")

    api = None if a.dry_run else InstagramAPI(cfg)
    for p in due:
        caption = build_caption(p, cfg)
        urls = [base + f for f in p["media"]]
        if a.dry_run:
            print(f"--- {p['id']} {p['type']} {urls}\n{caption}\n")
            continue
        try:
            p["ig_media_id"] = api.publish(p["type"], urls, caption)
            p["status"], p["published_at"], p["error"] = "published", now_jst().isoformat(), None
            print(f"公開しました：{p['id']} → {p['ig_media_id']}")
        except Exception as e:  # 1件の失敗で他を止めない
            p["status"], p["error"] = "failed", str(e)[:500]
            print(f"失敗：{p['id']}：{e}")
    if not a.dry_run:
        save_queue(q)


if __name__ == "__main__":
    main()
