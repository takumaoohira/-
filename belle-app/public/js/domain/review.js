// 見直し提案（ルールベース）と、その適用・取り消し。
// 適用はユーザーの明示操作でのみ行い、変更前の状態を保存して取り消せるようにする。
import { addMonthsToDate, monthOf } from '../core/dates.js';
import { nextId } from '../data/schema.js';
import { activePlansIn } from './ledger.js';

const KIND_ORDER = { avoid: 0, reduce: 1, defer: 2 };

function hasActiveDecision(state, planId) {
  return state.decisions.some((d) => d.status === 'active' && d.planId === planId);
}

/** 1件の予定に対する提案（なければ null） */
export function candidateFor(state, plan) {
  if (plan.status !== 'planned' || state.settings.protect.includes(plan.category)) return null;
  if (hasActiveDecision(state, plan.id) || plan.amount <= 0) return null;
  if (plan.cosmeticCategory) {
    const owned = state.cosmetics.filter((c) => c.status === 'active' && c.category === plan.cosmeticCategory);
    if (owned.length) {
      return {
        plan, kind: 'avoid', value: plan.amount, title: `手持ちの${plan.cosmeticCategory}を活用`,
        detail: `同じ種類のコスメを${owned.length}点登録済み。購入を見送る選択肢です。`, owned,
      };
    }
  }
  if (plan.altAmount > 0 && plan.altAmount < plan.amount) {
    return {
      plan, kind: 'reduce', value: plan.amount - plan.altAmount, title: `${plan.title}を代替メニューに`,
      detail: `登録した候補価格 ${plan.altAmount.toLocaleString()}円との差額です。`,
    };
  }
  return {
    plan, kind: 'defer', value: plan.amount, title: `${plan.title}の時期を見直す`,
    detail: '翌月に移す案。繰延は削減額に含めません。',
  };
}

export function candidates(state, ym) {
  return activePlansIn(state, ym)
    .map((p) => candidateFor(state, p))
    .filter(Boolean)
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.value - a.value || a.plan.date.localeCompare(b.plan.date));
}

/** 目標額を抑えるための組み合わせ（削減候補を優先し、足りなければ繰延候補を追加） */
export function planToCut(state, ym, target) {
  const list = candidates(state, ym);
  const picked = [];
  let cut = 0;
  for (const kindSet of [['avoid', 'reduce'], ['defer']]) {
    for (const c of list.filter((x) => kindSet.includes(x.kind)).sort((a, b) => b.value - a.value)) {
      if (cut >= target) break;
      picked.push(c);
      cut += c.value;
    }
  }
  return { picked, total: cut, reached: cut >= target, savings: picked.filter((c) => c.kind !== 'defer').reduce((s, c) => s + c.value, 0) };
}

/** 提案を適用。state を直接変更し、作成した決定を返す。二重適用は拒否。 */
export function applyCandidate(state, planId, { now = new Date().toISOString(), source = 'review' } = {}) {
  const plan = state.plans.find((p) => p.id === planId);
  if (!plan) throw new Error('予定が見つかりません');
  const c = candidateFor(state, plan);
  if (!c) throw new Error('この予定は見直し済みか、対象外です');
  const before = { ...plan };
  const decision = {
    id: nextId(state), kind: c.kind, title: plan.title, category: plan.category, month: monthOf(plan.date),
    amount: c.value, planId: plan.id, before, status: 'active', createdAt: now, source,
  };
  if (c.kind === 'avoid') plan.status = 'cancelled';
  if (c.kind === 'reduce') { plan.amount = plan.altAmount; plan.altAmount = 0; }
  if (c.kind === 'defer') { plan.date = addMonthsToDate(plan.date, 1); decision.toDate = plan.date; }
  state.decisions.push(decision);
  return decision;
}

/** 決定の取り消し（予定を変更前に戻す） */
export function undoDecision(state, decisionId) {
  const d = state.decisions.find((x) => x.id === decisionId);
  if (!d || d.status !== 'active') throw new Error('取り消せる決定が見つかりません');
  if (d.planId != null && d.before) {
    const idx = state.plans.findIndex((p) => p.id === d.planId);
    if (idx >= 0) state.plans[idx] = { ...d.before };
    else state.plans.push({ ...d.before });
  }
  d.status = 'undone';
  return d;
}
