"""公開済み投稿の成果とフォロワー数を取得して data/insights.json に保存し、週次レポートを表示する。
保存された成果は generate.py が次の投稿案づくりに使う（成果の良い型を伸ばす学習ループ）。

  python system/insights.py
  python system/insights.py --refresh-token   # 長期トークン（60日）の更新。月1回目安
"""
from __future__ import annotations

import argparse
import json

from common import INSIGHTS_PATH, InstagramAPI, load_config, load_queue, now_jst


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh-token", action="store_true")
    ap.add_argument("--raw", action="store_true", help="新しいトークンだけを出力（自動更新用）")
    a = ap.parse_args()
    cfg = load_config()
    api = InstagramAPI(cfg)

    if a.refresh_token:
        r = api.refresh_token()
        if a.raw:
            if "access_token" not in r:
                raise SystemExit(f"トークン更新に失敗：{r}")
            print(r["access_token"])
            return
        if "access_token" in r:
            print(f"新しいトークンを取得しました（有効 {r.get('expires_in', 0) // 86400} 日）。"
                  "GitHub の Secrets『IG_ACCESS_TOKEN』を更新してください。")
            print(r["access_token"])
        else:
            print(r)
        return

    old = json.loads(INSIGHTS_PATH.read_text(encoding="utf-8")) if INSIGHTS_PATH.exists() else {}
    acct = api.account()
    history = old.get("followers_history", [])
    history.append({"date": now_jst().date().isoformat(), "followers": acct.get("followers_count")})
    history = list({h["date"]: h for h in history}.values())[-400:]

    metrics = cfg["instagram_api"]["insight_metrics"]
    rows = []
    for p in load_queue():
        if p["status"] != "published" or not p.get("ig_media_id"):
            continue
        try:
            m = api.media_insights(p["ig_media_id"], metrics)
        except Exception as e:
            m = {"error": str(e)[:200]}
        reach = m.get("reach") or 0
        rows.append({"id": p["id"], "type": p["type"], "pillar": p.get("pillar"), "hook": p.get("hook"),
                     "is_pr": p.get("is_pr"), "published_at": p["published_at"], **m,
                     "save_rate": round((m.get("saved") or 0) / reach * 100, 2) if reach else None})

    INSIGHTS_PATH.write_text(json.dumps({"updated_at": now_jst().isoformat(), "account": acct,
                                         "followers_history": history, "posts": rows},
                                        ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"@{acct.get('username')}  フォロワー {acct.get('followers_count')}  投稿 {acct.get('media_count')}")
    if len(history) >= 8:
        print(f"直近7日の増加：{(history[-1]['followers'] or 0) - (history[-8]['followers'] or 0):+}")
    by_pillar: dict[str, list] = {}
    for r in rows:
        by_pillar.setdefault(r.get("pillar") or "-", []).append(r)
    print("\n柱別 平均（リーチ／保存率%）")
    for k, v in by_pillar.items():
        reach = sum(r.get("reach") or 0 for r in v) / len(v)
        sr = [r["save_rate"] for r in v if r.get("save_rate") is not None]
        print(f"  {k}：{reach:.0f} ／ {sum(sr) / len(sr) if sr else 0:.2f}%（{len(v)}件）")
    print("\n保存数トップ3")
    for r in sorted(rows, key=lambda r: r.get("saved") or 0, reverse=True)[:3]:
        print(f"  {r['hook']}（保存 {r.get('saved')} / リーチ {r.get('reach')}）")


if __name__ == "__main__":
    main()
