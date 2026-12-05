// 美容秘書（F02）のサービス層。
// - RuleAdvisor：アプリ内の確定計算だけで答える（AI未接続。フェーズ1の既定）
// - RemoteAdvisor：サーバー経由で生成AIに相談（フェーズ2。APIキーはサーバー側のみ。未接続時は使わない）
// どちらの場合も、金額・日付・IDはアプリ側で再計算・検証してから表示する。
import { formatYen } from '../core/money.js';
import { addMonthsToMonth, shortDate } from '../core/dates.js';
import { monthSummary, activePlansIn, categoryBreakdown } from '../domain/ledger.js';
import { planToCut, candidates } from '../domain/review.js';
import { activeCosmetics } from '../domain/cosmetics.js';
import { CONFIG } from './config.js';

export const INTENTS = [
  { id: 'remaining', label: '今月あといくら使える？' },
  { id: 'cut', label: '今月の美容費を抑えたい', needs: 'amount' },
  { id: 'next', label: '来月の見通しは？' },
  { id: 'buy', label: 'このコスメ、買うべき？' },
  { id: 'event', label: '大切な日に向けて準備したい' },
];

/** ルールベースの回答（AIではない）。返り値は画面表示用の構造化データ */
export function ruleAnswer(intentId, params, state, today) {
  const ym = today.slice(0, 7);
  const s = monthSummary(state, ym);
  switch (intentId) {
    case 'remaining': {
      const lines = [
        `${Number(ym.slice(5))}月の予算 ${formatYen(s.budget)} に対し、支払済み ${formatYen(s.spent)}、予定 ${formatYen(s.planned)} です。`,
        s.remaining >= 0 ? `予定を含めて、あと ${formatYen(s.remaining)} 使えます。` : `予定どおりだと ${formatYen(-s.remaining)} 予算を超える見込みです。`,
      ];
      if (!s.budget) lines.push('予算が未設定です。ホームの「予算変更」から設定すると正確になります。');
      const top = categoryBreakdown(state, ym).filter((c) => c.spent + c.planned > 0).sort((a, b) => b.spent + b.planned - a.spent - a.planned)[0];
      if (top) lines.push(`いちばん大きいのは「${top.category}」の ${formatYen(top.spent + top.planned)} です。`);
      return { title: '今月の残り', lines, actions: s.remaining < 0 ? [{ type: 'go', to: 'review', label: '見直し提案を見る' }] : [] };
    }
    case 'cut': {
      const target = Number(params?.amount) || 0;
      if (target <= 0) return { title: '抑えたい金額', lines: ['抑えたい金額（円）を入力してください。'], actions: [] };
      const r = planToCut(state, ym, target);
      const lines = [`${formatYen(target)} を抑える案です。守りたい美容（${state.settings.protect.join('・') || '指定なし'}）は対象外にしています。`];
      if (!r.picked.length) lines.push('今月の予定に見直せる候補がありません。');
      for (const c of r.picked) lines.push(`・${c.plan.title}：${c.kind === 'defer' ? '翌月へ移動' : c.kind === 'avoid' ? '購入見送り' : '代替メニュー'} ${formatYen(c.value)}`);
      if (r.picked.length) lines.push(r.reached ? `合計 ${formatYen(r.total)}（うち繰延 ${formatYen(r.total - r.savings)}）。` : `候補を全部選んでも ${formatYen(r.total)} で、目標に ${formatYen(target - r.total)} 届きません。`);
      return { title: '美容費を抑える案', lines, actions: r.picked.map((c) => ({ type: 'review', planId: c.plan.id, label: `${c.plan.title}を確認` })) };
    }
    case 'next': {
      const nym = addMonthsToMonth(ym, 1);
      const n = monthSummary(state, nym);
      const pl = activePlansIn(state, nym);
      const lines = [`${Number(nym.slice(5))}月は予定 ${pl.length}件・${formatYen(n.planned)}、予算 ${formatYen(n.budget)} です。`];
      for (const p of pl.slice(0, 5)) lines.push(`・${shortDate(p.date)} ${p.title} ${formatYen(p.amount)}`);
      lines.push(n.remaining >= 0 ? `予定込みで ${formatYen(n.remaining)} の余裕があります。` : `予定込みで ${formatYen(-n.remaining)} 超える見込みです。`);
      return { title: '来月の見通し', lines, actions: [{ type: 'go', to: 'plan', label: 'カレンダーで確認' }] };
    }
    case 'buy':
      return { title: '購入相談', lines: ['商品名・種類・価格を入力すると、手持ちとの比較と予算への影響を確認できます。'], actions: [{ type: 'go', to: 'check', label: '購入相談を開く' }] };
    case 'event':
      return { title: 'イベント準備', lines: ['イベント日と準備したい項目を選ぶと、逆算した準備リストを作ります。費用のあるタスクは予定に登録して予算に反映できます。'], actions: [{ type: 'event', label: '逆算プランを作る' }] };
    default:
      return { title: '相談', lines: ['下の質問から選んでください。'], actions: [] };
  }
}

/**
 * 生成AIに渡すコンテキスト（フェーズ2で使用）。必要最小限：氏名・メール・メモ・画像は含めない。
 * 金額は整数円、ID は検証用。
 */
export function buildAIContext(state, today) {
  const ym = today.slice(0, 7);
  const s = monthSummary(state, ym);
  return {
    today, month: ym,
    budget: { budget: s.budget, spent: s.spent, planned: s.planned, remaining: s.remaining },
    protect: state.settings.protect,
    plans: activePlansIn(state, ym).map((p) => ({ id: p.id, category: p.category, title: p.title, date: p.date, amount: p.amount })),
    candidates: candidates(state, ym).map((c) => ({ planId: c.plan.id, kind: c.kind, value: c.value })),
    cosmetics: activeCosmetics(state).map((c) => ({ category: c.category, shade: c.shade, texture: c.texture })),
  };
}

/**
 * AI応答の検証。AIは提案の文章と、既存の見直し候補の参照だけを返せる。
 * 期待形式：{ summary: string, suggestions: [{ planId: number, kind: 'avoid'|'reduce'|'defer', value: number, reason: string }] }
 * 金額・種類はアプリの計算と一致しなければ破棄する（架空の商品・価格を表示しないため）。
 */
export function validateAdvice(advice, state, today) {
  const errors = [];
  if (!advice || typeof advice !== 'object') return { ok: false, errors: ['応答が空です'], suggestions: [] };
  if (typeof advice.summary !== 'string' || !advice.summary.trim() || advice.summary.length > 600) errors.push('summary が不正です');
  const valid = new Map(candidates(state, today.slice(0, 7)).map((c) => [c.plan.id, c]));
  const suggestions = [];
  for (const s of Array.isArray(advice.suggestions) ? advice.suggestions.slice(0, 5) : []) {
    const c = valid.get(s?.planId);
    if (!c) { errors.push(`存在しない予定ID: ${s?.planId}`); continue; }
    if (s.kind !== c.kind || s.value !== c.value) { errors.push(`予定ID ${s.planId} の金額・種類がアプリの計算と一致しません`); continue; }
    suggestions.push({ planId: c.plan.id, kind: c.kind, value: c.value, reason: String(s.reason ?? '').slice(0, 200) });
  }
  return { ok: errors.length === 0, errors, suggestions, summary: typeof advice.summary === 'string' ? advice.summary.slice(0, 600) : '' };
}

export const remoteAdvisorAvailable = () => CONFIG.remoteAdvisor === true;
