// 各タブ・画面の HTML を組み立てる（状態は変更しない）。
import { E, Y, I, heading, empty, pill, source, lockCard, monthSwitcher, catIcon, input, yenInput, select, checks } from './html.js';
import { monthLabel, shortDate, daysInMonth, weekdayOf, monthOf } from '../core/dates.js';
import { monthSummary, activePlansIn, expensesIn, categoryBreakdown } from '../domain/ledger.js';
import { candidates } from '../domain/review.js';
import { shelfSummary, activeCosmetics, archivedCosmetics, daysUntilUseBy } from '../domain/cosmetics.js';
import { eventProgress } from '../domain/events.js';
import { annualForecast } from '../domain/forecast.js';
import { check as can, currentPlan, PLAN_LIMITS, PRICE_PLAN, FEATURE_LABEL } from '../domain/entitlements.js';
import { REASONS } from '../domain/consult.js';
import { UNITS } from '../domain/compare.js';
import { INTENTS, remoteAdvisorAvailable } from '../services/advisor.js';
import { SPEND_CATEGORIES, COSMETIC_CATEGORIES, TEXTURES } from '../data/schema.js';

const KIND_LABEL = { avoid: '購入見送り', reduce: '代替価格へ変更', defer: '翌月へ移動' };
const ACTION_LABEL = { buy: '購入', avoid: '見送り', hold: '保留（予定に登録）' };

const footnote = (ctx) => `<p class="hint center">${ctx.state.mode === 'demo' ? 'サンプルの架空データで体験中です。実在の商品・店舗・価格ではありません。' : 'データはこの端末内にだけ保存されます（外部送信なし）。'}</p>`;

export function budgetCard(ctx, ym = ctx.ym) {
  const s = monthSummary(ctx.state, ym);
  const pct = s.budget > 0 ? Math.min(100, (s.forecast / s.budget) * 100) : 0;
  const over = s.remaining < 0;
  return `<section class="card hero" aria-label="予算">
    <div class="eyebrow">${E(monthLabel(ym))} / BEAUTY BUDGET</div>
    <p>予定を含めた残り</p>
    <div class="money ${over ? 'negative' : ''}" data-test="remaining">${Y(s.remaining)}</div>
    <div class="track" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100" aria-label="予算の使用率"><span style="width:${pct}%" class="${over ? 'over' : ''}"></span></div>
    <div class="between muted"><span>支払済み ${Y(s.spent)} ＋ 予定 ${Y(s.planned)}</span></div>
    <div class="between muted"><span>見込み <b data-test="forecast">${Y(s.forecast)}</b></span><span>予算 ${s.budget ? Y(s.budget) : '未設定'}</span></div>
    <div class="between" style="margin-top:12px">${s.budget ? pill(over ? '▲ 予算を超える見込み' : '● 予算内の見込み', over ? 'bad' : 'good') : pill('予算を設定してください', 'bad')}<button class="link" data-a="budget">予算変更</button></div>
  </section>`;
}

function candidateRow(c) {
  return `<div class="entry row"><div class="iconbox">${I(c.kind === 'avoid' ? 'cos' : c.kind === 'defer' ? 'plan' : 'spark')}</div>
    <div class="grow"><b>${E(c.title)}</b><div class="muted">${E(c.plan.title)}・${shortDate(c.plan.date)}</div><div class="mini">${E(c.detail)}</div></div>
    <div class="right"><div class="price ${c.kind === 'defer' ? '' : 'positive'}">${Y(c.value)}</div><div class="mini muted">${c.kind === 'defer' ? '繰延' : '削減候補'}</div><button class="link" data-a="review-open" data-id="${c.plan.id}">確認する</button></div></div>`;
}

export function planRow(ctx, p, { actions = true } = {}) {
  const protectedCat = ctx.state.settings.protect.includes(p.category);
  const overdue = p.status === 'planned' && p.date < ctx.today;
  return `<div class="entry row"><div class="datebox"><small>${Number(p.date.slice(5, 7))}月</small>${Number(p.date.slice(8))}</div>
    <div class="grow"><b>${E(p.title)}</b><div class="muted">${E(p.category)}${p.cosmeticCategory ? `・${E(p.cosmeticCategory)}` : ''}${protectedCat ? '・優先' : ''}${p.repeatMonths ? `・${p.repeatMonths}か月ごと` : ''}${overdue ? '・<span class="negative">予定日を過ぎています</span>' : ''}</div>
    ${actions && p.status === 'planned' ? `<div class="row gap4"><button class="link" data-a="plan-edit" data-id="${p.id}">変更</button><button class="link" data-a="plan-done" data-id="${p.id}">支払済みにする</button></div>` : ''}</div>
    <div class="price">${Y(p.amount)}</div></div>`;
}

// ───────── ホーム ─────────
export function home(ctx) {
  const { state, ym, today } = ctx;
  const cs = candidates(state, ym);
  const potential = cs.filter((c) => c.kind !== 'defer').reduce((s, c) => s + c.value, 0);
  const upcoming = state.plans.filter((p) => p.status === 'planned' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const nextEvent = state.events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const shelf = shelfSummary(state, today);
  return `${heading(`MY BEAUTY / ${ym.slice(5)}.${ym.slice(0, 4)}`, 'きれいを、私らしく。', '好きな美容を続けるための、お金の使い方。')}
  ${monthSwitcher(ym, monthLabel(ym))}${ym !== monthOf(today) ? `<button class="link center-block" data-a="month-today">今月に戻る</button>` : ''}
  ${budgetCard(ctx)}
  <div class="quick four">
    <button data-a="diagnose">${I('spark')}美容費診断</button>
    <button data-a="expense-add">${I('plus')}支出を記録</button>
    <button data-a="go-check">${I('check')}買う前に相談</button>
    <button data-a="go-advisor">${I('chat')}美容秘書</button>
  </div>
  <div class="section between"><h2>あなたへの見直し提案</h2>${pill(`${cs.length}件`)}</div>
  <div class="card soft">
    <div class="between"><div><div class="muted">削減候補（繰延を除く）</div><div class="money positive">${Y(potential)}</div></div><div class="iconbox sage">${I('spark')}</div></div>
    <p class="mini">守りたい美容（${E(state.settings.protect.join('・') || '指定なし')}）は対象外。ルールベースの提案です。</p>
    ${cs.length ? cs.slice(0, 2).map(candidateRow).join('') : empty('この月の予定に見直し候補はありません。')}
    <button class="btn secondary" data-a="go-review">すべての提案を見る</button>
  </div>
  <div class="section between"><h2>次の美容予定</h2><button class="link" data-a="go-plan">カレンダー →</button></div>
  <div class="card tight">${upcoming.map((p) => planRow(ctx, p, { actions: false })).join('') || empty('今後の予定はありません', '<button class="link" data-a="plan-add">＋ 予定を登録</button>')}</div>
  ${nextEvent ? (() => { const pr = eventProgress(state, nextEvent, today); return `<div class="card rose"><div class="row"><div class="iconbox">${I('heart')}</div><div class="grow"><b>${E(nextEvent.title)}まで あと${pr.daysLeft}日</b><div class="muted">準備 ${pr.done}/${pr.total}${pr.overdue ? `・目安日を過ぎたタスク ${pr.overdue}件` : ''}</div></div><button class="link" data-a="event-open" data-id="${nextEvent.id}">開く</button></div></div>`; })() : ''}
  ${shelf.soon.length ? `<div class="card"><div class="between"><h3>使用目安日が近いコスメ</h3><button class="link" data-a="go-cos">見る →</button></div>${shelf.soon.slice(0, 3).map((c) => `<div class="mini">・${E(c.name)}（${E(c.useBy)}）</div>`).join('')}<p class="hint">ご自身で登録した目安日です。品質・安全性の判定ではありません。</p></div>` : ''}
  <button class="btn outline" data-a="go-report">月のレポートを見る</button>
  ${footnote(ctx)}`;
}

// ───────── 見直し一覧 ─────────
export function review(ctx) {
  const { state, ym } = ctx;
  const cs = candidates(state, ym);
  const decided = state.decisions.filter((d) => d.month === ym && d.status === 'active');
  return `${heading('PERSONAL REVIEW', '美容費の見直し', 'あなたの優先順位を守りながら提案します。')}
  ${monthSwitcher(ym, monthLabel(ym))}${budgetCard(ctx)}
  <div class="card"><div class="between"><h2>守りたい美容</h2><button class="link" data-a="protect">変更</button></div>
    <p style="margin-top:8px">${state.settings.protect.length ? state.settings.protect.map((x) => pill(E(x), 'good')).join(' ') : '指定なし'}</p>
    <p class="hint">選んだカテゴリは自動の見直し候補から外します。</p></div>
  <div class="card"><h2>購入・予約前の提案</h2>${cs.map(candidateRow).join('') || empty('現在は候補がありません。')}
    <p class="hint">${source('ルールベース')} 手持ちコスメとの種類一致・登録した代替価格・時期の移動から提案しています。サロンの実在価格・空き状況は取得していません。</p></div>
  ${decided.length ? `<div class="card"><h2>この月に決めたこと</h2>${decided.map(decisionRow).join('')}</div>` : ''}
  <button class="btn secondary" data-a="go-home">ホームへ</button>`;
}

function decisionRow(d) {
  return `<div class="entry row"><div class="grow"><b>${E(d.title)}</b><div class="muted">${KIND_LABEL[d.kind]}${d.toDate ? `（${shortDate(d.toDate)}へ）` : ''}${d.source === 'consult' ? '・購入相談から' : ''}</div></div><span class="price ${d.kind === 'defer' ? '' : 'positive'}">${Y(d.amount)}</span><button class="iconbtn" data-a="decision-undo" data-id="${d.id}" aria-label="${E(d.title)}の決定を取り消す">${I('undo')}</button></div>`;
}

// ───────── カレンダー ─────────
export function calendar(ctx) {
  const { state, ym, ui, today } = ctx;
  const first = `${ym}-01`;
  let cells = ['日', '月', '火', '水', '木', '金', '土'].map((x) => `<small class="wd">${x}</small>`).join('') + '<span></span>'.repeat(weekdayOf(first));
  for (let i = 1; i <= daysInMonth(ym); i++) {
    const dt = `${ym}-${String(i).padStart(2, '0')}`;
    const has = state.plans.some((p) => p.status === 'planned' && p.date === dt);
    const ev = state.events.some((e) => e.date === dt);
    cells += `<button class="${ui.day === dt ? 'selected' : ''} ${dt === today ? 'today' : ''}" data-a="day" data-date="${dt}" aria-label="${i}日${has ? '・予定あり' : ''}${ev ? '・イベント' : ''}" ${ui.day === dt ? 'aria-pressed="true"' : ''}>${i}<span class="dots">${has ? '<i class="dot"></i>' : ''}${ev ? '<i class="dot ev"></i>' : ''}</span></button>`;
  }
  const inScope = (d) => (ui.day ? d === ui.day : monthOf(d) === ym);
  const plans = state.plans.filter((p) => p.status === 'planned' && inScope(p.date)).sort((a, b) => a.date.localeCompare(b.date));
  const done = state.plans.filter((p) => p.status === 'done' && inScope(p.date));
  const events = state.events.filter((e) => inScope(e.date) || e.tasks.some((t) => inScope(t.due)));
  const s = monthSummary(state, ym);
  return `${heading('BEAUTY CALENDAR', '美容の予定', '予約・購入・イベントを、予算とひとつに。')}
  <div class="card"><div class="between" style="margin-bottom:12px"><button class="roundbtn" data-a="month-prev" aria-label="前の月">‹</button><h2>${monthLabel(ym)}</h2><button class="roundbtn" data-a="month-next" aria-label="次の月">›</button></div><div class="cal">${cells}</div>
    <p class="hint"><i class="dot inline"></i> 予定 <i class="dot ev inline"></i> イベント</p></div>
  <div class="two"><div class="tile"><small>予定</small><strong>${activePlansIn(state, ym).length}件</strong></div><div class="tile"><small>予定費用</small><strong>${Y(s.planned)}</strong></div></div>
  <div class="section between"><h2>${ui.day ? `${shortDate(ui.day)}の予定` : 'この月の予定'}</h2>${ui.day ? '<button class="link" data-a="day-all">月全体を見る</button>' : ''}</div>
  <div class="card tight">${plans.map((p) => planRow(ctx, p)).join('') || empty('予定はありません')}
    ${events.map((x) => { const pr = eventProgress(state, x, today); return `<div class="entry row"><div class="iconbox">${I('heart')}</div><div class="grow"><b>${E(x.title)}</b><div class="muted">${shortDate(x.date)}・準備 ${pr.done}/${pr.total}</div></div><button class="link" data-a="event-open" data-id="${x.id}">開く</button></div>`; }).join('')}
    ${done.length ? `<div class="mini muted" style="padding-top:10px">支払済み：${done.map((p) => E(p.title)).join('、')}</div>` : ''}</div>
  <div class="stack"><button class="btn" data-a="plan-add">＋ 美容予定を登録</button><button class="btn secondary" data-a="event-new">✧ 大切な日の逆算プラン</button></div>`;
}

// ───────── 購入相談・比較 ─────────
export function check(ctx) {
  const { ui } = ctx;
  const tabs = [['consult', '購入相談'], ['alt', '代替コスメ比較'], ['salon', 'サロン料金比較']];
  const seg = `<div class="seg" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${ui.checkTab === k}" class="${ui.checkTab === k ? 'on' : ''}" data-a="checktab" data-tab="${k}">${t}</button>`).join('')}</div>`;
  const body = ui.checkTab === 'alt' ? altTool(ctx) : ui.checkTab === 'salon' ? salonTool(ctx) : consultTool(ctx);
  return `${heading('BEFORE YOU BUY', '買う前に、Belle.', '我慢ではなく、納得して選ぶために。')}${seg}${body}`;
}

function consultTool(ctx) {
  const { state, ui, today } = ctx;
  const d = ui.consultDraft || {};
  const gate = can(state, 'consult', monthOf(today));
  const usage = state.mode === 'demo' || gate.limit === Infinity ? '' : `<p class="hint">今月の購入相談：${gate.used}/${gate.limit}回（Free）</p>`;
  return `<div class="card"><form data-f="consult" novalidate>
    ${input('購入・検討しているもの', 'name', { value: d.name || '', required: true, attrs: 'maxlength="60" placeholder="例：新作リップ ローズ"' })}
    <div class="two">${select('種類', 'category', COSMETIC_CATEGORIES, d.category || 'リップ')}${yenInput('価格（円）', 'price', d.price ?? '', { required: true, attrs: 'placeholder="3850"' })}</div>
    <div class="two">${input('色番・色名', 'shade', { value: d.shade || '', attrs: 'maxlength="30" placeholder="例：03 ローズ"' })}${select('質感', 'texture', TEXTURES, d.texture || '', { required: false })}</div>
    <div class="two">${input('購入予定日', 'date', { type: 'date', value: d.date || today, required: true })}${select('今の気持ち', 'reason', REASONS, d.reason || REASONS[0])}</div>
    <button class="btn" ${gate.allowed ? '' : 'disabled'}>手持ちと予算をチェック</button>
    <button type="button" class="btn ghost" data-a="photo-soon">${I('camera')} 写真・バーコードから入力（準備中）</button>
  </form>${usage}${gate.allowed ? '' : `<p class="negative mini">${E(gate.reason)}</p>`}</div>
  ${!gate.allowed ? lockCard('consult', gate.reason) : ''}
  ${ui.consult ? consultResult(ctx) : ''}
  ${ui.consultDone ? consultDone(ctx) : ''}
  <div class="card rose"><div class="row"><div class="iconbox">${I('cos')}</div><div class="grow"><h2>マイコスメ</h2><small>使用中 ${activeCosmetics(state).length}点</small></div><button class="link" data-a="go-cos">開く →</button></div></div>
  <p class="hint">${source('ルールベース')} 登録済みの種類・色番・質感・名称の共通語で比較します。画像・色・成分のAI分析は未実装（フェーズ2）で、肌への合い方や効果の同等性は判定しません。</p>`;
}

function consultResult(ctx) {
  const a = ctx.ui.consult.analysis;
  const m = Number(a.ym.slice(5));
  return `<section class="card soft" id="result" aria-live="polite"><div class="eyebrow">BELLE. CHECK RESULT</div>
    <h2>${E(a.input.name)}</h2><div class="money">${Y(a.input.price)}</div><div class="muted">${E(a.input.category)}${a.input.shade ? `・${E(a.input.shade)}` : ''}${a.input.texture ? `・${E(a.input.texture)}` : ''}</div>
    <div class="rule"></div>
    <div class="between"><b>同じ種類の手持ち</b>${pill(`${a.matches.length}点`, a.matches.length ? 'bad' : 'good')}</div>
    ${a.matches.map((x) => `<div class="entry row top"><div class="swatch">${I('cos')}</div><div class="grow"><b>${E(x.cosmetic.name)}</b>${x.cosmetic.shade ? `<div class="muted">${E(x.cosmetic.shade)}${x.cosmetic.texture ? `・${E(x.cosmetic.texture)}` : ''}</div>` : ''}
      <ul class="facts">${x.same.map((s) => `<li class="same">似ている点：${E(s)}</li>`).join('')}${x.diff.map((s) => `<li class="diff">違う点：${E(s)}</li>`).join('')}</ul></div></div>`).join('') || '<p class="mini">同じ種類のコスメは登録されていません。</p>'}
    <div class="rule"></div>
    ${a.replacedPlan ? `<p class="mini">登録済みの予定「${E(a.replacedPlan.title)}」${Y(a.replacedPlan.amount)} を置き換えて計算しています。</p>` : ''}
    <small>購入後の${m}月の予定込み残予算</small><div class="money ${a.budget.after < 0 ? 'negative' : 'positive'}">${Y(a.budget.after)}</div>
    <div class="notice">${a.notes.map((n) => `<p>${E(n)}</p>`).join('')}</div>
    <details class="more"><summary>この結果で分からないこと</summary><ul>${a.missing.map((x) => `<li>${E(x)}</li>`).join('')}</ul></details>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="addToShelf" ${a.input.reason === 'その他' ? '' : 'checked'}> 購入したらマイコスメにも登録</label>
    <div class="stack" style="margin-top:14px">
      <button class="btn" data-a="consult-commit" data-act="buy">購入して支出に記録</button>
      <button class="btn secondary" data-a="consult-commit" data-act="avoid">今回は見送る</button>
      <button class="btn outline" data-a="consult-commit" data-act="hold">保留して予定に入れる</button>
    </div>
    <p class="hint">決めるのはあなたです。見送り額は自己申告の参考値で、実際の貯金とは扱いません。</p></section>`;
}

function consultDone(ctx) {
  const r = ctx.state.consults.find((c) => c.id === ctx.ui.consultDone);
  if (!r) return '';
  return `<div class="card soft" id="result"><div class="row"><div class="iconbox sage">${I('check')}</div><div class="grow"><b>${E(r.input.name)}：${ACTION_LABEL[r.action]}を記録しました</b><div class="muted">${r.status === 'undone' ? '取り消し済み' : 'レポートの履歴からも取り消せます'}</div></div></div>
  ${r.status === 'active' ? `<button class="btn outline" data-a="consult-undo" data-id="${r.id}" style="margin-top:10px">${I('undo')} 取り消す</button>` : ''}<button class="link" data-a="consult-new">別の商品を相談する</button></div>`;
}

function candidateInputs(prefix, n, fields, values = []) {
  return Array.from({ length: n }, (_, i) => `<fieldset class="cand"><legend>候補 ${i + 1}${i ? '（任意）' : ''}</legend>${fields(i, values[i] || {})}</fieldset>`).join('');
}

function altTool(ctx) {
  const { state, ui, today } = ctx;
  const gate = can(state, 'alternatives', monthOf(today));
  if (!gate.allowed) return lockCard('alternatives', gate.reason);
  const v = ui.altDraft || {};
  const r = ui.altResult;
  return `<div class="notice">${source('商品データ未連携')} 入力した商品同士を比較します。Belle. は商品・価格・成分のデータを持っていないため、候補を自動で探したり効果の同等性を判定したりはしません。</div>
  <div class="card"><form data-f="alt" novalidate>
    <fieldset class="cand"><legend>今使っている・欲しい商品</legend>${input('商品名', 'b_name', { value: v.b_name || '', required: true, attrs: 'maxlength="60"' })}<div class="three">${yenInput('価格', 'b_price', v.b_price ?? '', { required: true })}${input('容量', 'b_volume', { value: v.b_volume || '', attrs: 'inputmode="numeric"' })}${select('単位', 'b_unit', UNITS, v.b_unit || 'ml')}</div></fieldset>
    ${candidateInputs('c', 3, (i, c) => `${input('商品名', `c${i}_name`, { value: c.name || '', required: i === 0, attrs: 'maxlength="60"' })}<div class="three">${yenInput('価格', `c${i}_price`, c.price ?? '')}${input('容量', `c${i}_volume`, { value: c.volume || '', attrs: 'inputmode="numeric"' })}${select('単位', `c${i}_unit`, UNITS, c.unit || 'ml')}</div>`, v.cands)}
    <button class="btn">比較する</button></form></div>
  ${r ? `<section class="card soft" id="result"><div class="eyebrow">COMPARISON</div><h2>${E(r.base.name)} ${Y(r.base.price)}${r.base.unitPrice !== null ? `<small class="muted">（${r.base.unitPrice}円/${E(r.base.unit)}）</small>` : ''}</h2>
    ${r.rows.map((x, i) => `<div class="entry"><div class="between"><b>${E(x.name)}</b><span class="price">${Y(x.price)}</span></div>
      <div class="mini">価格差：<b class="${x.priceDiff >= 0 ? 'positive' : 'negative'}">${x.priceDiff >= 0 ? `${Y(x.priceDiff)} 安い` : `${Y(-x.priceDiff)} 高い`}</b></div>
      <div class="mini">${x.unitDiff !== null ? `容量単価：${x.unitPrice}円/${E(x.unit)}（${x.unitDiff >= 0 ? `${x.unitDiff}円 安い` : `${-x.unitDiff}円 高い`}）` : E(x.unitNote)}</div>
      <button class="link" data-a="alt-to-consult" data-i="${i}">この候補を購入相談にかける →</button></div>`).join('')}
    <p class="hint">価格・容量はあなたの入力値です。成分が似ていても、同じ効果・安全性を意味しません。</p></section>` : ''}`;
}

function salonTool(ctx) {
  const { state, ui, today } = ctx;
  const gate = can(state, 'salon', monthOf(today));
  if (!gate.allowed) return lockCard('salon', gate.reason);
  const v = ui.salonDraft || {};
  const r = ui.salonResult;
  const targets = r ? state.plans.filter((p) => p.status === 'planned' && p.category === r.category && p.date >= today) : [];
  return `<div class="notice">${source('サロンデータ未連携')} 予約サイト等の料金は自動取得していません。確認した料金を入力して比較します。</div>
  <div class="card"><form data-f="salon" novalidate>
    <div class="two">${select('メニューの種類', 'category', SPEND_CATEGORIES.filter((c) => c !== 'スキンケア' && c !== 'メイク'), v.category || 'ヘア')}${input('年間の利用回数', 'visits', { value: v.visits || 6, required: true, attrs: 'inputmode="numeric"' })}</div>
    <fieldset class="cand"><legend>今のお店</legend>${input('店舗・メニュー名', 'cur_name', { value: v.cur_name || '', required: true, attrs: 'maxlength="40"' })}<div class="two">${yenInput('1回の料金', 'cur_price', v.cur_price ?? '', { required: true })}${yenInput('追加料金（毎回）', 'cur_extra', v.cur_extra ?? '')}</div></fieldset>
    ${candidateInputs('s', 2, (i, c) => `${input('店舗・メニュー名', `s${i}_name`, { value: c.name || '', required: i === 0, attrs: 'maxlength="40"' })}<div class="three">${yenInput('初回料金', `s${i}_first`, c.firstPrice ?? '')}${yenInput('通常料金', `s${i}_regular`, c.regularPrice ?? '')}${yenInput('追加料金', `s${i}_extra`, c.extraFee ?? '')}</div>${input('条件メモ', `s${i}_note`, { value: c.note || '', attrs: 'maxlength="80" placeholder="例：平日のみ・指名料別"' })}`, v.cands)}
    <button class="btn">年間で比較する</button></form></div>
  ${r ? `<section class="card soft" id="result"><div class="eyebrow">ANNUAL COMPARISON</div><h2>${E(r.current.name)}：年 ${Y(r.current.annual)}</h2><p class="mini">${r.visits}回 × ${Y(r.current.regularPrice + (r.current.extraFee || 0))}</p>
    ${r.rows.map((x, i) => `<div class="entry"><div class="between"><b>${E(x.name)}</b><span class="price">年 ${Y(x.annual)}</span></div>
      <div class="mini">年間差額：<b class="${x.annualDiff >= 0 ? 'positive' : 'negative'}">${x.annualDiff >= 0 ? `${Y(x.annualDiff)} 少ない` : `${Y(-x.annualDiff)} 多い`}</b>${x.firstYearOnly ? '（初回料金は1回目のみ）' : ''}</div>${x.note ? `<div class="mini muted">条件：${E(x.note)}</div>` : ''}
      ${targets.length ? targets.slice(0, 2).map((p) => `<button class="link" data-a="salon-apply" data-i="${i}" data-id="${p.id}">「${E(p.title)}」(${shortDate(p.date)})の代替価格に ${Y(x.regularPrice + (x.extraFee || 0))} を設定</button>`).join('') : ''}</div>`).join('')}
    <p class="hint">料金・回数が一年間一定と仮定した試算です。代替価格を設定すると、見直し提案に反映されます（予約は行いません）。</p></section>` : ''}`;
}

// ───────── 美容秘書 ─────────
export function advisor(ctx) {
  const { ui } = ctx;
  const a = ui.advisorAnswer;
  return `${heading('BEAUTY CONCIERGE', '美容秘書に相談', 'あなたの予算・予定・手持ちから答えます。')}
  <div class="notice">${source(remoteAdvisorAvailable() ? 'AI接続中' : 'AI未接続・ルールベース')} 現在は生成AIを使わず、アプリの計算だけで回答します。生成AIによる自由な相談はフェーズ2で追加予定です。</div>
  <div class="chips">${INTENTS.map((x) => `<button class="chip ${ui.advisorIntent === x.id ? 'on' : ''}" data-a="advisor-ask" data-intent="${x.id}">${E(x.label)}</button>`).join('')}</div>
  ${ui.advisorIntent === 'cut' ? `<form data-f="advisor-cut" class="card">${yenInput('抑えたい金額（円）', 'amount', ui.advisorAmount ?? '', { required: true, attrs: 'placeholder="5000"' })}<button class="btn">案を出す</button></form>` : ''}
  ${a ? `<section class="card soft" aria-live="polite"><div class="eyebrow">ANSWER</div><h2>${E(a.title)}</h2>${a.lines.map((l) => `<p class="${l.startsWith('・') ? 'mini' : ''}">${E(l)}</p>`).join('')}
    <div class="stack" style="margin-top:12px">${a.actions.map((x) => x.type === 'go' ? `<button class="btn secondary" data-a="go-${x.to}">${E(x.label)}</button>` : x.type === 'review' ? `<button class="btn outline" data-a="review-open" data-id="${x.planId}">${E(x.label)}</button>` : x.type === 'event' ? `<button class="btn secondary" data-a="event-new">${E(x.label)}</button>` : '').join('')}</div>
    <p class="hint">${source('ルールベース')} 金額はすべてアプリの計算です。</p></section>` : ''}
  <div class="card"><label class="field"><span>自由に質問する</span><textarea rows="2" disabled placeholder="生成AIの接続後に利用できます"></textarea></label><p class="hint">自由入力はAI接続後に有効になります。送信する情報は予算・予定・手持ちの種類など必要最小限に限り、送信前に説明します。</p></div>`;
}

// ───────── マイコスメ ─────────
export function cosmetics(ctx) {
  const { state, ui, today } = ctx;
  const s = shelfSummary(state, today);
  const list = ui.cosTab === 'archived' ? archivedCosmetics(state) : activeCosmetics(state);
  const filtered = ui.cosFilter ? list.filter((c) => c.category === ui.cosFilter) : list;
  const gate = can(state, 'cosmetics', monthOf(today));
  return `${heading('MY BEAUTY SHELF', 'マイコスメ', '持っているものを、大切に使う。')}
  <div class="two section"><div class="tile"><small>使用中</small><strong>${s.count}点</strong></div><div class="tile"><small>購入時の合計</small><strong>${Y(s.total)}</strong></div></div>
  <div class="seg small"><button class="${ui.cosTab !== 'archived' ? 'on' : ''}" data-a="costab" data-tab="active">使用中 ${s.count}</button><button class="${ui.cosTab === 'archived' ? 'on' : ''}" data-a="costab" data-tab="archived">使い切り ${s.archived}</button></div>
  <div class="chips scroll"><button class="chip ${!ui.cosFilter ? 'on' : ''}" data-a="cosfilter" data-cat="">すべて</button>${Object.keys(s.byCategory).map((c) => `<button class="chip ${ui.cosFilter === c ? 'on' : ''}" data-a="cosfilter" data-cat="${E(c)}">${E(c)} ${s.byCategory[c]}</button>`).join('')}</div>
  <div class="card tight">${filtered.map((c) => {
    const days = daysUntilUseBy(c, today);
    return `<div class="entry row"><div class="swatch">${I(c.category === 'スキンケア' ? 'bottle' : 'cos')}</div><div class="grow"><b>${E(c.name)}</b><div class="muted">${E(c.category)}${c.shade ? `・${E(c.shade)}` : ''}${c.texture ? `・${E(c.texture)}` : ''}${c.price ? `・${Y(c.price)}` : ''}</div>
      ${c.status === 'active' && days !== null ? pill(days < 0 ? `使用目安を${-days}日経過` : `使用目安まで${days}日`, days <= 30 ? 'bad' : '') : ''}${c.status === 'archived' ? `<span class="mini muted">使い切り ${E(c.archivedAt)}</span>` : ''}</div>
      <div class="col">${c.status === 'active' ? `<button class="link" data-a="cos-edit" data-id="${c.id}">編集</button><button class="link" data-a="cos-archive" data-id="${c.id}">使い切り</button>` : `<button class="link" data-a="cos-restore" data-id="${c.id}">戻す</button>`}</div></div>`;
  }).join('') || empty(ui.cosTab === 'archived' ? '使い切ったコスメはまだありません' : 'コスメはまだ登録されていません。<br>よく使う1〜2点からで大丈夫です。')}</div>
  ${gate.allowed ? '<button class="btn" data-a="cos-add">＋ コスメを登録</button>' : lockCard('cosmetics', gate.reason)}
  <button class="btn ghost" data-a="photo-soon">${I('camera')} 写真から登録（AI画像認識・準備中）</button>
  ${state.mode !== 'demo' && gate.limit !== Infinity ? `<p class="hint center">登録 ${gate.used}/${gate.limit}点（${currentPlan(state) === 'plus' ? 'Plus' : 'Free'}）</p>` : ''}
  <p class="hint">使用目安日はご自身で登録した日付です。安全性・品質を判定するものではありません。</p>`;
}

// ───────── レポート ─────────
export function report(ctx) {
  const { state, ym, today } = ctx;
  const s = monthSummary(state, ym);
  const br = categoryBreakdown(state, ym);
  const maxCat = Math.max(1, ...br.map((c) => c.spent + c.planned));
  const fc = annualForecast(state, ym, 12);
  const detail = can(state, 'forecastDetail', monthOf(today)).allowed;
  const maxRow = Math.max(1, ...fc.rows.map((r) => Math.max(r.total, r.budget)));
  const decisions = state.decisions.filter((d) => d.month === ym && d.status === 'active');
  const consults = state.consults.filter((c) => monthOf(c.createdAt.slice(0, 10)) === ym || monthOf(c.input.date) === ym).slice(-8).reverse();
  const exps = expensesIn(state, ym).sort((a, b) => b.date.localeCompare(a.date));
  return `${heading('MONTHLY REVIEW', '美容レポート', '記録ではなく、選択の成果を振り返る。')}
  ${monthSwitcher(ym, monthLabel(ym))}
  <div class="card hero"><small>見直し決定額（自己申告）</small><div class="money" data-test="savings">${Y(s.savings)}</div>
    <div class="rule"></div><div class="between"><small>Plus 月額（企画案）</small><b>${Y(PRICE_PLAN.plusMonthly)}</b></div>
    <div class="between"><small>見直し額との差（参考）</small><b class="${s.savings >= PRICE_PLAN.plusMonthly ? 'positive' : 'negative'}">${Y(s.savings - PRICE_PLAN.plusMonthly)}</b></div>
    <div class="between"><small>翌月へ繰延（削減額に含めない）</small><b>${Y(s.deferred)}</b></div>
    <p class="hint">購入見送り・価格変更の決定額です。実際の節約額や貯金を保証しません。</p></div>
  <div class="two"><div class="tile"><small>支払済み</small><strong>${Y(s.spent)}</strong></div><div class="tile"><small>月末見込み</small><strong>${Y(s.forecast)}</strong></div></div>
  <div class="card"><h2>カテゴリ別（支払済み＋予定）</h2>${br.map((c) => `<div class="between" style="margin-top:12px"><small>${c.category}</small><b>${Y(c.spent + c.planned)}${c.planned ? `<small class="muted">（予定 ${Y(c.planned)}）</small>` : ''}</b></div><div class="track thin" aria-hidden="true"><span style="width:${((c.spent + c.planned) / maxCat) * 100}%"></span><span class="ghost" style="width:${(c.planned / maxCat) * 100}%"></span></div>`).join('')}</div>
  <div class="card"><div class="between"><h2>12か月の推計</h2>${pill('推計')}</div>
    <div class="two" style="margin-top:10px"><div><small>12か月の推計合計</small><div class="price">${Y(fc.total)}</div></div><div><small>12か月の予算合計</small><div class="price">${Y(fc.budget)}</div></div></div>
    ${detail ? `<div class="bars" role="img" aria-label="月別の推計">${fc.rows.map((r) => `<div class="bar"><span class="b-budget" style="height:${(r.budget / maxRow) * 100}%"></span><span class="b-total ${r.total > r.budget && r.budget ? 'over' : ''}" style="height:${(r.total / maxRow) * 100}%"></span><small>${Number(r.ym.slice(5))}</small></div>`).join('')}</div>
      <p class="hint">濃い棒＝実績＋予定＋繰り返し設定からの推計、薄い棒＝予算。登録した予定と繰り返し周期だけから計算しています（季節変動は含みません）。</p>` : `<p class="hint">月別の推計グラフは Plus の機能です。</p><button class="link" data-a="go-premium">Plus を見る →</button>`}
    <p class="hint">参考：この月の見込み×12 ＝ ${Y(s.forecast * 12)}（単純換算）</p></div>
  <div class="card"><h2>見直し履歴</h2>${decisions.map(decisionRow).join('') || empty('見直し提案や購入相談で決めると、ここに反映されます。')}</div>
  <div class="card"><h2>購入相談の履歴</h2>${consults.map((c) => `<div class="entry row"><div class="grow"><b>${E(c.input.name)}</b><div class="muted">${ACTION_LABEL[c.action]}・${Y(c.input.price)}${c.status === 'undone' ? '・取り消し済み' : ''}</div></div>${c.status === 'active' ? `<button class="iconbtn" data-a="consult-undo" data-id="${c.id}" aria-label="${E(c.input.name)}の相談結果を取り消す">${I('undo')}</button>` : ''}</div>`).join('') || empty('まだ相談はありません')}</div>
  <div class="card"><div class="between"><h2>支出の記録</h2><button class="link" data-a="expense-add">＋ 追加</button></div>${exps.map((x) => `<div class="entry row"><div class="grow"><b>${E(x.title)}</b><div class="muted">${shortDate(x.date)}・${E(x.category)}${x.sourcePlanId ? '・予定から' : ''}</div></div><span class="price">${Y(x.amount)}</span><button class="link" data-a="expense-edit" data-id="${x.id}">編集</button></div>`).join('') || empty('この月の記録はありません')}</div>
  ${footnote(ctx)}`;
}

// ───────── Plus ─────────
export function premium(ctx) {
  const { state } = ctx;
  const plan = currentPlan(state);
  const L = PLAN_LIMITS;
  const fmt = (v, unit = '') => (v === true ? '○' : v === false ? '—' : v === Infinity ? '無制限' : `${v}${unit}`);
  const rows = [
    ['美容費・予定・カレンダー', '○', '○'],
    [FEATURE_LABEL.cosmetics, fmt(L.free.cosmetics, '点'), fmt(L.plus.cosmetics, '点')],
    [`${FEATURE_LABEL.consult}（月）`, fmt(L.free.consult, '回'), fmt(L.plus.consult, '回')],
    [`${FEATURE_LABEL.advisor}・AI（月）`, fmt(L.free.advisor, '回'), fmt(L.plus.advisor, '回')],
    [FEATURE_LABEL.alternatives, fmt(L.free.alternatives), fmt(L.plus.alternatives)],
    [FEATURE_LABEL.salon, fmt(L.free.salon), fmt(L.plus.salon)],
    [FEATURE_LABEL.events, fmt(L.free.events, '件'), fmt(L.plus.events)],
    [FEATURE_LABEL.forecastDetail, '簡易', '○'],
  ];
  return `${heading('BELLE. PLUS', '美容に、納得できる選択を。', '買う前の判断を、毎月サポート。')}
  <div class="premium"><div class="serif" style="font-size:32px;font-style:italic">Belle. plus</div><div class="money" style="margin:12px 0">${Y(PRICE_PLAN.plusMonthly)} <small>/ 月（企画価格）</small></div><div class="muted">年額プラン案 ${Y(PRICE_PLAN.plusYearly)}</div><p style="margin-top:14px">手持ちと予算を踏まえた購入相談、代替・サロン比較、イベント準備をまとめて。</p></div>
  <div class="card"><div class="between"><h2>プラン比較</h2><small>Free / Plus</small></div><table class="plans"><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>
  ${state.mode === 'demo' ? '<div class="notice">デモでは全機能を体験できます。自分のデータで始めると Free プランになります。</div>'
    : `<div class="card"><p>現在のプラン：<b>${plan === 'plus' ? 'Plus（開発版・請求なし）' : 'Free'}</b></p><button class="btn" data-a="trial-toggle">${plan === 'plus' ? 'Free に戻す' : 'Plus を試す（請求なし）'}</button></div>`}
  <p class="hint">料金・無料枠は企画案で、正式なものではありません。この開発版には決済機能がなく、請求・契約は一切発生しません。</p>
  <button class="link" data-a="go-home">ホームに戻る</button>`;
}

// ───────── 初回（オンボーディング） ─────────
export function onboarding(ctx) {
  const { ui, state, today } = ctx;
  const step = ui.onboard?.step || 0;
  const w = ui.onboard || {};
  const bars = (n) => `<div class="step">${[1, 2, 3].map((x) => `<span class="${x <= n ? 'on' : ''}"></span>`).join('')}</div>`;
  if (step === 0) {
    return `<div class="welcome"><div class="brand big">Belle.</div><div class="tag">BEAUTY, IN BALANCE.</div>
      <h1 style="margin-top:28px">美容に使うお金を、<br>もっと価値のあるものに。</h1>
      <p class="tagline">買う前・予約する前に開く、あなたの美容アドバイザー。手持ちコスメと予算から、納得できる選択をサポートします。</p>
      <div class="stack" style="margin-top:28px"><button class="btn" data-a="onboard-start">30秒の無料診断をはじめる</button><button class="btn outline" data-a="onboard-demo">サンプルデータで体験する</button></div>
      <p class="hint center">登録・ログイン不要。データはこの端末内に保存されます。</p></div>`;
  }
  if (step === 1) {
    return `${bars(1)}<div class="eyebrow">STEP 1 / 3</div><h1>毎月、美容にいくら使いたいですか？</h1><p class="tagline">無理なく続けられる金額で大丈夫。あとから変更できます。</p>
      <form data-f="onboard1" class="card" novalidate>${yenInput('月の美容予算（円）', 'budget', w.budget ?? '', { required: true, attrs: 'placeholder="25000"' })}
      <div class="chips">${[10000, 20000, 30000, 50000].map((v) => `<button type="button" class="chip" data-a="onboard-preset" data-v="${v}">${Y(v)}</button>`).join('')}</div>
      <button class="btn" style="margin-top:14px">次へ</button></form>`;
  }
  if (step === 2) {
    return `${bars(2)}<div class="eyebrow">STEP 2 / 3</div><h1>大切にしたい美容は？</h1><p class="tagline">選んだものは見直し提案の対象外にします（複数可・なしでもOK）。</p>
      <form data-f="onboard2" class="card">${checks('protect', SPEND_CATEGORIES, w.protect || [])}<button class="btn">次へ</button></form>`;
  }
  if (step === 3) {
    const ym = monthOf(today);
    return `${bars(3)}<div class="eyebrow">STEP 3 / 3</div><h1>今月の美容の予定・支出は？</h1><p class="tagline">分かるものだけ入力してください。スキップもできます。</p>
      <form data-f="onboard3" class="card" novalidate>
      ${[['ヘア', '美容室'], ['ネイル', 'ネイル'], ['アイ', 'まつ毛・眉'], ['メイク', 'コスメ購入']].map(([c, t], i) => `<div class="quickrow"><span>${t}</span>${yenInput(`${t}の金額（円）`, `q${i}`, w[`q${i}`] ?? '', { attrs: 'placeholder="0"' })}<input type="hidden" name="c${i}" value="${c}"></div>`).join('')}
      <p class="hint">${monthLabel(ym)}の予定として登録します（あとで日付・内容を変更できます）。</p>
      <button class="btn">診断結果を見る</button><button type="button" class="btn ghost" data-a="onboard-skip">スキップ</button></form>`;
  }
  // 結果
  const s = monthSummary(state, monthOf(today));
  const cs = candidates(state, monthOf(today));
  return `<div class="eyebrow">YOUR RESULT</div><h1>あなたの美容費診断</h1>
    <div class="card hero"><small>今月の予定込みの見込み</small><div class="money">${Y(s.forecast)}</div><small>予算 ${Y(s.budget)}</small><div class="rule"></div>
    <b class="${s.remaining < 0 ? 'negative' : 'positive'}">${s.forecast === 0 ? 'まだ予定・支出の登録がありません' : s.remaining < 0 ? `${Y(-s.remaining)} の見直しが必要な見込み` : `${Y(s.remaining)} の余裕があります`}</b></div>
    <div class="card"><h2>次にすること</h2><ul class="steps">
      ${s.forecast === 0 ? '<li>美容の予定を1件登録すると、予算への影響が分かります</li>' : ''}
      ${cs.length ? `<li>見直し候補が${cs.length}件あります</li>` : ''}
      <li>気になるコスメは「買う前に相談」で手持ち・予算と照らし合わせ</li>
      <li>よく使うコスメを1〜2点登録すると、重複チェックができます</li></ul>
      <p class="hint">守りたい美容：${E(state.settings.protect.join('・') || '指定なし')}</p></div>
    <button class="btn" data-a="onboard-finish">はじめる</button>`;
}

export const SCREENS = { home, review, plan: calendar, check, advisor, cos: cosmetics, report, premium };
