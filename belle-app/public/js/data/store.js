// 保存層。フェーズ1は端末内（localStorage）。デモとマイデータは別キーに保存し、混ざらないようにする。
// 将来クラウド同期する場合も、このインターフェース（load / save / clear）を差し替える。
import { migrate, emptyState } from './schema.js';
import { demoState } from './demo-seed.js';

const PREFIX = 'belle:v1:';
const MODE_KEY = `${PREFIX}mode`;

function storage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function loadMode() {
  const v = storage()?.getItem(MODE_KEY);
  return v === 'demo' || v === 'personal' ? v : null;
}

export function saveMode(mode) {
  storage()?.setItem(MODE_KEY, mode);
}

export function load(mode, today) {
  const raw = storage()?.getItem(PREFIX + mode);
  if (raw) {
    try {
      const s = migrate(JSON.parse(raw));
      if (s) { s.mode = mode; return s; }
    } catch { /* 壊れたデータは読み飛ばして初期化 */ }
  }
  return mode === 'demo' ? demoState(today) : emptyState({ mode: 'personal' });
}

/** 保存。失敗（容量不足・プライベートモード等）は呼び出し側に伝える */
export function save(state) {
  const st = storage();
  if (!st) return false;
  try {
    st.setItem(PREFIX + state.mode, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clear(mode) {
  storage()?.removeItem(PREFIX + mode);
}

/** 個人データの書き出し（JSON）。外部送信はしない */
export function exportJSON(state) {
  return JSON.stringify({ app: 'Belle.', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function importJSON(text) {
  const obj = JSON.parse(text);
  const s = migrate(obj?.data ?? obj);
  if (!s) throw new Error('Belle. の書き出しファイルではないか、対応していない形式です');
  s.mode = 'personal';
  return s;
}
