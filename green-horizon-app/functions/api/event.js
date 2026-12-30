// POST /api/event { ev, src } → 日付・流入元・出来事ごとの回数を1増やす
// IPアドレスや利用者を区別する番号は保存しない。決められた値以外は受け付けない。
import { json, readJson } from "../_lib.js";
import EVENTS from "../_data/events.js";

const SOURCES = ["x", "instagram", "share", "line", "tiktok", "youtube", "qr", "direct"];

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "許可されていない送信元です" }, 403);
  const b = await readJson(request);
  if (!b || !EVENTS.includes(b.ev)) return json({ error: "不正な値です" }, 400);
  const src = SOURCES.includes(b.src) ? b.src : "other";
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 日本時間
  try {
    await env.DB.prepare(
      "INSERT INTO stats (day, src, ev, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, src, ev) DO UPDATE SET n = n + 1"
    ).bind(day, src, b.ev).run();
  } catch (e) {
    console.error("集計の記録に失敗", e.message); // 集計の失敗でゲームは止めない
  }
  return new Response(null, { status: 204 });
}
