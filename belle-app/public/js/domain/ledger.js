// 美容費の確定的な計算（引き継ぎ書 F09 の計算式）。円は整数。
import { sumYen } from '../core/money.js';
import { monthOf } from '../core/dates.js';
import { SPEND_CATEGORIES } from '../data/schema.js';

export const budgetFor = (state, ym) => state.budgets[ym] ?? state.settings.defaultBudget ?? 0;

export const expensesIn = (state, ym) => state.expenses.filter((x) => monthOf(x.date) === ym);
export const activePlansIn = (state, ym) => state.plans.filter((p) => p.status === 'planned' && monthOf(p.date) === ym);

/** 当月実績 = 当月の支払済み支出合計 */
export const spent = (state, ym) => sumYen(expensesIn(state, ym));
/** 当月予定 = 当月の未払い・有効な予定の合計 */
export const planned = (state, ym) => sumYen(activePlansIn(state, ym));
/** 当月支出見込み = 実績 + 予定 */
export const forecast = (state, ym) => spent(state, ym) + planned(state, ym);
/** 予定込み残予算 = 予算 − 見込み */
export const remaining = (state, ym) => budgetFor(state, ym) - forecast(state, ym);

const activeDecisions = (state, ym, kinds) => state.decisions.filter((d) => d.status === 'active' && d.month === ym && kinds.includes(d.kind));
/** 見直し決定額 = 確認済みの購入見送り額 + 確認済みの価格差（繰延は含めない） */
export const decidedSavings = (state, ym) => sumYen(activeDecisions(state, ym, ['avoid', 'reduce']));
/** 繰延額 = 他月に移動した予定の金額 */
export const deferredAmount = (state, ym) => sumYen(activeDecisions(state, ym, ['defer']));

export function categoryBreakdown(state, ym) {
  const exp = expensesIn(state, ym);
  const pl = activePlansIn(state, ym);
  return SPEND_CATEGORIES.map((category) => ({
    category,
    spent: sumYen(exp.filter((x) => x.category === category)),
    planned: sumYen(pl.filter((x) => x.category === category)),
  }));
}

export function monthSummary(state, ym) {
  const budget = budgetFor(state, ym);
  const s = spent(state, ym);
  const p = planned(state, ym);
  return {
    ym, budget, spent: s, planned: p, forecast: s + p, remaining: budget - s - p,
    savings: decidedSavings(state, ym), deferred: deferredAmount(state, ym),
    usageRate: budget > 0 ? (s + p) / budget : null,
  };
}
