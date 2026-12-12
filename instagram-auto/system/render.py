"""キューの draft 投稿を画像・動画にし、自動承認が有効ならチェックを通ったものを ready にする。

- CAROUSEL / IMAGE：原稿を 1080×1350 の画像にする
- REELS：各カットのテロップを 1080×1920 の画像にし、ffmpeg で縦型動画（1カット約3秒）にする

使い方：
  python system/render.py          # 素材が未作成の draft を全て処理
  python system/render.py --id abc123
  python system/render.py --force [--id abc123]   # デザイン変更後に作り直す
"""
from __future__ import annotations

import argparse
import html
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from common import MEDIA, lint, load_config, load_queue, save_queue
from illust import pick, svg

TEMPLATE = (Path(__file__).parent / "templates" / "slide.html").read_text(encoding="utf-8")
SEC_PER_CUT = 3.2
# ブランドの補助色（config の brand に soft / mist / sand があればそちらを優先）
EXTRA_COLORS = {"soft": "#F2C7AE", "mist": "#A9C6C8", "sand": "#EADFCB"}
_LEAD_NUM = re.compile(r"^\s*(?:[①-⑳]|\d{1,2}[.．、)]|STEP\s*\d+[：:]?)\s*")


def fill(tpl: str, **kw) -> str:
    for k, v in kw.items():
        tpl = tpl.replace("{{" + k + "}}", str(v))
    return tpl


def rich(text: str) -> str:
    """エスケープした上で **強調** をマーカーに変換する。"""
    return re.sub(r"\*\*(.+?)\*\*", r"<mark>\1</mark>", html.escape(text or ""))


def plain(text: str) -> str:
    return re.sub(r"\*\*(.+?)\*\*", r"\1", text or "")


def strip_num(title: str) -> str:
    return _LEAD_NUM.sub("", title)


CHECK = ('<svg viewBox="0 0 40 40" width="34" height="34"><path d="M8 21 l8 8 16 -18" fill="none" '
         'stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>')


def _items(items: list[str], numbered: bool = False) -> str:
    li = []
    for k, it in enumerate(items, 1):
        mark = f"{k}" if numbered else CHECK
        li.append(f'<li><span class="ic">{mark}</span><span>{rich(it)}</span></li>')
    return f'<ul class="items{" num" if numbered else ""}">{"".join(li)}</ul>'


def _point(s: dict) -> str:
    return f'<div class="pt"><span class="en">Point</span><span>{rich(s["point"])}</span></div>' if s.get("point") else ""


def _bookmark() -> str:
    return ('<svg viewBox="0 0 48 48"><path d="M12 6h24v36l-12-9-12 9z" fill="none" stroke="currentColor" '
            'stroke-width="4" stroke-linejoin="round"/></svg>')


def _follow() -> str:
    return ('<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">'
            '<circle cx="20" cy="16" r="8"/><path d="M6 40c2-8 8-12 14-12s12 4 14 12M38 14v12M32 20h12"/></svg>')


def build(slides: list[dict], i: int, reel: bool, brand: dict) -> tuple[str, str]:
    """i 枚目（1始まり）の HTML 本体と body の class を返す。"""
    s, n = slides[i - 1], len(slides)
    is_cover, is_last = i == 1, i == n and n > 1
    icon = svg(s.get("icon") or ("scene" if is_cover else pick(s["title"], s.get("body", ""))))
    dots = "" if reel or n == 1 else '<div class="dots">' + "".join(
        f'<i class="{"on" if k == i else ""}"></i>' for k in range(1, n + 1)) + "</div>"
    foot = f'<div class="foot"><span class="hd">{html.escape(brand["handle"])}</span>{dots}</div>'
    layout = s.get("layout") or ("cover" if is_cover else "end" if is_last else
                                 "check" if s.get("items") else "compare" if s.get("good") else "point")

    if layout == "cover":
        tag = html.escape(s.get("tag") or ("保存版" if n > 1 else "今日のひとこと"))
        swipe = '<div class="swipe"><b>→</b>SWIPE</div>' if n > 1 and not reel else ""
        art = f'<div class="cv-art"><div class="blob"></div>{icon}</div>'
        top = (f'<div class="cv-top"><span class="pill">{tag}</span>'
               f'<span class="mark en">yoru <i>sauna</i></span></div>')
        if reel:
            inner = f'{art}{top}<h1 class="cv-title">{rich(s["title"])}</h1><p class="cv-sub">{rich(s.get("body", ""))}</p>'
        else:
            inner = f'{top}<h1 class="cv-title">{rich(s["title"])}</h1><p class="cv-sub">{rich(s.get("body", ""))}</p>{art}{swipe}'
        return f'<div class="frame">{inner}</div>{foot}', "cover"

    if layout == "end":
        items = s.get("items")
        if items is None and n >= 4 and not reel:
            items = [plain(strip_num(x["title"])).replace("\n", "") for x in slides[1:-1]][:7]
        lst = ""
        if items:
            lst = '<div class="lbl en">Summary</div>' + _items(items).replace('class="items"', 'class="items two"' if len(items) > 5 else 'class="items"')
        cta = (f'<div class="cta"><div>{_bookmark()}<span>保存して<br>あとで見返す</span></div>'
               f'<div>{_follow()}<span>フォローで<br>毎日チェック</span></div></div>')
        inner = f'{lst}<h2 class="end-title">{rich(s["title"])}</h2><p class="end-body">{rich(s.get("body", ""))}</p>{cta}'
        return f'<div class="frame">{inner}</div>{foot}', "dark"

    title = rich(strip_num(s["title"]))
    num = f'<span class="num en">{html.escape(str(s.get("badge", i - 1)))}</span>'
    if reel:
        inner = f'<div class="art">{icon}</div><div class="tel">{rich(s["title"])}</div>'
        if s.get("body"):
            inner += f'<p class="body">{rich(s["body"])}</p>'
        return f'<div class="frame">{inner}</div>{foot}', ""

    hdr = f'<div class="hdr">{num}<h2>{title}</h2></div><div class="rule"></div>'
    body = f'<p class="body">{rich(s["body"])}</p>' if s.get("body") else ""
    if layout in ("check", "list", "steps"):
        if layout == "steps":
            li = []
            for k, it in enumerate(s.get("items", []), 1):
                head, _, sub = it.partition("｜")
                li.append(f'<li><span class="ic en">{k}</span><span>{rich(head)}'
                          f'{f"<em>{rich(sub)}</em>" if sub else ""}</span></li>')
            lst = f'<ol class="steps">{"".join(li)}</ol>'
        else:
            lst = _items(s.get("items", []), numbered=layout == "list")
        top = f'<div class="row">{body or "<p class=body></p>"}<div class="art sm">{icon}</div></div>' if body else ""
        art = "" if body or s.get("point") else f'<div class="art btm">{icon}</div>'
        inner = f'<div class="chk" style="display:contents">{hdr}{top}{lst}{_point(s)}{art}</div>'
    elif layout == "compare":
        good = "".join(f"<p>{rich(x)}</p>" for x in s.get("good", []))
        bad = "".join(f"<p>{rich(x)}</p>" for x in s.get("bad", []))
        cmp = (f'<div class="cmp"><div class="ok"><h3><span>○</span>{html.escape(s.get("good_label", "おすすめ"))}</h3>{good}</div>'
               f'<div class="ng"><h3><span>×</span>{html.escape(s.get("bad_label", "やりがち"))}</h3>{bad}</div></div>')
        inner = f'{hdr}{body}{cmp}{_point(s)}'
    else:  # point：イラスト＋本文＋POINT
        inner = f'{hdr}<div class="art">{icon}</div>{body}{_point(s)}'
    return f'<div class="frame">{inner}</div>{foot}', ""


def shoot(page, brand: dict, slides: list[dict], i: int, w: int, h: int, reel: bool, path: Path) -> None:
    content, cls = build(slides, i, reel, brand)
    colors = {**EXTRA_COLORS, **{k: v for k, v in brand.items() if k in EXTRA_COLORS}}
    doc = fill(TEMPLATE, **{k: brand[k] for k in ("bg", "ink", "accent")}, **colors, w=w, h=h,
               cls=f"{cls} {'reel' if reel else ''}".strip(), content=content)
    page.set_viewport_size({"width": w, "height": h})
    page.set_content(doc, wait_until="networkidle")
    page.wait_for_function("window.__fit !== undefined", timeout=20000)
    page.screenshot(path=str(path), type="jpeg", quality=92)


def render_images(page, post: dict, brand: dict) -> list[str]:
    slides = post["slides"] if post["type"] == "CAROUSEL" else post["slides"][:1]
    files = []
    for i in range(1, len(slides) + 1):
        name = f"{post['id']}_{i:02d}.jpg"
        shoot(page, brand, slides, i, 1080, 1350, False, MEDIA / name)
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
            shoot(page, brand, slides, i, 1080, 1920, True, f)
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
    ap.add_argument("--force", action="store_true", help="素材があっても作り直す（ready の投稿も対象）")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    cfg = load_config()
    brand = dict(cfg["brand"])
    queue = load_queue()
    if args.force:
        targets = [p for p in queue if p["status"] in ("draft", "ready") and (not args.id or p["id"] == args.id)]
    else:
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
