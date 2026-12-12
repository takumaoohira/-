"""draft 投稿の確認・承認（ready 化）・スキップ・リール素材の紐付け。

  python system/approve.py --list                 # draft／ready の一覧
  python system/approve.py --show abc123          # 1件の中身を表示
  python system/approve.py abc123 def456          # ready にする
  python system/approve.py --all                  # 画像のある draft を全て ready
  python system/approve.py --skip abc123          # 投稿しない
  python system/approve.py --media abc123 reel.mp4  # media/ に置いた素材を紐付け
"""
from __future__ import annotations

import argparse
import json

from common import MEDIA, load_queue, save_queue


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--show")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--skip", nargs="+")
    ap.add_argument("--media", nargs="+", metavar=("ID", "FILE"))
    a = ap.parse_args()
    q = load_queue()
    by_id = {p["id"]: p for p in q}

    if a.list:
        for p in q:
            if p["status"] in ("draft", "ready"):
                print(f"{p['id']}  {p['status']:<6} {p['scheduled_at'][:16]}  {p['type']:<8} "
                      f"画像{len(p.get('media', []))}  {p['hook']}")
        return
    if a.show:
        print(json.dumps(by_id[a.show], ensure_ascii=False, indent=2))
        return
    if a.media:
        pid, *files = a.media
        missing = [f for f in files if not (MEDIA / f).exists()]
        if missing:
            raise SystemExit(f"media/ にありません：{missing}")
        by_id[pid]["media"] = files
        print(f"{pid} に {files} を紐付けました")
    for pid in a.skip or []:
        by_id[pid]["status"] = "skipped"
        print(f"{pid} をスキップ")
    targets = [p for p in q if p["status"] == "draft"] if a.all else [by_id[i] for i in a.ids]
    for p in targets:
        if not p.get("media"):
            print(f"{p['id']}：素材がないため承認できません（render.py か --media で用意）")
            continue
        p["status"] = "ready"
        print(f"{p['id']} → ready（{p['scheduled_at'][:16]} に投稿）")
    save_queue(q)


if __name__ == "__main__":
    main()
