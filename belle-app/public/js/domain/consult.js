// 購入相談（F04）：手持ち比較・予算影響・購入/見送り/保留の反映と取り消し。
// 比較は登録情報に基づくルールベース。数値の類似度や肌への適合・効果の同等性は出さない。
import { validate } from '../core/validate.js';
import { monthOf } from '../core/dates.js';
import { nextId, COSMETIC_CATEGORIES, COSMETIC_TO_SPEND, TEXTURES } from '../data/schema.js';
import { remaining } from './ledger.js';
import { activeCosmetics } from './cosmetics.js';

export const REASONS = ['気になっている・新作', '使い切ったので補充', 'イベントに必要', 'その他'];

const rules = {
  name: { type: 'text', required: true, max: 60, label: '商品名' },
  category: { type: 'enum', required: true, values: COSMETIC_CATEGORIES, label: '種類' },
  price: { type: 'yen', required: true, min: 1, label: '価格' },
  date: { type: 'date', required: true, label: '購入予定日' },
  reason: { type: 'enum', required: true, values: REASONS, label: '今の気持ち' },
  shade: { type: 'text', max: 30, label: '色番・色名', default: '' },
  texture: { type: 'enum', values: TEXTURES, label: '質感', default: '' },
};

// 名称から拾う色の語（共通語を「根拠」として示すためだけに使う）
const COLOR_WORDS = ['ローズ', 'ピンク', 'ベージュ', 'レッド', '赤', 'コーラル', 'オレンジ', 'ブラウン', 'モーヴ', 'テラコッタ', 'ボルドー', 'プラム', 'ヌード', 'ピーチ', 'アプリコット', 'ラベンダー', 'ゴールド', 'シルバー', 'ブロンズ', 'グレー', 'ブラック', 'カーキ', 'オリーブ'];
const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const colorWords = (s) => COLOR_WORDS.filter((w) => String(s || '').normalize('NFKC').includes(w));

export function parseConsultInput(input) {
  return validate(input, rules);
}

function compareOne(input, c) {
  const same = [`種類が同じ（${c.category}）`];
  const diff = [];
  const unknown = [];
  if (input.shade && c.shade) {
    if (norm(input.shade) === norm(c.shade)) same.push(`色番・色名の表記が同じ（${c.shade}）`);
    else diff.push(`色番・色名：候補「${input.shade}」／手持ち「${c.shade}」`);
  } else if (!c.shade) unknown.push('手持ちの色番が未登録');
  const words = colorWords(`${input.name} ${input.shade}`).filter((w) => colorWords(`${c.name} ${c.shade}`).includes(w));
  if (words.length) same.push(`名称に共通する色の語：${words.join('・')}`);
  if (input.texture && c.texture) {
    if (input.texture === c.texture) same.push(`質感が同じ（${c.texture}）`);
    else diff.push(`質感：候補 ${input.texture}／手持ち ${c.texture}`);
  }
  if (c.brand && norm(input.name).includes(norm(c.brand))) same.push(`同じブランド名を含む（${c.brand}）`);
  return { cosmetic: c, same, diff, unknown, strength: same.length };
}

/** 相談結果を計算（状態は変更しない） */
export function analyzeConsult(state, rawInput) {
  const input = parseConsultInput(rawInput);
  const ym = monthOf(input.date);
  const spendCategory = COSMETIC_TO_SPEND[input.category];
  const matches = activeCosmetics(state)
    .filter((c) => c.category === input.category)
    .map((c) => compareOne(input, c))
    .sort((a, b) => b.strength - a.strength);
  // 同じ月に同名・同種の購入予定があれば、それを置き換えて計算する（二重計上しない）
  const replacedPlan = state.plans.find((p) => p.status === 'planned' && monthOf(p.date) === ym
    && norm(p.title) === norm(input.name) && (p.cosmeticCategory ? p.cosmeticCategory === input.category : p.category === spendCategory)) || null;
  const before = remaining(state, ym);
  const after = before - input.price + (replacedPlan ? replacedPlan.amount : 0);
  const missing = [];
  if (!input.shade) missing.push('色番・色名が未入力のため、色の比較はしていません');
  if (matches.some((m) => m.unknown.length)) missing.push('色番が未登録の手持ちがあります（コスメ画面で追加できます）');
  missing.push('成分・使用感・肌への合い方は比較していません');

  const notes = [];
  if (input.reason === '使い切ったので補充') notes.push('使い切った商品の補充です。重複よりも予算への影響を確認しましょう。');
  else if (matches.length) notes.push(`手持ちに同じ種類が${matches.length}点あります。色や質感の違いを確かめてから選びましょう。`);
  else notes.push('同じ種類の手持ちは登録されていません。');
  if (after < 0) notes.push(`購入すると${Number(ym.slice(5))}月の予定込み残予算が ${(-after).toLocaleString()}円 不足します。`);
  else notes.push(`購入しても${Number(ym.slice(5))}月の予定込み残予算は ${after.toLocaleString()}円 です。`);

  return { input, ym, spendCategory, matches, replacedPlan, budget: { before, after, budgetOver: after < 0 }, missing, notes };
}

/**
 * 相談結果の反映。action: 'buy' | 'avoid' | 'hold'
 * token が同じ相談は1回しか反映しない（二重タップ・再送対策）。
 */
export function commitConsult(state, analysis, action, { token, today, now = new Date().toISOString(), addToShelf = false } = {}) {
  if (!['buy', 'avoid', 'hold'].includes(action)) throw new Error('操作が正しくありません');
  if (!token) throw new Error('相談IDがありません');
  if (state.consults.some((c) => c.token === token)) throw new Error('この相談はすでに反映済みです');
  const { input, spendCategory } = analysis;
  // 反映直前に最新の状態で置き換え対象を再確認
  const replaced = analysis.replacedPlan ? state.plans.find((p) => p.id === analysis.replacedPlan.id && p.status === 'planned') : null;
  const effects = {};
  if (replaced) effects.replacedPlan = { ...replaced };

  if (action === 'buy') {
    const expense = { id: nextId(state), title: input.name, category: spendCategory, amount: input.price, date: today < input.date ? today : input.date };
    state.expenses.push(expense);
    effects.expenseId = expense.id;
    if (replaced) replaced.status = 'cancelled';
    if (addToShelf) {
      const c = { id: nextId(state), name: input.name, brand: '', category: input.category, shade: input.shade || '', texture: input.texture || '', price: input.price, purchasedDate: expense.date, openedDate: '', useBy: '', note: '', status: 'active', archivedAt: '' };
      state.cosmetics.push(c);
      effects.cosmeticId = c.id;
    }
  }
  if (action === 'avoid') {
    if (replaced) replaced.status = 'cancelled';
    const d = { id: nextId(state), kind: 'avoid', title: input.name, category: spendCategory, month: analysis.ym, amount: input.price, planId: replaced?.id ?? null, before: replaced ? effects.replacedPlan : null, status: 'active', createdAt: now, source: 'consult' };
    state.decisions.push(d);
    effects.decisionId = d.id;
  }
  if (action === 'hold') {
    if (replaced) {
      replaced.amount = input.price;
      effects.planId = replaced.id;
    } else {
      const p = { id: nextId(state), title: input.name, category: spendCategory, cosmeticCategory: input.category, amount: input.price, date: input.date, status: 'planned', altAmount: 0, repeatMonths: 0 };
      state.plans.push(p);
      effects.planId = p.id;
    }
  }
  const rec = { id: nextId(state), token, input, action, effects, status: 'active', createdAt: now, matchCount: analysis.matches.length };
  state.consults.push(rec);
  return rec;
}

/** 相談の反映を取り消す（支出・決定・予定を元に戻す） */
export function undoConsult(state, consultId) {
  const rec = state.consults.find((c) => c.id === consultId);
  if (!rec || rec.status !== 'active') throw new Error('取り消せる相談が見つかりません');
  const e = rec.effects;
  if (e.expenseId) state.expenses = state.expenses.filter((x) => x.id !== e.expenseId);
  if (e.cosmeticId) state.cosmetics = state.cosmetics.filter((x) => x.id !== e.cosmeticId);
  if (e.decisionId) { const d = state.decisions.find((x) => x.id === e.decisionId); if (d) d.status = 'undone'; }
  if (e.replacedPlan) {
    const idx = state.plans.findIndex((p) => p.id === e.replacedPlan.id);
    if (idx >= 0) state.plans[idx] = { ...e.replacedPlan }; else state.plans.push({ ...e.replacedPlan });
  } else if (e.planId) {
    state.plans = state.plans.filter((p) => p.id !== e.planId || p.status !== 'planned');
  }
  rec.status = 'undone';
  return rec;
}
