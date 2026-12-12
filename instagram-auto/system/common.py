"""共通処理：設定・投稿キューの読み書き・Instagram API 呼び出し。"""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # instagram-auto/
DATA = ROOT / "data"
MEDIA = ROOT / "media"
QUEUE_PATH = DATA / "queue.json"
INSIGHTS_PATH = DATA / "insights.json"
JST = timezone(timedelta(hours=9))


# ---------- 設定 ----------
def load_config() -> dict:
    """data/config.json を読む（なければ config.example.json）。"""
    for p in (DATA / "config.json", ROOT / "system" / "config.example.json"):
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
    sys.exit("設定ファイルがありません：data/config.json を作成してください")


def env(name: str, required: bool = True) -> str:
    v = os.environ.get(name, "").strip()
    if required and not v:
        sys.exit(f"環境変数 {name} が未設定です（README の『初期設定』を参照）")
    return v


# ---------- 投稿キュー ----------
# 1件の形：
# {id, status(draft|ready|published|failed|skipped), scheduled_at(ISO, JST),
#  type(CAROUSEL|IMAGE|REELS), pillar, hook, slides[{title,body}], caption,
#  hashtags[], is_pr(bool), media[ファイル名], ig_media_id, published_at, error}
def load_queue() -> list[dict]:
    if not QUEUE_PATH.exists():
        return []
    return json.loads(QUEUE_PATH.read_text(encoding="utf-8"))


def save_queue(queue: list[dict]) -> None:
    DATA.mkdir(exist_ok=True)
    queue.sort(key=lambda p: p.get("scheduled_at", ""))
    QUEUE_PATH.write_text(json.dumps(queue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def media_base_url(cfg: dict) -> str:
    """画像の公開 URL。GitHub Actions では MEDIA_BASE_URL（リポジトリの raw URL）が自動で入る。"""
    return (os.environ.get("MEDIA_BASE_URL") or cfg.get("media_base_url", "")).rstrip("/") + "/"


# 自動承認の前に弾く表現（医療効果の断定・誇大表現など）。見つかったら下書きのまま止める
NG_WORDS = ["治る", "治ります", "痩せる", "痩せます", "デトックス", "免疫力が上が", "絶対", "必ず効", "病気が", "完治",
            "最強", "日本一", "No.1", "ナンバーワン"]


def lint(post: dict) -> list[str]:
    text = post.get("caption", "") + "".join(s["title"] + s["body"] for s in post.get("slides", []))
    problems = [f"NG表現「{w}」" for w in NG_WORDS if w in text]
    if post.get("type") == "CAROUSEL" and not 2 <= len(post.get("slides", [])) <= 10:
        problems.append("カルーセルの枚数が 2〜10 枚ではない")
    if len(post.get("caption", "")) > 2000:
        problems.append("キャプションが長すぎる")
    return problems


def now_jst() -> datetime:
    return datetime.now(JST)


def parse_dt(s: str) -> datetime:
    dt = datetime.fromisoformat(s)
    return dt if dt.tzinfo else dt.replace(tzinfo=JST)


def build_caption(post: dict, cfg: dict) -> str:
    """本文＋CTA＋ハッシュタグ。PR投稿は冒頭に【PR】を必ず付ける（ステマ規制対応）。"""
    parts = []
    if post.get("is_pr"):
        parts.append(cfg.get("pr_label", "【PR】"))
    parts.append(post.get("caption", "").strip())
    tags = " ".join("#" + t.lstrip("#") for t in post.get("hashtags", [])[:30])
    if tags:
        parts.append(tags)
    caption = "\n\n".join(p for p in parts if p)
    return caption[:2200]  # Instagram のキャプション上限


# ---------- Instagram API（Instagram ログイン方式） ----------
class InstagramAPI:
    """公式 Instagram API でのコンテンツ公開・インサイト取得のみを行う。
    自動フォロー・自動いいね・自動コメント等は規約違反のため実装しない。"""

    def __init__(self, cfg: dict):
        import requests  # 遅延 import（生成だけなら不要）
        self.s = requests.Session()
        api = cfg.get("instagram_api", {})
        self.base = f"https://{api.get('host', 'graph.instagram.com')}/{api.get('version', 'v24.0')}"
        self.user_id = env("IG_USER_ID")
        self.token = env("IG_ACCESS_TOKEN")

    def _req(self, method: str, path: str, **params) -> dict:
        params["access_token"] = self.token
        r = self.s.request(method, f"{self.base}/{path}", data=params if method == "POST" else None,
                           params=params if method == "GET" else None, timeout=60)
        body = r.json() if r.content else {}
        if r.status_code >= 400 or "error" in body:
            raise RuntimeError(f"Instagram API エラー {r.status_code}: {body.get('error', body)}")
        return body

    # --- 公開 ---
    def _wait_ready(self, container_id: str, timeout: int = 300) -> None:
        end = time.time() + timeout
        while time.time() < end:
            st = self._req("GET", container_id, fields="status_code").get("status_code")
            if st == "FINISHED":
                return
            if st in ("ERROR", "EXPIRED"):
                raise RuntimeError(f"メディア処理に失敗：{st}")
            time.sleep(5)
        raise RuntimeError("メディア処理がタイムアウトしました")

    def _upload_video(self, path: Path, **params) -> str:
        """動画は公開 URL を使わず、ファイルを直接アップロードする（resumable upload）。"""
        cid = self._req("POST", f"{self.user_id}/media", upload_type="resumable", **params)["id"]
        data = path.read_bytes()
        api_ver = self.base.rsplit("/", 1)[1]
        r = self.s.post(f"https://rupload.facebook.com/ig-api-upload/{api_ver}/{cid}", data=data, timeout=300,
                        headers={"Authorization": f"OAuth {self.token}", "offset": "0", "file_size": str(len(data))})
        if r.status_code >= 400:
            raise RuntimeError(f"動画アップロード失敗 {r.status_code}: {r.text[:300]}")
        self._wait_ready(cid, timeout=600)
        return cid

    def publish(self, post_type: str, urls: list[str], caption: str, files: list[Path] | None = None) -> str:
        uid = self.user_id
        if post_type == "CAROUSEL":
            if not 2 <= len(urls) <= 10:
                raise ValueError("カルーセルは画像 2〜10 枚が必要です")
            children = []
            for u in urls:
                kind = {"video_url": u, "media_type": "VIDEO"} if u.endswith(".mp4") else {"image_url": u}
                c = self._req("POST", f"{uid}/media", is_carousel_item="true", **kind)["id"]
                self._wait_ready(c)
                children.append(c)
            cid = self._req("POST", f"{uid}/media", media_type="CAROUSEL",
                            children=",".join(children), caption=caption)["id"]
        elif post_type == "REELS":
            cid = self._upload_video(files[0], media_type="REELS", caption=caption, share_to_feed="true")
        else:
            cid = self._req("POST", f"{uid}/media", image_url=urls[0], caption=caption)["id"]
        self._wait_ready(cid)
        return self._req("POST", f"{uid}/media_publish", creation_id=cid)["id"]

    # --- 分析 ---
    def account(self) -> dict:
        return self._req("GET", self.user_id, fields="username,followers_count,media_count")

    def media_insights(self, media_id: str, metrics: list[str]) -> dict:
        data = self._req("GET", f"{media_id}/insights", metric=",".join(metrics)).get("data", [])
        return {m["name"]: (m.get("values") or [{}])[0].get("value", m.get("total_value", {}).get("value"))
                for m in data}

    def refresh_token(self) -> dict:
        r = self.s.get("https://graph.instagram.com/refresh_access_token",
                       params={"grant_type": "ig_refresh_token", "access_token": self.token}, timeout=30)
        return r.json()
