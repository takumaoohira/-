// 12か月の美容費推計（F09）。実績・登録済み予定・繰り返し周期から月ごとに積み上げる。
// 「推計」は登録内容から機械的に計算した値で、確定値と区別して表示する。
import { addMonthsToMonth, addMonthsToDate, monthOf } from '../core/dates.js';
import { budgetFor, spent, planned } from './ledger.js';

const seriesKey = (x) => `${x.category}|${String(x.title).trim()}`;

/** 繰り返し設定のある予定から、まだ登録されていない将来の予定を推計 */
export function projectRecurring(state, startYm, months) {
  const endYm = addMonthsToMonth(startYm, months - 1);
  const latest = new Map();
  for (const p of state.plans) {
    if (!(p.repeatMonths > 0) || p.status === 'cancelled') continue;
    const k = seriesKey(p);
    if (!latest.has(k) || latest.get(k).date < p.date) latest.set(k, p);
  }
  const out = [];
  for (const p of latest.values()) {
    if (p.status === 'done' && state.plans.some((q) => q.status === 'planned' && seriesKey(q) === seriesKey(p))) continue;
    let d = addMonthsToDate(p.date, p.repeatMonths);
    while (monthOf(d) <= endYm) {
      if (monthOf(d) >= startYm) out.push({ title: p.title, category: p.category, amount: p.amount, date: d, projected: true });
      d = addMonthsToDate(d, p.repeatMonths);
    }
  }
  return out;
}

export function annualForecast(state, startYm, months = 12) {
  const projected = projectRecurring(state, startYm, months);
  const rows = [];
  for (let i = 0; i < months; i++) {
    const ym = addMonthsToMonth(startYm, i);
    const proj = projected.filter((x) => monthOf(x.date) === ym).reduce((s, x) => s + x.amount, 0);
    const actual = spent(state, ym);
    const plan = planned(state, ym);
    rows.push({ ym, budget: budgetFor(state, ym), actual, planned: plan, projected: proj, total: actual + plan + proj });
  }
  const total = rows.reduce((s, r) => s + r.total, 0);
  const budget = rows.reduce((s, r) => s + r.budget, 0);
  return { rows, total, budget, projectedItems: projected };
}
