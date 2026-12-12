"""Claude で1週間分の投稿案（カルーセル原稿・リール台本・キャプション・ハッシュタグ）を作り、キューに追加する。

使い方：
  python system/generate.py            # 設定の posts_per_week 件を追加
  python system/generate.py --count 3  # 件数指定
  python system/generate.py --dry-run  # 生成結果を表示するだけ
"""
from __future__ import annotations

import argparse
import json
import uuid
from datetime import datetime, timedelta

import anthropic

from common import JST, INSIGHTS_PATH, load_config, load_queue, now_jst, parse_dt, save_queue

POST_SCHEMA = {
    "type": "object",
    "properties": {
        "posts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": ["CAROUSEL", "REELS", "IMAGE"]},
                    "pillar": {"type": "string"},
                    "hook": {"type": "string", "description": "1枚目／冒頭1秒で止める一言（20字以内）"},
                    "slides": {
                        "type": "array",
                        "description": "CAROUSEL は 5〜8 枚（1枚目=hook、最後=保存/フォロー誘導）。REELS は文字だけの縦型動画として自動生成されるので、4〜6 カットのテロップ（title=大きな文字 15 字以内、body=補足 40 字以内、撮影指示は書かない。最後のカットは保存/フォロー誘導）。IMAGE は 1 枚",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": {"type": "string", "description": "**強調** でマーカー"},
                                "body": {"type": "string"},
                                "icon": {"type": "string", "description": "イラストのキー（system/DESIGN.md）"},
                                "point": {"type": "string", "description": "Point ボックスの具体的な一言（35字以内）"},
                                "items": {"type": "array", "items": {"type": "string"}, "description": "箇条書き 3〜5 個"},
                                "layout": {"type": "string", "enum": ["point", "check", "list", "steps", "compare"]},
                                "tag": {"type": "string", "description": "1枚目の左上ラベル"},
                            },
                            "required": ["title", "body"],
                            "additionalProperties": False,
                        },
                    },
                    "caption": {"type": "string", "description": "300〜800字。1行目で要点、最後に保存・フォロー・リンク誘導"},
                    "hashtags": {"type": "array", "items": {"type": "string"}, "description": "8〜15個。# は付けない"},
                    "is_pr": {"type": "boolean", "description": "アフィリエイト・PR を含むなら true"},
                    "visual_notes": {"type": "string", "description": "あとで実写素材に差し替える場合の撮影アイデア（任意。自動投稿には使わない）"},
                },
                "required": ["type", "pillar", "hook", "slides", "caption", "hashtags", "is_pr", "visual_notes"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["posts"],
    "additionalProperties": False,
}

SYSTEM = """あなたは日本の Instagram 運用のプロ編集者です。保存・シェアされる実用的な投稿を作ります。
守ること：
- 事実（料金・営業時間・住所など）は断定しない。必要なら「最新情報は公式で確認」と添える。
- 誇大表現・医療効果の断定（「治る」「痩せる」等）をしない。
- アフィリエイトや PR を含む投稿は is_pr を true にする（キャプション冒頭の【PR】表記はシステムが付ける）。
- 他者の著作物・画像の無断利用を前提にしない。
- 過去の投稿と同じ切り口を繰り返さない。成果の良かった型は活かす。
- スライドは 1枚1メッセージ。各スライドに icon と point を付け、途中に 1枚 steps / check / compare の図解を入れる。
  タイトルの肝の言葉は **強調**。使えるイラストのキー：scene sauna stove thermo cold shower chair rest towel hat
  bucket water clock yen food book train moon sun snow calendar check bag phone chat caution cycle hairtie skincare shirt"""


def performance_summary() -> str:
    if not INSIGHTS_PATH.exists():
        return "（まだ分析データなし）"
    data = json.loads(INSIGHTS_PATH.read_text(encoding="utf-8")).get("posts", [])
    rows = sorted(data, key=lambda r: (r.get("saved") or 0) + (r.get("shares") or 0), reverse=True)
    lines = [f"- [{r.get('type')}] {r.get('hook')}：保存{r.get('saved')} シェア{r.get('shares')} リーチ{r.get('reach')}"
             for r in rows[:5]]
    worst = [f"- [{r.get('type')}] {r.get('hook')}：リーチ{r.get('reach')}" for r in rows[-3:]] if len(rows) > 5 else []
    return "成果上位：\n" + "\n".join(lines) + ("\n成果下位：\n" + "\n".join(worst) if worst else "")


def next_slots(cfg: dict, queue: list[dict], count: int) -> list[str]:
    """既存キューの最後の予定の後から、設定の投稿時刻で空き枠を作る（1日1枠・時刻はローテーション）。"""
    times = cfg["schedule"]["times"]
    pending = [parse_dt(p["scheduled_at"]) for p in queue if p.get("status") in ("draft", "ready")]
    start = max(pending + [now_jst()]).date() + timedelta(days=1)
    per_day = max(1, round(cfg["schedule"]["posts_per_week"] / 7))
    slots, day = [], start
    while len(slots) < count:
        for i in range(per_day):
            t = times[(day.toordinal() + i) % len(times)]
            hh, mm = map(int, t.split(":"))
            slots.append(datetime(day.year, day.month, day.day, hh, mm, tzinfo=JST).isoformat())
        day += timedelta(days=1)
    return slots[:count]


def generate(cfg: dict, queue: list[dict], count: int) -> list[dict]:
    recent = [p.get("hook", "") for p in queue[-40:]]
    brief = {
        "アカウント": cfg["account"],
        "投稿の柱と比率": cfg["pillars"],
        "収益化の導線": cfg["monetization"],
        "形式の比率": cfg["schedule"]["type_mix"],
        "作る件数": count,
        "最近の投稿の hook（重複禁止）": recent,
        "過去の成果": performance_summary(),
    }
    client = anthropic.Anthropic()
    resp = client.beta.messages.create(
        model=cfg["claude"]["model"],
        max_tokens=16000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM,
        output_config={
            "effort": cfg["claude"].get("effort", "medium"),
            "format": {"type": "json_schema", "schema": POST_SCHEMA},
        },
        messages=[{"role": "user", "content": "次の条件で投稿案を作ってください。\n"
                   + json.dumps(brief, ensure_ascii=False, indent=2)}],
    )
    if resp.stop_reason == "refusal":
        raise SystemExit("生成が拒否されました。設定内容を見直してください。")
    if resp.stop_reason == "max_tokens":
        raise SystemExit("出力が途中で切れました。--count を減らして再実行してください。")
    text = next(b.text for b in resp.content if b.type == "text")
    return json.loads(text)["posts"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", type=int)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    cfg = load_config()
    queue = load_queue()
    count = args.count or cfg["schedule"]["posts_per_week"]
    posts = generate(cfg, queue, count)
    slots = next_slots(cfg, queue, len(posts))
    for post, slot in zip(posts, slots):
        post.update(id=uuid.uuid4().hex[:8], status="draft", scheduled_at=slot, media=[],
                    ig_media_id=None, published_at=None, error=None)
    if args.dry_run:
        print(json.dumps(posts, ensure_ascii=False, indent=2))
        return
    save_queue(queue + posts)
    print(f"{len(posts)} 件をキューに追加しました（status=draft）。次は render.py で画像化。")


if __name__ == "__main__":
    main()
