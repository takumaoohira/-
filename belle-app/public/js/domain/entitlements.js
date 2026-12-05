// 無料／Plus の権限と月次利用回数。
// ※ クライアント側の判定は表示・操作制御のため。本番の課金権限・利用上限はサーバー側で必ず再検証する（フェーズ3）。
import { activeCosmetics } from './cosmetics.js';

export const PLAN_LABEL = { free: 'Free', plus: 'Plus' };

/** 企画案の値（価格・上限はオーナー確認待ち） */
export const PLAN_LIMITS = {
  free: { cosmetics: 5, consult: 3, advisor: 3, image: 3, alternatives: false, salon: false, events: 1, forecastDetail: false },
  plus: { cosmetics: 100, consult: Infinity, advisor: 50, image: 30, alternatives: true, salon: true, events: Infinity, forecastDetail: true },
};

export const PRICE_PLAN = { plusMonthly: 680, plusYearly: 6800 }; // 企画価格（未確定）

export const FEATURE_LABEL = {
  cosmetics: 'コスメ登録', consult: '購入相談', advisor: '美容秘書への相談', image: 'AI画像登録',
  alternatives: '代替コスメ比較', salon: 'サロン料金比較', events: 'イベント逆算プラン', forecastDetail: '12か月の詳細推計',
};

export const currentPlan = (state) => (state.mode === 'demo' ? 'plus' : state.subscription?.plan === 'plus' ? 'plus' : 'free');

function used(state, feature, ym) {
  if (feature === 'cosmetics') return activeCosmetics(state).length;
  if (feature === 'events') return state.events.length;
  return state.usage?.[ym]?.[feature] ?? 0;
}

/** 利用可否。{ allowed, limit, used, remaining, reason } */
export function check(state, feature, ym) {
  const plan = currentPlan(state);
  const limit = PLAN_LIMITS[plan][feature];
  if (state.mode === 'demo') return { allowed: true, limit, used: used(state, feature, ym), remaining: Infinity, reason: 'デモでは全機能を体験できます' };
  if (typeof limit === 'boolean') return { allowed: limit, limit, used: 0, remaining: limit ? Infinity : 0, reason: limit ? '' : `${FEATURE_LABEL[feature]}は Plus の機能です` };
  const u = used(state, feature, ym);
  const remaining = Math.max(0, limit - u);
  return {
    allowed: remaining > 0, limit, used: u, remaining,
    reason: remaining > 0 ? '' : `${FEATURE_LABEL[feature]}は ${PLAN_LABEL[plan]} で${['cosmetics', 'events'].includes(feature) ? '' : '月'}${limit}${feature === 'cosmetics' ? '点' : feature === 'events' ? '件' : '回'}までです`,
  };
}

export function consume(state, feature, ym) {
  state.usage[ym] = state.usage[ym] || {};
  state.usage[ym][feature] = (state.usage[ym][feature] || 0) + 1;
}

/** 開発版のみ：請求なしで Plus を試す。本番ではストア/決済の検証結果に置き換える */
export function setTrialPlan(state, plan) {
  state.subscription = { plan, source: plan === 'plus' ? 'dev-trial-no-charge' : 'none' };
}
