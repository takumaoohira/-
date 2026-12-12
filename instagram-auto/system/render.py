"""キューの draft 投稿を画像・動画にし、自動承認が有効ならチェックを通ったものを ready にする。

- CAROUSEL / IMAGE：原稿を 1080×1350 の画像にする
- REELS：各カットのテロップを 1080×1920 の画像にし、ffmpeg で縦型動画（1カット約3秒）にする

使い方：
  python system/render.py          # 素材が未作成の draft を全て処理
  python system/render.py --id abc123
"""
from __future__ import annotations

import argparse
import html
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from common import MEDIA, lint, load_config, load_queue, save_queue

TEMPLATE = (Path(__file__).parent / "templates" / "slide.html").read_text(encoding="utf-8")
SEC_PER_CUT = 3.2


def fill(tpl: str, **kw) -> str:
    for k, v in kw.items():
        tpl = tpl.replace("{{" + k + "}}", str(v))
    return tpl


def shoot(page, brand: dict, slides: list[dict], i: int, w: int, h: int, extra: str, path: Path) -> None:
    s, n = slides[i - 1], len(slides)
    cls = "cover" if i == 1 else ("last" if i == n and n > 1 else "")
    doc = fill(TEMPLATE, **brand, w=w, h=h, cls=f"{cls} {extra}".strip(),
               no="SAVE & CHECK" if i == 1 else ("FOLLOW" if cls == "last" else f"{i - 1:02d}"),
               title=html.escape(s["title"]), body=html.escape(s["body"]),
               page=f"{i}/{n}" if n > 1 and not extra else "")
    page.set_viewport_size({"width": w, "height": h})
    page.set_content(doc, wait_until="networkidle")
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(path), type="jpeg", quality=92)


def render_images(page, post: dict, brand: dict) -> list[str]:
    slides = post["slides"] if post["type"] == "CAROUSEL" else post["slides"][:1]
    files = []
    for i in range(1, len(slides) + 1):
        name = f"{post['id']}_{i:02d}.jpg"
        shoot(page, brand, slides, i, 1080, 1350, "", MEDIA / name)
        files.append(name)
    return files


def render_reel(page, post: dict, brand: dict) -> list[str]:
    ffmpeg = shutil.which("ffmpeg") or os.environ.get("FFMPEG_PATH")
    if not ffmpeg:
        raise SystemExit("ffmpeg が必要です（GitHub Actions には最初から入っています）")
    slides = post["slides"]
    with tempfile.TemporaryDirectory() as tmp:
        frames = []
        for i in range(1, len(slides) + 1):
            f = Path(tmp) / f"{i:02d}.jpg"
            shoot(page, brand, slides, i, 1080, 1920, "reel", f)
            frames.append(f)
        lst = Path(tmp) / "list.txt"
        lst.write_text("".join(f"file '{f}'\nduration {SEC_PER_CUT}\n" for f in frames) + f"file '{frames[-1]}'\n")
        name = f"{post['id']}_reel.mp4"
        total = SEC_PER_CUT * len(frames)
        # 無音の音声トラック付き・H.264・30fps（Instagram のリール推奨形式）
        subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
                        "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
                        "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                        "-c:a", "aac", "-b:a", "128k", "-t", f"{total:.1f}", "-movflags", "+faststart",
                        str(MEDIA / name)], check=True)
        cover = f"{post['id']}_reel_cover.jpg"
        shutil.copy(frames[0], MEDIA / cover)
    return [name]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--id")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    cfg = load_config()
    brand = {k: cfg["brand"][k] for k in ("bg", "ink", "accent", "handle")}
    queue = load_queue()
    targets = [p for p in queue if p["status"] == "draft" and not p.get("media")
               and (not args.id or p["id"] == args.id)]
    MEDIA.mkdir(exist_ok=True)
    if targets:
        launch = {"executable_path": os.environ["PW_CHROMIUM_PATH"]} if os.environ.get("PW_CHROMIUM_PATH") else {}
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**launch)
            page = browser.new_page()
            for post in targets:
                post["media"] = (render_reel if post["type"] == "REELS" else render_images)(page, post, brand)
                print(f"{post['id']}：{post['media']}")
            browser.close()

    # 自動承認：チェックに通った素材ありの draft を ready に。引っかかったものは下書きのまま理由を残す
    if cfg.get("auto_approve"):
        for post in queue:
            if post["status"] != "draft" or not post.get("media"):
                continue
            problems = lint(post)
            if problems:
                post["error"] = "自動承認を保留：" + "、".join(problems)
                print(f"{post['id']}：{post['error']}")
            else:
                post["status"], post["error"] = "ready", None
                print(f"{post['id']} → ready")
    save_queue(queue)


if __name__ == "__main__":
    main()
