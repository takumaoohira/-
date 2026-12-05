// 支出・予定・予算・優先カテゴリの登録／変更。入力はすべてここで検証する。
import { validate } from '../core/validate.js';
import { addMonthsToDate, isValidMonth } from '../core/dates.js';
import { nextId, SPEND_CATEGORIES, COSMETIC_CATEGORIES, REPEAT_OPTIONS } from '../data/schema.js';

const expenseRules = {
  title: { type: 'text', required: true, max: 60, label: '内容' },
  category: { type: 'enum', required: true, values: SPEND_CATEGORIES, label: 'カテゴリ' },
  amount: { type: 'yen', required: true, label: '金額' },
  date: { type: 'date', required: true, label: '支払日' },
};

const planRules = {
  title: { type: 'text', required: true, max: 60, label: '内容' },
  category: { type: 'enum', required: true, values: SPEND_CATEGORIES, label: 'カテゴリ' },
  amount: { type: 'yen', required: true, label: '予定金額' },
  date: { type: 'date', required: true, label: '予定日' },
  altAmount: { type: 'yen', label: '代替候補価格', default: 0 },
  repeatMonths: { type: 'int', min: 0, max: 12, label: '繰り返し', default: 0 },
  cosmeticCategory: { type: 'enum', values: ['', ...COSMETIC_CATEGORIES], label: 'コスメの種類', default: '' },
};

export function addExpense(state, input) {
  const v = validate(input, expenseRules);
  const row = { id: nextId(state), ...v };
  state.expenses.push(row);
  return row;
}

export function updateExpense(state, id, input) {
  const row = state.expenses.find((x) => x.id === id);
  if (!row) throw new Error('支出が見つかりません');
  Object.assign(row, validate(input, expenseRules));
  return row;
}

export function deleteExpense(state, id) {
  const before = state.expenses.length;
  state.expenses = state.expenses.filter((x) => x.id !== id);
  if (state.expenses.length === before) throw new Error('支出が見つかりません');
}

function normalizePlan(v) {
  if (!REPEAT_OPTIONS.includes(v.repeatMonths ?? 0)) v.repeatMonths = 0;
  if (!v.cosmeticCategory) delete v.cosmeticCategory;
  v.altAmount = v.altAmount || 0;
  v.repeatMonths = v.repeatMonths || 0;
  return v;
}

export function addPlan(state, input, extra = {}) {
  const v = normalizePlan(validate(input, planRules));
  const row = { id: nextId(state), ...v, status: 'planned', ...extra };
  state.plans.push(row);
  return row;
}

export function updatePlan(state, id, input) {
  const row = state.plans.find((x) => x.id === id);
  if (!row) throw new Error('予定が見つかりません');
  if (row.status !== 'planned') throw new Error('完了・取り消し済みの予定は変更できません');
  const v = normalizePlan(validate(input, planRules));
  delete row.cosmeticCategory;
  Object.assign(row, v);
  return row;
}

export function deletePlan(state, id) {
  const row = state.plans.find((x) => x.id === id);
  if (!row) throw new Error('予定が見つかりません');
  if (state.decisions.some((d) => d.status === 'active' && d.planId === id)) {
    throw new Error('見直し決定に使われている予定です。先にレポートの履歴から取り消してください');
  }
  state.plans = state.plans.filter((x) => x.id !== id);
  for (const ev of state.events) for (const t of ev.tasks) if (t.planId === id) t.planId = null;
}

/**
 * 予定を「支払済み」にして支出へ移す。同じ予定を2回支出にしない。
 * createNext=true かつ繰り返し設定があれば次回予定を作る。
 */
export function completePlan(state, id, input, { createNext = true } = {}) {
  const plan = state.plans.find((x) => x.id === id);
  if (!plan) throw new Error('予定が見つかりません');
  if (plan.status !== 'planned') throw new Error('この予定はすでに完了または取り消し済みです');
  const v = validate(input, { amount: expenseRules.amount, date: expenseRules.date });
  const expense = { id: nextId(state), title: plan.title, category: plan.category, amount: v.amount, date: v.date, sourcePlanId: plan.id };
  state.expenses.push(expense);
  plan.status = 'done';
  plan.doneExpenseId = expense.id;
  let next = null;
  if (createNext && plan.repeatMonths > 0) {
    next = {
      id: nextId(state), title: plan.title, category: plan.category, amount: v.amount,
      date: addMonthsToDate(v.date, plan.repeatMonths), status: 'planned', altAmount: 0, repeatMonths: plan.repeatMonths,
    };
    if (plan.cosmeticCategory) next.cosmeticCategory = plan.cosmeticCategory;
    state.plans.push(next);
  }
  return { expense, next };
}

export function setBudget(state, ym, amount, { asDefault = false } = {}) {
  if (!isValidMonth(ym)) throw new Error('月の指定が正しくありません');
  const v = validate({ amount }, { amount: { type: 'yen', required: true, min: 0, label: '予算' } });
  state.budgets[ym] = v.amount;
  if (asDefault || !state.settings.defaultBudget) state.settings.defaultBudget = v.amount;
}

export function setProtect(state, list) {
  state.settings.protect = [...new Set(list)].filter((c) => SPEND_CATEGORIES.includes(c));
}
