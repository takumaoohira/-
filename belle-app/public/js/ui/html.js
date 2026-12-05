// 画面部品。ユーザー入力は必ず E() でエスケープしてから HTML に入れる。
import { formatYen } from '../core/money.js';

export const E = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const Y = formatYen;

const PATHS = {
  home: '<path d="M3 10l9-7 9 7v10H5V10m4 10v-7h6v7"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h1m3 0h1m3 0h1m-9 3h1m3 0h1"/>',
  check: '<path d="M5 8h14l2 13H3zM8 8V6a4 4 0 0 1 8 0v2"/><path d="m9 14 2 2 4-4"/>',
  cos: '<rect x="8" y="11" width="8" height="10" rx="1.5"/><path d="M9 11V6l6-3v8M8 16h8"/>',
  report: '<path d="M4 20V4m0 16h16M8 16v-5m5 5V7m5 9v-8"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
  hair: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 12 12M8 16 20 4"/>',
  bottle: '<rect x="7" y="8" width="10" height="13" rx="3"/><path d="M10 8V4h4v4M9 14h6m-6 3h6"/>',
  heart: '<path d="M20.8 8.6c0 4.4-8.8 9.4-8.8 9.4S3.2 13 3.2 8.6a4.6 4.6 0 0 1 8.8-2 4.6 4.6 0 0 1 8.8 2z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  scale: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0zm12 0-3 7a3 3 0 0 0 6 0z"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 12 12M8 16 20 4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M4 8h16M15 12h6v5h-6a2.5 2.5 0 0 1 0-5z"/>',
};
export const I = (n, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n] || PATHS.spark}</svg>`;

export const catIcon = (c) => ({ 'ヘア': 'hair', 'メイク': 'cos', 'リップ': 'cos', 'スキンケア': 'bottle', 'ネイル': 'spark', 'アイ': 'spark' }[c] || 'spark');

export const heading = (en, jp, sub = '') => `<div class="eyebrow">${en}</div><h1>${jp}</h1>${sub ? `<p class="tagline">${sub}</p>` : ''}`;
export const empty = (t, action = '') => `<div class="empty"><p>${t}</p>${action}</div>`;

export function input(label, name, { type = 'text', value = '', required = false, attrs = '', hint = '' } = {}) {
  return `<label class="field"><span>${label}${required ? '' : ' <em>任意</em>'}</span><input name="${name}" type="${type}" value="${E(value)}" ${required ? 'required' : ''} ${attrs}>${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
}

export const yenInput = (label, name, value = '', opts = {}) =>
  input(label, name, { ...opts, type: 'text', value: value ?? '', attrs: `inputmode="numeric" autocomplete="off" ${opts.attrs || ''}` });

export function select(label, name, options, selected = '', { required = true, blankLabel = '' } = {}) {
  const opts = options.map((o) => {
    const [v, t] = Array.isArray(o) ? o : [o, o || blankLabel || '選択しない'];
    return `<option value="${E(v)}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${E(t)}</option>`;
  }).join('');
  return `<label class="field"><span>${label}${required ? '' : ' <em>任意</em>'}</span><select name="${name}">${opts}</select></label>`;
}

export const checks = (name, options, selected = []) => `<div class="choices">${options.map((c) => `<label class="choice check"><input type="checkbox" name="${name}" value="${E(c)}" ${selected.includes(c) ? 'checked' : ''}><span>${E(c)}</span></label>`).join('')}</div>`;

export const pill = (text, tone = '') => `<span class="pill ${tone}">${text}</span>`;

/** 出所ラベル：デモ・ルールベース・ユーザー入力・AI未接続などを明示する */
export const source = (text) => `<span class="source">${I('spark', 'icon tiny')}${text}</span>`;

export function lockCard(feature, reason) {
  return `<div class="card lock"><div class="row"><div class="iconbox">${I('lock')}</div><div class="grow"><b>${E(reason)}</b><div class="muted">Plus で使えるようになります（開発版は請求なしで試せます）。</div></div></div><button class="btn" data-a="go-premium" style="margin-top:12px">Plus を見る</button></div>`;
}

export function monthSwitcher(ym, label) {
  return `<div class="monthbar"><button class="roundbtn" data-a="month-prev" aria-label="前の月">‹</button><b>${label}</b><button class="roundbtn" data-a="month-next" aria-label="次の月">›</button></div>`;
}
