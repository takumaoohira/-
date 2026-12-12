"""手動投稿モード：毎日1本を用意して「今日の投稿」ページ（today/README.md）を作る。

毎朝の予約タスク（Claude）がこの順に使う：
  python system/daily.py status            # 今日の投稿の有無、おすすめの柱・形式、最近の hook、メモを表示
  python system/daily.py add post.json     # Claude が書いた投稿（JSON）をチェックして今日の分として追加 → 画像/動画化 → ページ作成
  python system/daily.py page [--date YYYY-MM-DD]   # 今日の投稿ページだけ作り直す

post.json の形（generate.py と同じ項目）：
  {"type": "CAROUSEL|REELS|IMAGE", "pillar": "...", "hook": "...",
   "slides": [{"title": "...", "body": "...", "icon": "...", "point": "...", "items": [...], "layout": "..."}],
   "caption": "...", "hashtags": ["..."], "is_pr": false, "visual_notes": "..."}
  スライドの項目（イラスト・Point・チェックリスト・手順・比較など）は system/DESIGN.md を参照。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import uuid
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

from common import DATA, JST, ROOT, build_caption, lint, load_config, load_queue, now_jst, parse_dt, save_queue

TODAY_DIR = ROOT / "today"
NOTES = DATA / "notes.md"
REPO_BLOB = "https://github.com/takumaoohira/-/blob/claude/mont-saint-michel-game/instagram-auto"
REPO_RAW = "https://raw.githubusercontent.com/takumaoohira/-/claude/mont-saint-michel-game/instagram-auto"
WEEKDAY = "月火水木金土日"


def post_for(q: list[dict], d: date) -> dict | None:
    for p in q:
        if p.get("status") in ("ready", "draft", "published") and parse_dt(p["scheduled_at"]).date() == d:
            return p
    return None


def suggest(cfg: dict, q: list[dict]) -> tuple[str, str]:
    """直近14本の偏りから、次に作るべき柱と形式を選ぶ。"""
    recent = [p for p in q if p.get("status") != "skipped"][-14:]
    n = len(recent) + 1
    pc, tc = Counter(p.get("pillar", "") for p in recent), Counter(p.get("type") for p in recent)

    def short(name: str) -> str:
        return name.split("（")[0]

    pillar = max(cfg["pillars"], key=lambda x: x["ratio"] * n - sum(v for k, v in pc.items() if short(k) == short(x["name"])))
    mix = cfg["schedule"]["type_mix"]
    typ = max(mix, key=lambda t: mix[t] * n - tc.get(t, 0))
    return short(pillar["name"]), typ


def cmd_status(cfg: dict, q: list[dict]) -> None:
    today = now_jst().date()
    p = post_for(q, today)
    print(f"今日：{today}（{WEEKDAY[today.weekday()]}）")
    if p:
        print(f"今日の投稿はすでにあります：{p['id']}「{p['hook']}」→ 新しく作る必要はありません（page だけ実行）")
    else:
        pillar, typ = suggest(cfg, q)
        print(f"今日の投稿はまだありません → 作成してください\nおすすめの柱：{pillar}\nおすすめの形式：{typ}")
    print("\n最近の hook（重複禁止）：")
    for x in q[-30:]:
        print(f"  - [{x.get('type')}/{x.get('pillar', '').split('（')[0]}] {x.get('hook')}")
    print("\nアカウント設定：")
    print(json.dumps({"account": cfg["account"], "pillars": cfg["pillars"], "monetization": cfg["monetization"]},
                     ensure_ascii=False, indent=2))
    design = Path(__file__).parent / "DESIGN.md"
    if design.exists() and not p:
        print("\n" + design.read_text(encoding="utf-8"))
    if NOTES.exists():
        print("\n運用メモ（成果・オーナーからの要望）：\n" + NOTES.read_text(encoding="utf-8"))


def cmd_add(cfg: dict, q: list[dict], path: str) -> None:
    today = now_jst().date()
    if post_for(q, today):
        sys.exit("今日の投稿はすでにあります。")
    post = json.loads(Path(path).read_text(encoding="utf-8"))
    need = ["type", "pillar", "hook", "slides", "caption", "hashtags"]
    missing = [k for k in need if not post.get(k)]
    if missing:
        sys.exit(f"項目が足りません：{missing}")
    if post["type"] not in ("CAROUSEL", "REELS", "IMAGE"):
        sys.exit("type は CAROUSEL / REELS / IMAGE のどれか")
    problems = lint(post)
    if problems:
        sys.exit("チェックで止まりました（直して再実行）：" + "、".join(problems))
    times = cfg["schedule"]["times"]
    hh, mm = map(int, times[today.toordinal() % len(times)].split(":"))
    post.update(id=f"d{today:%m%d}", status="draft", is_pr=bool(post.get("is_pr")),
                scheduled_at=datetime(today.year, today.month, today.day, hh, mm, tzinfo=JST).isoformat(),
                media=[], ig_media_id=None, published_at=None, error=None)
    post.setdefault("visual_notes", "")
    save_queue(q + [post])
    print(f"追加しました：{post['id']}")
    subprocess.run([sys.executable, str(Path(__file__).parent / "render.py"), "--id", post["id"]], check=True)
    q2 = load_queue()
    for x in q2:
        if x["id"] == post["id"] and x["status"] == "draft" and x.get("media"):
            x["status"] = "ready"
    save_queue(q2)
    cmd_page(cfg, q2, today)


def cmd_page(cfg: dict, q: list[dict], d: date) -> None:
    TODAY_DIR.mkdir(exist_ok=True)
    p = post_for(q, d)
    head = f"# 今日の投稿　{d.month}/{d.day}（{WEEKDAY[d.weekday()]}）\n\n"
    if not p:
        body = "今日の投稿はまだ準備できていません。毎朝 6 時に自動で作成されます。\n"
    else:
        t = parse_dt(p["scheduled_at"])
        kind = {"CAROUSEL": f"カルーセル（{len(p['media'])}枚）", "REELS": "リール", "IMAGE": "画像 1 枚"}[p["type"]]
        lines = [f"## {p['hook']}", "",
                 f"- **おすすめ投稿時間**：{t:%H:%M}ごろ", f"- **形式**：{kind}", f"- **テーマ**：{p.get('pillar', '').split('（')[0]}"]
        if p.get("is_pr"):
            lines.append("- **PR 投稿**：キャプション冒頭の【PR】は消さないでください")
        lines += ["", "## 1. 素材を保存", ""]
        if p["type"] == "REELS":
            lines += [f"[▶ 動画をダウンロード]({REPO_RAW}/media/{p['media'][0]})", "",
                      "iPhone：リンクを開く →「ダウンロード」→「ファイル」アプリで動画を開く → 共有ボタン →「ビデオを保存」で写真に入ります。", "",
                      f"![表紙](../media/{p['id']}_reel_cover.jpg)", "",
                      "投稿するときに Instagram の音楽（落ち着いた曲・音量は小さめ）を付けると伸びやすくなります。"]
        else:
            lines.append("画像を長押し →「写真に保存」。**上から順番に**保存すると、投稿時の並びがそのままになります。")
            for i, f in enumerate(p["media"], 1):
                lines += ["", f"**{i}枚目**", "", f"![{i}枚目](../media/{f})"]
        lines += ["", "## 2. キャプションをコピー", "", "右上のコピーボタンでまとめてコピーできます。", "",
                  "```text", build_caption(p, cfg), "```", "",
                  "## 3. 投稿", "", "1. Instagram で ＋ →「投稿」（リールなら「リール」）",
                  "2. 保存した素材を選ぶ（カルーセルは「複数を選択」で 1 枚目から順に）",
                  "3. キャプションを貼り付けて「シェア」", "4. 投稿後 1 時間は、コメントへの返信と同じジャンルの投稿へのコメントを",
                  ""]
        if p.get("visual_notes") and "自動生成" not in p["visual_notes"] and "システムが作成" not in p["visual_notes"]:
            lines += ["## メモ", "", p["visual_notes"], ""]
        body = "\n".join(lines)
    upcoming = [x for x in q if x.get("status") in ("ready", "draft") and parse_dt(x["scheduled_at"]).date() > d][:3]
    tail = ""
    if upcoming:
        tail = "\n---\n\n**この先の予定**\n\n" + "\n".join(
            f"- {parse_dt(x['scheduled_at']):%m/%d}　{x['hook']}" for x in upcoming) + "\n"
    (TODAY_DIR / "README.md").write_text(head + body + tail, encoding="utf-8")
    print(f"ページを作成しました：{REPO_BLOB}/today/README.md")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["status", "add", "page"])
    ap.add_argument("file", nargs="?")
    ap.add_argument("--date")
    a = ap.parse_args()
    cfg, q = load_config(), load_queue()
    if a.cmd == "status":
        cmd_status(cfg, q)
    elif a.cmd == "add":
        if not a.file:
            sys.exit("post.json を指定してください")
        cmd_add(cfg, q, a.file)
    else:
        cmd_page(cfg, q, date.fromisoformat(a.date) if a.date else now_jst().date())


if __name__ == "__main__":
    main()
