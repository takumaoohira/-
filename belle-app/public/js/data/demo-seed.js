// デモ用の架空データ。実在の商品・店舗・価格ではない。
// 引き継ぎ書の受入テストと同じ数値（予算25,000／支出6,000／予定22,650）を「今月」に配置する。
import { emptyState } from './schema.js';
import { addMonthsToMonth, daysInMonth } from '../core/dates.js';

export function demoState(today) {
  const ym = today.slice(0, 7);
  const last = daysInMonth(ym);
  const d = (day, m = ym) => `${m}-${String(Math.min(day, daysInMonth(m))).padStart(2, '0')}`;
  const s = emptyState({ mode: 'demo' });
  s.profile.onboarded = true;
  s.settings = { defaultBudget: 25000, protect: ['ヘア'] };
  s.budgets = { [ym]: 25000 };
  s.expenses = [
    { id: 1, title: '保湿美容液', category: 'スキンケア', amount: 4200, date: d(2) },
    { id: 2, title: 'ヘアケア用品', category: 'ヘア', amount: 1800, date: d(4) },
  ];
  s.plans = [
    { id: 3, title: '美容室・カラー', category: 'ヘア', amount: 8800, date: d(12), status: 'planned', altAmount: 0, repeatMonths: 2 },
    { id: 4, title: 'ジェルネイル', category: 'ネイル', amount: 5500, date: d(19), status: 'planned', altAmount: 4500, repeatMonths: 1 },
    { id: 5, title: '新作リップ', category: 'メイク', cosmeticCategory: 'リップ', amount: 3850, date: d(23), status: 'planned', altAmount: 0, repeatMonths: 0 },
    { id: 6, title: 'まつ毛パーマ', category: 'アイ', amount: 4500, date: d(26), status: 'planned', altAmount: 0, repeatMonths: 2 },
  ];
  const later = addMonthsToMonth(ym, 3);
  s.cosmetics = [
    { id: 7, name: 'ローズベージュ リップ', brand: '', category: 'リップ', shade: 'ローズベージュ', texture: 'ツヤ', price: 3300, purchasedDate: '', openedDate: '', useBy: d(1, later), note: '', status: 'active', archivedAt: '' },
    { id: 8, name: 'モーヴピンク リップ', brand: '', category: 'リップ', shade: 'モーヴピンク', texture: 'セミマット', price: 2800, purchasedDate: '', openedDate: '', useBy: d(1, addMonthsToMonth(ym, 6)), note: '', status: 'active', archivedAt: '' },
    { id: 9, name: '保湿美容液', brand: '', category: 'スキンケア', shade: '', texture: '', price: 4200, purchasedDate: d(2), openedDate: d(2), useBy: d(last), note: '', status: 'active', archivedAt: '' },
  ];
  s.nextId = 20;
  return s;
}
