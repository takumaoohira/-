// イベント逆算型美容プラン（F07）。日程は調整可能な参考プランで、施術時期の医学的な判断はしない。
import { validate } from '../core/validate.js';
import { addDays } from '../core/dates.js';
import { sumYen } from '../core/money.js';
import { nextId, SPEND_CATEGORIES } from '../data/schema.js';
import { addPlan } from './records.js';

export const EVENT_CATEGORIES = ['ヘア', 'ネイル', 'アイ', 'スキンケア', 'メイク'];

// [何日前, タスク名, 費用カテゴリ（費用が発生しうるタスクのみ）]
const TEMPLATE = {
  common: [[30, '当日のイメージと美容予算を決める'], [1, '持ち物とメイク道具の最終確認']],
  'ヘア': [[21, '美容室の予約を取る'], [10, '美容室（カット・カラー）', 'ヘア']],
  'ネイル': [[14, 'ネイルの予約を取る'], [4, 'ネイル', 'ネイル']],
  'アイ': [[21, 'まつ毛・眉の予約を取る'], [7, 'まつ毛・眉のメンテナンス', 'アイ']],
  'スキンケア': [[14, '当日までのスキンケア予定を決める']],
  'メイク': [[10, '手持ちコスメで当日メイクを試す'], [7, '足りないコスメを購入相談で確認']],
};

export function generateTasks(eventDate, categories, today) {
  const rows = [...TEMPLATE.common];
  for (const c of categories) rows.push(...(TEMPLATE[c] || []));
  return rows
    .map(([days, title, costCategory]) => ({ due: addDays(eventDate, -days), title, costCategory: costCategory || null }))
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((t) => ({ ...t, overdueAtCreation: t.due < today }));
}

export function createEvent(state, input, today) {
  const v = validate(input, {
    title: { type: 'text', required: true, max: 40, label: 'イベント名' },
    date: { type: 'date', required: true, label: 'イベント日' },
    budget: { type: 'yen', label: '準備予算', default: 0 },
  });
  if (v.date < today) throw new Error('イベント日は今日以降を指定してください');
  const categories = (input.categories || []).filter((c) => EVENT_CATEGORIES.includes(c));
  const ev = {
    id: nextId(state), title: v.title, date: v.date, budget: v.budget || 0, categories,
    tasks: generateTasks(v.date, categories, today).map((t) => ({ id: nextId(state), ...t, done: false, planId: null })),
  };
  state.events.push(ev);
  return ev;
}

export function toggleTask(state, eventId, taskId, done) {
  const t = state.events.find((e) => e.id === eventId)?.tasks.find((x) => x.id === taskId);
  if (!t) throw new Error('タスクが見つかりません');
  t.done = !!done;
}

/** 費用のあるタスクを美容予定に登録して連携（1タスク1予定） */
export function linkTaskToPlan(state, eventId, taskId, input) {
  const ev = state.events.find((e) => e.id === eventId);
  const t = ev?.tasks.find((x) => x.id === taskId);
  if (!t) throw new Error('タスクが見つかりません');
  if (t.planId && state.plans.some((p) => p.id === t.planId)) throw new Error('このタスクは予定に登録済みです');
  const plan = addPlan(state, { title: `${t.title}（${ev.title}）`, category: t.costCategory || 'その他', date: t.due, ...input }, { eventId });
  t.planId = plan.id;
  return plan;
}

export function deleteEvent(state, eventId) {
  state.events = state.events.filter((e) => e.id !== eventId);
}

export function eventProgress(state, ev, today) {
  const linked = ev.tasks.map((t) => state.plans.find((p) => p.id === t.planId)).filter(Boolean);
  const cost = sumYen(linked.filter((p) => p.status !== 'cancelled'));
  return {
    done: ev.tasks.filter((t) => t.done).length,
    total: ev.tasks.length,
    overdue: ev.tasks.filter((t) => !t.done && t.due < today).length,
    linkedCost: cost,
    budgetLeft: ev.budget ? ev.budget - cost : null,
    daysLeft: Math.round((Date.parse(ev.date) - Date.parse(today)) / 86_400_000),
  };
}

export { SPEND_CATEGORIES };
