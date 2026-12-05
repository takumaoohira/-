// マイコスメ：手入力登録・編集・使い切り（アーカイブ）・復元。
import { validate } from '../core/validate.js';
import { diffDays } from '../core/dates.js';
import { sumYen } from '../core/money.js';
import { nextId, COSMETIC_CATEGORIES, TEXTURES } from '../data/schema.js';

const rules = {
  name: { type: 'text', required: true, max: 60, label: '商品名' },
  brand: { type: 'text', max: 40, label: 'ブランド', default: '' },
  category: { type: 'enum', required: true, values: COSMETIC_CATEGORIES, label: '種類' },
  shade: { type: 'text', max: 30, label: '色番・色名', default: '' },
  texture: { type: 'enum', values: TEXTURES, label: '質感', default: '' },
  price: { type: 'yen', label: '購入価格', default: 0 },
  purchasedDate: { type: 'date', label: '購入日', default: '' },
  openedDate: { type: 'date', label: '開封日', default: '' },
  useBy: { type: 'date', label: '使用目安日', default: '' },
  note: { type: 'text', max: 200, label: 'メモ', default: '' },
};

export const activeCosmetics = (state) => state.cosmetics.filter((c) => c.status === 'active');
export const archivedCosmetics = (state) => state.cosmetics.filter((c) => c.status === 'archived');

export function addCosmetic(state, input) {
  const v = validate(input, rules);
  const row = { id: nextId(state), ...v, price: v.price || 0, status: 'active', archivedAt: '' };
  state.cosmetics.push(row);
  return row;
}

export function updateCosmetic(state, id, input) {
  const row = state.cosmetics.find((c) => c.id === id);
  if (!row) throw new Error('コスメが見つかりません');
  Object.assign(row, validate(input, rules));
  row.price = row.price || 0;
  return row;
}

export function archiveCosmetic(state, id, today) {
  const row = state.cosmetics.find((c) => c.id === id);
  if (!row || row.status !== 'active') throw new Error('使用中のコスメが見つかりません');
  row.status = 'archived';
  row.archivedAt = today;
  return row;
}

export function restoreCosmetic(state, id) {
  const row = state.cosmetics.find((c) => c.id === id);
  if (!row || row.status !== 'archived') throw new Error('使い切り済みのコスメが見つかりません');
  row.status = 'active';
  row.archivedAt = '';
  return row;
}

export function deleteCosmetic(state, id) {
  state.cosmetics = state.cosmetics.filter((c) => c.id !== id);
}

/** 使用目安日までの日数。登録がなければ null（安全性・品質の判定ではない） */
export function daysUntilUseBy(c, today) {
  return c.useBy ? diffDays(today, c.useBy) : null;
}

export function shelfSummary(state, today) {
  const active = activeCosmetics(state);
  const byCategory = {};
  for (const c of active) byCategory[c.category] = (byCategory[c.category] || 0) + 1;
  return {
    count: active.length,
    archived: archivedCosmetics(state).length,
    total: sumYen(active, 'price'),
    byCategory,
    soon: active.filter((c) => { const d = daysUntilUseBy(c, today); return d !== null && d <= 30; }),
  };
}
