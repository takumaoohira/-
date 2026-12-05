// データの形（スキーマ）とバージョン移行。保存形式を変えたら SCHEMA_VERSION を上げ、migrate に処理を足す。
export const SCHEMA_VERSION = 1;

/** 支出・予定のカテゴリ（美容費の集計単位） */
export const SPEND_CATEGORIES = ['ヘア', 'ネイル', 'アイ', 'スキンケア', 'メイク', 'その他'];

/** コスメの種類（類似判定の単位）と、支出カテゴリへの対応 */
export const COSMETIC_CATEGORIES = ['リップ', 'ベースメイク', 'アイメイク', 'チーク・ハイライト', 'スキンケア', 'ヘアケア', 'ネイル用品', 'ボディ・その他'];
export const COSMETIC_TO_SPEND = {
  'リップ': 'メイク', 'ベースメイク': 'メイク', 'アイメイク': 'メイク', 'チーク・ハイライト': 'メイク',
  'スキンケア': 'スキンケア', 'ヘアケア': 'ヘア', 'ネイル用品': 'ネイル', 'ボディ・その他': 'その他',
};

export const TEXTURES = ['', 'マット', 'セミマット', 'ツヤ', 'シアー', 'ラメ・パール', 'クリーム', 'その他'];

export const REPEAT_OPTIONS = [0, 1, 2, 3, 4, 6, 12]; // か月ごと（0=繰り返しなし）

export function emptyState({ mode = 'personal', now = new Date().toISOString() } = {}) {
  return {
    schemaVersion: SCHEMA_VERSION,
    mode, // 'demo' | 'personal'
    createdAt: now,
    nextId: 1,
    profile: { timezone: 'Asia/Tokyo', onboarded: false },
    settings: { defaultBudget: 0, protect: [] },
    budgets: {}, // { 'YYYY-MM': 円 }
    expenses: [], // { id, title, category, amount, date, sourcePlanId?, note? }
    plans: [], // { id, title, category, cosmeticCategory?, amount, date, status, altAmount?, repeatMonths?, eventId? }
    cosmetics: [], // { id, name, brand, category, shade, texture, price, purchasedDate, openedDate, useBy, status, archivedAt, note }
    decisions: [], // { id, kind, title, category, month, amount, planId, before, status, createdAt, source }
    consults: [], // { id, token, input, action, effects, status, createdAt }
    events: [], // { id, title, date, budget, categories, tasks:[{ id, title, due, done, costCategory?, planId? }] }
    subscription: { plan: 'free', source: 'none' }, // 本番ではサーバー検証結果で上書きする
    usage: {}, // { 'YYYY-MM': { consult, advisor, image } }
  };
}

export function nextId(state) {
  const id = state.nextId;
  state.nextId += 1;
  return id;
}

/** 保存データを読み込める形に整える。壊れていれば null を返す。 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.schemaVersion === SCHEMA_VERSION) {
    const base = emptyState({ mode: raw.mode });
    const merged = { ...base, ...raw, profile: { ...base.profile, ...raw.profile }, settings: { ...base.settings, ...raw.settings } };
    for (const k of ['expenses', 'plans', 'cosmetics', 'decisions', 'consults', 'events']) if (!Array.isArray(merged[k])) merged[k] = [];
    return merged;
  }
  return null; // 未知のバージョン（将来の移行処理をここに追加）
}
