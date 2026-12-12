"""キューの draft 投稿のうち、カルーセル／画像投稿の原稿をブランド統一の画像（1080×1350）にする。
リールは動画素材が必要なため、visual_notes を見て撮影・編集し、media/ に置いて手動で紐付ける。

使い方：
  python system/render.py          # 画像が未作成の draft を全て画像化
  python system/render.py --id abc123
"""
from __future__ import annotations

import argparse
import html
import os
from pathlib import Path

from common import MEDIA, load_config, load_queue, save_queue

TEMPLATE = (Path(__file__).parent / "templates" / "slide.html").read_text(encoding="utf-8")


def fill(tpl: str, **kw) -> str:
    for k, v in kw.items():
        tpl = tpl.replace("{{" + k + "}}", str(v))
    return tpl


def render_post(page, post: dict, brand: dict) -> list[str]:
    slides = post["slides"] if post["type"] == "CAROUSEL" else post["slides"][:1]
    files = []
    for i, s in enumerate(slides, 1):
        cls = "cover" if i == 1 else ("last" if i == len(slides) and len(slides) > 1 else "")
        doc = fill(TEMPLATE, **brand, cls=cls,
                   no="SAVE & CHECK" if i == 1 else ("FOLLOW" if cls == "last" else f"{i - 1:02d}"),
                   title=html.escape(s["title"]), body=html.escape(s["body"]),
                   page=f"{i}/{len(slides)}" if len(slides) > 1 else "")
        page.set_content(doc, wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        name = f"{post['id']}_{i:02d}.jpg"
        page.screenshot(path=str(MEDIA / name), type="jpeg", quality=92)  # Instagram は JPEG 推奨
        files.append(name)
    return files


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--id")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    cfg = load_config()
    brand = {k: cfg["brand"][k] for k in ("bg", "ink", "accent", "handle")}
    queue = load_queue()
    targets = [p for p in queue if p["status"] == "draft" and p["type"] in ("CAROUSEL", "IMAGE")
               and not p.get("media") and (not args.id or p["id"] == args.id)]
    if not targets:
        print("画像化する投稿はありません。")
        return
    MEDIA.mkdir(exist_ok=True)
    launch = {"executable_path": os.environ["PW_CHROMIUM_PATH"]} if os.environ.get("PW_CHROMIUM_PATH") else {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(**launch)
        page = browser.new_page(viewport={"width": 1080, "height": 1350})
        for post in targets:
            post["media"] = render_post(page, post, brand)
            if cfg.get("auto_approve"):
                post["status"] = "ready"
            print(f"{post['id']}：{len(post['media'])} 枚 → media/")
        browser.close()
    save_queue(queue)
    if not cfg.get("auto_approve"):
        print("内容を確認したら approve.py で ready にしてください。")


if __name__ == "__main__":
    main()
