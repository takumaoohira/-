// 下から出るシート（モーダル）の中身。
import { E, Y, I, input, yenInput, select, checks, pill, source } from './html.js';
import { monthLabel, shortDate, monthOf } from '../core/dates.js';
import { SPEND_CATEGORIES, COSMETIC_CATEGORIES, TEXTURES, REPEAT_OPTIONS } from '../data/schema.js';
import { candidateFor } from '../domain/review.js';
import { eventProgress, EVENT_CATEGORIES } from '../domain/events.js';
import { monthSummary, budgetFor } from '../domain/ledger.js';
import { currentPlan } from '../domain/entitlements.js';
import { CONFIG } from '../services/config.js';

const repeatOptions = REPEAT_OPTIONS.map((n) => [String(n), n ? `${n}か月ごと` : '繰り返さない']);

export function expenseForm(ctx, x) {
  const date = x?.date || (monthOf(ctx.today) === ctx.ym ? ctx.today : `${ctx.ym}-01`);
  return [x ? '支出を編集' : '美容費を記録', `<form data-f="expense" data-id="${x?.id || ''}" novalidate>
    ${input('内容', 'title', { value: x?.title || '', required: true, attrs: 'maxlength="60" placeholder="例：美容液"' })}
    <div class="two">${select('カテゴリ', 'category', SPEND_CATEGORIES, x?.category || 'メイク')}${yenInput('金額（円）', 'amount', x?.amount ?? '', { required: true })}</div>
    ${input('支払日', 'date', { type: 'date', value: date, required: true })}
    <button class="btn">保存する</button></form>
    ${x ? `<button class="danger-link" data-a="expense-delete" data-id="${x.id}">この支出を削除</button>` : ''}`];
}

export function planForm(ctx, p) {
  const date = p?.date || ctx.ui.day || (monthOf(ctx.today) === ctx.ym ? ctx.today : `${ctx.ym}-01`);
  return [p ? '予定を変更' : '美容予定を登録', `<form data-f="plan" data-id="${p?.id || ''}" novalidate>
    ${input('内容', 'title', { value: p?.title || '', required: true, attrs: 'maxlength="60" placeholder="例：美容室・カラー"' })}
    <div class="two">${select('カテゴリ', 'category', SPEND_CATEGORIES, p?.category || 'ヘア')}${yenInput('予定金額（円）', 'amount', p?.amount ?? '', { required: true })}</div>
    <div class="two">${input('予定日', 'date', { type: 'date', value: date, required: true })}${select('繰り返し', 'repeatMonths', repeatOptions, String(p?.repeatMonths || 0), { required: false })}</div>
    ${yenInput('代替メニュー・候補の価格（円）', 'altAmount', p?.altAmount || '', { hint: '分かる場合のみ。見直し提案の差額計算に使います' })}
    ${select('コスメ購入の場合：種類', 'cosmeticCategory', ['', ...COSMETIC_CATEGORIES], p?.cosmeticCategory || '', { required: false, blankLabel: 'コスメ購入ではない' })}
    <button class="btn">保存する</button></form>
    ${p ? `<button class="danger-link" data-a="plan-delete" data-id="${p.id}">この予定を削除</button>` : ''}`];
}

export function planDoneForm(ctx, p) {
  return ['支払済みにする', `<form data-f="plan-done" data-id="${p.id}" novalidate><p><b>${E(p.title)}</b>（予定 ${Y(p.amount)}）</p>
    <div class="two">${yenInput('実際の支払額（円）', 'amount', p.amount, { required: true })}${input('支払日', 'date', { type: 'date', value: p.date <= ctx.today ? p.date : ctx.today, required: true })}</div>
    ${p.repeatMonths ? `<label class="check"><input type="checkbox" name="createNext" checked> 次回（${p.repeatMonths}か月後）の予定も作る</label>` : ''}
    <button class="btn" style="margin-top:14px">支出に移す</button></form>`];
}

export function budgetForm(ctx) {
  const ym = ctx.ym;
  return [`${monthLabel(ym)}の美容予算`, `<form data-f="budget" novalidate>${yenInput('予算（円）', 'amount', budgetFor(ctx.state, ym) || '', { required: true })}
    <label class="check"><input type="checkbox" name="asDefault" ${ctx.state.settings.defaultBudget ? '' : 'checked'}> 他の月の標準予算にもする（現在 ${Y(ctx.state.settings.defaultBudget)}）</label>
    <button class="btn" style="margin-top:14px">変更する</button></form><p class="hint">月ごとに予算を変えられます。未設定の月は標準予算を使います。</p>`];
}

export function protectForm(ctx) {
  return ['守りたい美容', `<form data-f="protect"><p class="muted">選んだカテゴリは見直し提案の対象外になります。</p>${checks('protect', SPEND_CATEGORIES, ctx.state.settings.protect)}<button class="btn">保存する</button></form>`];
}

export function cosmeticForm(ctx, c) {
  return [c ? 'コスメを編集' : 'コスメを登録', `<form data-f="cosmetic" data-id="${c?.id || ''}" novalidate>
    ${input('商品名', 'name', { value: c?.name || '', required: true, attrs: 'maxlength="60" placeholder="例：ローズベージュ リップ"' })}
    <div class="two">${select('種類', 'category', COSMETIC_CATEGORIES, c?.category || 'リップ')}${input('ブランド', 'brand', { value: c?.brand || '', attrs: 'maxlength="40"' })}</div>
    <div class="two">${input('色番・色名', 'shade', { value: c?.shade || '', attrs: 'maxlength="30"' })}${select('質感', 'texture', TEXTURES, c?.texture || '', { required: false })}</div>
    <div class="two">${yenInput('購入価格（円）', 'price', c?.price || '')}${input('購入日', 'purchasedDate', { type: 'date', value: c?.purchasedDate || '' })}</div>
    <div class="two">${input('開封日', 'openedDate', { type: 'date', value: c?.openedDate || '' })}${input('使用目安日', 'useBy', { type: 'date', value: c?.useBy || '' })}</div>
    ${input('メモ', 'note', { value: c?.note || '', attrs: 'maxlength="200" placeholder="使用感など"' })}
    <p class="hint">色番・質感を入れると、購入相談で手持ちとの違いを比べやすくなります。</p>
    <button class="btn">保存する</button></form>
    ${c ? `<button class="danger-link" data-a="cos-delete" data-id="${c.id}">登録を削除（使い切りではなく誤登録の場合）</button>` : ''}`];
}

export function reviewSheet(ctx, plan) {
  const c = candidateFor(ctx.state, plan);
  if (!c) return ['見直し提案', '<p>この予定は見直し済みか、対象外です。</p>'];
  const label = { avoid: '購入を見送る', reduce: '代替価格に変更する', defer: '翌月に移動する' }[c.kind];
  const after = monthSummary(ctx.state, monthOf(plan.date)).remaining + c.value;
  return ['見直し提案', `<div class="card soft"><h2>${E(c.title)}</h2><div class="money ${c.kind === 'defer' ? '' : 'positive'}">${Y(c.value)}</div><p>${E(c.detail)}</p>
    ${c.owned ? `<ul class="facts">${c.owned.map((o) => `<li class="same">手持ち：${E(o.name)}${o.shade ? `（${E(o.shade)}）` : ''}</li>`).join('')}</ul>` : ''}
    <div class="rule"></div><p>${E(plan.title)}・${shortDate(plan.date)}・${Y(plan.amount)}</p>
    <p class="mini">適用すると${Number(plan.date.slice(5, 7))}月の予定込み残予算は <b>${Y(after)}</b> になります。</p>
    <p class="muted mini">${c.kind === 'defer' ? '翌月に移します。削減額には加算しません（翌月の予算に移るだけです）。' : '見直し決定額に加算します。実際の節約は保証されません。'}</p></div>
    <button class="btn" data-a="review-apply" data-id="${plan.id}">${label}</button>
    <button class="btn outline" style="margin-top:10px" data-a="close">今は変更しない</button>
    <p class="hint">あとからレポートの履歴で取り消せます。</p>`];
}

export function eventForm(ctx) {
  return ['大切な日の逆算プラン', `<form data-f="event" novalidate>
    ${input('イベント名', 'title', { required: true, attrs: 'maxlength="40" placeholder="例：友人の結婚式"' })}
    <div class="two">${input('イベント日', 'date', { type: 'date', required: true, attrs: `min="${ctx.today}"` })}${yenInput('準備の予算（円）', 'budget', '')}</div>
    <p class="muted mini">準備したいこと</p>${checks('categories', EVENT_CATEGORIES, ['ヘア', 'ネイル', 'メイク'])}
    <button class="btn">逆算プランを作る</button></form>
    <p class="hint">日付から逆算した定型の参考プランです。施術の適切な時期や安全性を判断するものではありません。予約は行いません。</p>`];
}

export function eventSheet(ctx, ev) {
  const pr = eventProgress(ctx.state, ev, ctx.today);
  return [ev.title, `<div class="card rose"><div class="between"><div><small>イベント日</small><div class="price">${E(ev.date)}</div></div><div class="right"><small>あと</small><div class="price">${pr.daysLeft}日</div></div></div>
    <p>準備 ${pr.done}/${pr.total}${ev.budget ? `・予算 ${Y(ev.budget)}／予定に登録 ${Y(pr.linkedCost)}（残り ${Y(pr.budgetLeft)}）` : ''}</p></div>
    ${ev.tasks.map((t) => {
      const plan = ctx.state.plans.find((p) => p.id === t.planId);
      const overdue = !t.done && t.due < ctx.today;
      return `<div class="choice"><label class="check"><input type="checkbox" data-task="${t.id}" data-event="${ev.id}" ${t.done ? 'checked' : ''}><span><b>${E(t.title)}</b><span class="muted mini block">${shortDate(t.due)}まで${overdue ? '・<span class="negative">目安日を過ぎています</span>' : ''}</span></span></label>
      ${t.costCategory ? (plan ? `<div class="mini muted">予定に登録済み：${Y(plan.amount)}（${plan.status === 'done' ? '支払済み' : plan.status === 'cancelled' ? '取り消し' : '予定'}）</div>`
        : `<form data-f="task-plan" data-event="${ev.id}" data-task="${t.id}" class="inline-form" novalidate>${yenInput('費用の目安（円）', 'amount', '', { required: true })}<button class="btn small">予定に登録</button></form>`) : ''}</div>`;
    }).join('')}
    <button class="btn" data-a="close">閉じる</button>
    <button class="danger-link" data-a="event-delete" data-id="${ev.id}">このイベントを削除</button>
    <p class="hint">予定に登録した費用は、その月の予算と見直し提案に反映されます。</p>`];
}

export function diagnosisSheet(ctx) {
  const w = ctx.ui.diag;
  const bars = `<div class="step">${[1, 2, 3].map((x) => `<span class="${x <= w.step ? 'on' : ''}"></span>`).join('')}</div>`;
  if (w.step === 1) return ['30秒 美容費診断', `${bars}<h2>毎月いくら使いたいですか？</h2><form data-f="diag1" novalidate>${yenInput('月の美容予算（円）', 'budget', w.budget || '', { required: true })}<button class="btn">次へ</button></form>`];
  if (w.step === 2) return ['30秒 美容費診断', `${bars}<h2>絶対に守りたい美容は？</h2><form data-f="diag2">${checks('protect', SPEND_CATEGORIES, w.protect)}<button class="btn">診断結果を見る</button></form>`];
  const s = monthSummary(ctx.state, monthOf(ctx.today));
  const diff = w.budget - s.forecast;
  return ['あなたの美容費診断', `${bars}<div class="card hero"><small>登録済みの支出と予定（${monthLabel(monthOf(ctx.today))}）</small><div class="money">${Y(s.forecast)}</div><small>設定する予算 ${Y(w.budget)}</small><div class="rule"></div>
    <b class="${diff < 0 ? 'negative' : 'positive'}">${diff < 0 ? `${Y(-diff)} の見直しが必要な見込み` : `${Y(diff)} の余裕があります`}</b></div>
    <p>守りたい美容：${E(w.protect.join('・') || '指定なし')}</p><p class="hint">${ctx.state.mode === 'demo' ? '架空のサンプルデータから' : '登録した内容から'}計算した結果です。</p>
    <button class="btn" style="margin-top:16px" data-a="diag-apply">この内容で反映する</button>`];
}

export function settingsSheet(ctx) {
  const { state } = ctx;
  const plan = currentPlan(state);
  const ext = [['生成AI（美容秘書）', CONFIG.remoteAdvisor], ['AI画像認識', CONFIG.imageRecognition], ['商品データ', CONFIG.productCatalog !== 'none'], ['サロンデータ', CONFIG.salonCatalog !== 'none'], ['決済', CONFIG.billing !== 'none']];
  return ['設定', `<div class="card"><h3>表示中のデータ</h3><p style="margin:6px 0">${state.mode === 'demo' ? pill('デモ（架空のサンプル）', 'bad') : pill('マイデータ', 'good')}</p>
      <button class="btn secondary" data-a="mode-switch">${state.mode === 'demo' ? '自分のデータに切り替える' : 'デモ（サンプル）を見る'}</button>
      <p class="hint">デモとマイデータは別々に保存され、混ざりません。</p></div>
    <div class="card"><h3>プラン</h3><p>${plan === 'plus' ? 'Plus' : 'Free'}${state.subscription?.source === 'dev-trial-no-charge' ? '（開発版・請求なし）' : ''}${state.mode === 'demo' ? '（デモは全機能）' : ''}</p><button class="link" data-a="go-premium">プランを見る →</button></div>
    <div class="card"><h3>外部連携の状態</h3>${ext.map(([k, on]) => `<div class="between mini"><span>${k}</span>${on ? pill('接続', 'good') : pill('未接続')}</div>`).join('')}
      <p class="hint">未接続の間、入力した内容が外部に送信されることはありません。</p></div>
    <div class="card"><h3>データ</h3>
      <button class="btn outline" data-a="data-export">データを書き出す（JSON）</button>
      ${state.mode === 'personal' ? `<label class="btn outline filebtn">データを読み込む<input type="file" accept="application/json,.json" data-a-change="data-import" hidden></label>
      <button class="danger-link" data-a="data-delete">マイデータをすべて削除</button>` : '<button class="btn outline" data-a="demo-reset" style="margin-top:8px">サンプルデータを初期状態に戻す</button>'}
      <p class="hint">保存先：この端末のブラウザ内（localStorage）。ブラウザのデータ削除や機種変更で消えるため、必要に応じて書き出してください。アカウント・同期はフェーズ3で対応予定です。</p></div>
    <p class="hint center">Belle. ${E(CONFIG.appVersion)}・開発版</p>`];
}

export function photoSoonSheet() {
  return ['写真・バーコードから登録', `<div class="card soft"><div class="row"><div class="iconbox">${I('camera')}</div><div class="grow"><b>準備中（フェーズ2）</b><p class="mini">写真から商品名・ブランド・色番の候補を読み取り、あなたが確認してから登録する機能を準備しています。画像だけから価格や使用期限を断定することはしません。</p></div></div></div>
  <p class="hint">${source('未接続')} 現在、画像は撮影・送信・保存されません。</p><button class="btn" data-a="close">閉じる</button>`];
}

export function confirmSheet(title, message, action, label, id = '') {
  return [title, `<p style="margin:12px 0">${message}</p><button class="btn danger" data-a="${action}" data-id="${id}">${label}</button><button class="btn outline" style="margin-top:10px" data-a="close">キャンセル</button>`];
}

