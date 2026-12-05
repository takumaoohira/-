// アプリ本体：状態の保持・画面切替・操作の受付。
// 変更はすべて「コピーに対して実行 → 成功したら差し替えて保存」で行い、途中で失敗しても状態が壊れないようにする。
import { todayISO, monthOf, addMonthsToMonth } from './core/dates.js';
import { ValidationError } from './core/validate.js';
import { emptyState } from './data/schema.js';
import { demoState } from './data/demo-seed.js';
import * as store from './data/store.js';
import * as rec from './domain/records.js';
import { applyCandidate, undoDecision } from './domain/review.js';
import { analyzeConsult, commitConsult, undoConsult } from './domain/consult.js';
import { addCosmetic, updateCosmetic, archiveCosmetic, restoreCosmetic, deleteCosmetic } from './domain/cosmetics.js';
import { createEvent, toggleTask, linkTaskToPlan, deleteEvent } from './domain/events.js';
import { compareAlternatives, compareSalons } from './domain/compare.js';
import { check as can, consume, setTrialPlan, currentPlan } from './domain/entitlements.js';
import { ruleAnswer } from './services/advisor.js';
import { SCREENS, onboarding } from './ui/screens.js';
import * as S from './ui/sheets.js';
import { E, I } from './ui/html.js';

const $ = (s, root = document) => root.querySelector(s);
const main = $('#main');
const nav = $('#nav');
const overlay = $('#overlay');
const header = $('#header');

const today = () => todayISO();
let state;
const ui = {
  tab: 'home', ym: monthOf(today()), day: '', checkTab: 'consult', cosTab: 'active', cosFilter: '',
  consultDraft: null, consult: null, consultDone: null, altDraft: null, altResult: null, salonDraft: null, salonResult: null,
  advisorIntent: '', advisorAnswer: null, advisorAmount: '', onboard: null, diag: null, sheet: null,
};

// ───────── 起動 ─────────
function boot() {
  const mode = store.loadMode();
  state = mode ? store.load(mode, today()) : emptyState({ mode: 'personal' });
  if (!mode || (state.mode === 'personal' && !state.profile.onboarded)) ui.onboard = { step: 0 };
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

const ctx = () => ({ state, ui, today: today(), ym: ui.ym });

function persist() {
  if (!store.save(state)) toast('端末に保存できませんでした（空き容量・プライベートモードをご確認ください）');
}

/** 状態変更の共通処理。fn はコピーした状態を受け取って変更する */
function commit(fn, message) {
  const draft = structuredClone(state);
  const result = fn(draft);
  state = draft;
  persist();
  render(false);
  if (ui.sheet) renderSheet();
  if (message) toast(message);
  return result;
}

// ───────── 描画 ─────────
function renderHeader() {
  const demo = state.mode === 'demo';
  header.innerHTML = `<div><div class="brand">Belle.</div><div class="tag">BEAUTY, IN BALANCE.</div></div>
    <div class="row gap6">${ui.onboard ? '' : `<span class="modebadge ${demo ? 'demo' : ''}" title="${demo ? '架空のサンプルデータを表示中' : '自分のデータを表示中'}">${demo ? 'DEMO' : currentPlan(state) === 'plus' ? 'PLUS' : 'FREE'}</span>
    <button class="pill" data-a="go-premium">✧ Plus</button><button class="iconbtn" data-a="settings" aria-label="設定">${I('settings')}</button>`}</div>`;
}

function render(scroll = true) {
  renderHeader();
  if (ui.onboard) {
    main.innerHTML = onboarding(ctx());
    nav.hidden = true;
  } else {
    const screen = SCREENS[ui.tab] || SCREENS.home;
    main.innerHTML = screen(ctx());
    nav.hidden = false;
    const tabs = [['home', 'home', 'ホーム'], ['plan', 'plan', '予定'], ['check', 'check', '購入相談'], ['cos', 'cos', 'コスメ'], ['report', 'report', 'レポート']];
    const activeTab = { review: 'home', advisor: 'home', premium: '' }[ui.tab] ?? ui.tab;
    nav.innerHTML = tabs.map(([t, i, n]) => `<button data-a="go-${t}" class="${activeTab === t ? 'active' : ''}" ${activeTab === t ? 'aria-current="page"' : ''}>${I(i)}${n}</button>`).join('');
  }
  if (scroll) window.scrollTo(0, 0);
}

let lastFocus = null;
function openSheet(kind, id = null) {
  if (!ui.sheet) lastFocus = document.activeElement;
  ui.sheet = { kind, id };
  renderSheet();
  const first = overlay.querySelector('input:not([type=hidden]),select,button:not(.close)');
  (first || overlay.querySelector('.sheet'))?.focus();
}

function sheetContent() {
  const c = ctx();
  const { kind, id } = ui.sheet;
  const plan = state.plans.find((p) => p.id === id);
  switch (kind) {
    case 'expense': return S.expenseForm(c, state.expenses.find((x) => x.id === id));
    case 'plan': return S.planForm(c, plan);
    case 'plan-done': return plan ? S.planDoneForm(c, plan) : null;
    case 'budget': return S.budgetForm(c);
    case 'protect': return S.protectForm(c);
    case 'cosmetic': return S.cosmeticForm(c, state.cosmetics.find((x) => x.id === id));
    case 'review': return plan ? S.reviewSheet(c, plan) : null;
    case 'event-new': return S.eventForm(c);
    case 'event': { const ev = state.events.find((x) => x.id === id); return ev ? S.eventSheet(c, ev) : null; }
    case 'diagnose': return S.diagnosisSheet(c);
    case 'settings': return S.settingsSheet(c);
    case 'photo': return S.photoSoonSheet();
    case 'confirm-delete': return S.confirmSheet('マイデータの削除', 'この端末に保存したマイデータ（予算・支出・予定・コスメ・履歴）をすべて削除します。元に戻せません。', 'data-delete-confirm', 'すべて削除する');
    default: return null;
  }
}

function renderSheet() {
  const content = ui.sheet && sheetContent();
  if (!content) { closeSheet(); return; }
  const [title, body] = content;
  overlay.innerHTML = `<div class="modal" data-a="backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
    <div class="grabber" aria-hidden="true"></div><div class="between"><h2 id="sheet-title">${E(title)}</h2><button class="close" data-a="close" aria-label="閉じる">×</button></div>${body}</section></div>`;
  document.body.classList.add('locked');
}

function closeSheet() {
  ui.sheet = null;
  overlay.innerHTML = '';
  document.body.classList.remove('locked');
  if (lastFocus?.isConnected) lastFocus.focus();
}

/** プログラムの不具合（利用者向けの入力エラー以外）はコンソールに残す */
function reportBug(err) {
  if (err instanceof TypeError || err instanceof ReferenceError || err instanceof RangeError || err instanceof SyntaxError) console.error(err);
}

let toastTimer;
function toast(text) {
  const el = $('#status');
  el.innerHTML = `<div class="toast">${E(text)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.innerHTML = ''; }, 2600);
}

function showErrors(form, err) {
  form.querySelectorAll('.err').forEach((x) => x.remove());
  form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
  if (err instanceof ValidationError) {
    let first = null;
    for (const [name, msg] of Object.entries(err.errors)) {
      const el = form.querySelector(`[name="${CSS.escape(name)}"]`) || form.querySelector(`[name$="_${CSS.escape(name)}"]`);
      const note = `<small class="err" role="alert">${E(msg)}</small>`;
      if (el) { el.setAttribute('aria-invalid', 'true'); el.closest('label,fieldset')?.insertAdjacentHTML('beforeend', note); first ||= el; } else form.insertAdjacentHTML('afterbegin', note);
    }
    first?.focus();
  } else {
    form.insertAdjacentHTML('afterbegin', `<small class="err" role="alert">${E(err.message || 'エラーが発生しました')}</small>`);
  }
}

function go(tab) {
  ui.tab = tab;
  closeSheet();
  render();
}

function switchMode(mode) {
  persist();
  store.saveMode(mode);
  state = store.load(mode, today());
  ui.ym = monthOf(today());
  ui.consult = ui.consultDone = ui.altResult = ui.salonResult = ui.advisorAnswer = null;
  ui.onboard = state.mode === 'personal' && !state.profile.onboarded ? { step: 0 } : null;
  ui.tab = 'home';
  closeSheet();
  render();
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const newToken = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

// ───────── クリック操作 ─────────
const actions = {
  close: () => closeSheet(),
  backdrop: (b, e) => { if (e.target === b) closeSheet(); },
  settings: () => openSheet('settings'),
  'month-prev': () => { ui.ym = addMonthsToMonth(ui.ym, -1); ui.day = ''; render(false); },
  'month-next': () => { ui.ym = addMonthsToMonth(ui.ym, 1); ui.day = ''; render(false); },
  'month-today': () => { ui.ym = monthOf(today()); render(false); },
  budget: () => openSheet('budget'),
  protect: () => openSheet('protect'),
  diagnose: () => { ui.diag = { step: 1, budget: state.settings.defaultBudget, protect: [...state.settings.protect] }; openSheet('diagnose'); },
  'diag-apply': () => {
    const w = ui.diag;
    commit((s) => { rec.setBudget(s, monthOf(today()), w.budget, { asDefault: true }); rec.setProtect(s, w.protect); }, '診断結果を反映しました');
    ui.ym = monthOf(today());
    go('review');
  },
  'expense-add': () => openSheet('expense'),
  'expense-edit': (b) => openSheet('expense', Number(b.dataset.id)),
  'expense-delete': (b) => { commit((s) => rec.deleteExpense(s, Number(b.dataset.id)), '支出を削除しました'); closeSheet(); },
  'plan-add': () => openSheet('plan'),
  'plan-edit': (b) => openSheet('plan', Number(b.dataset.id)),
  'plan-done': (b) => openSheet('plan-done', Number(b.dataset.id)),
  'plan-delete': (b) => { commit((s) => rec.deletePlan(s, Number(b.dataset.id)), '予定を削除しました'); closeSheet(); },
  day: (b) => { ui.day = ui.day === b.dataset.date ? '' : b.dataset.date; render(false); },
  'day-all': () => { ui.day = ''; render(false); },
  'review-open': (b) => openSheet('review', Number(b.dataset.id)),
  'review-apply': (b) => { commit((s) => applyCandidate(s, Number(b.dataset.id)), '見直しを反映しました（取り消し可）'); closeSheet(); },
  'decision-undo': (b) => {
    const d = state.decisions.find((x) => x.id === Number(b.dataset.id));
    if (d?.source === 'consult') {
      const c = state.consults.find((x) => x.effects.decisionId === d.id && x.status === 'active');
      if (c) return commit((s) => undoConsult(s, c.id), '取り消しました');
    }
    commit((s) => undoDecision(s, Number(b.dataset.id)), '取り消しました');
  },
  checktab: (b) => { ui.checkTab = b.dataset.tab; render(false); },
  'consult-commit': (b) => {
    if (!ui.consult) return;
    const addToShelf = $('#addToShelf')?.checked;
    const { analysis, token } = ui.consult;
    const r = commit((s) => commitConsult(s, analysis, b.dataset.act, { token, today: today(), addToShelf }), { buy: '支出に記録しました', avoid: '見送りを記録しました', hold: '予定に登録しました' }[b.dataset.act]);
    ui.consult = null;
    ui.consultDraft = null;
    ui.consultDone = r.id;
    render(false);
    $('#result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  'consult-undo': (b) => commit((s) => undoConsult(s, Number(b.dataset.id)), '相談の反映を取り消しました'),
  'consult-new': () => { ui.consultDone = null; ui.consultDraft = null; render(); },
  'alt-to-consult': (b) => {
    const x = ui.altResult.rows[Number(b.dataset.i)];
    ui.consultDraft = { name: x.name, price: x.price };
    ui.consult = null; ui.consultDone = null; ui.checkTab = 'consult';
    render();
  },
  'salon-apply': (b) => {
    const x = ui.salonResult.rows[Number(b.dataset.i)];
    const id = Number(b.dataset.id);
    commit((s) => {
      const p = s.plans.find((q) => q.id === id);
      if (!p || p.status !== 'planned') throw new Error('予定が見つかりません');
      const alt = x.regularPrice + (x.extraFee || 0);
      if (alt >= p.amount) throw new Error('候補の料金が予定金額以上のため、代替価格に設定しません');
      p.altAmount = alt;
    }, '代替価格を設定しました。見直し提案に反映されます');
  },
  'advisor-ask': (b) => {
    ui.advisorIntent = b.dataset.intent;
    ui.advisorAnswer = ui.advisorIntent === 'cut' ? null : ruleAnswer(ui.advisorIntent, {}, state, today());
    render(false);
  },
  costab: (b) => { ui.cosTab = b.dataset.tab; ui.cosFilter = ''; render(false); },
  cosfilter: (b) => { ui.cosFilter = b.dataset.cat; render(false); },
  'cos-add': () => {
    const g = can(state, 'cosmetics', monthOf(today()));
    if (!g.allowed) return toast(g.reason);
    openSheet('cosmetic');
  },
  'cos-edit': (b) => openSheet('cosmetic', Number(b.dataset.id)),
  'cos-archive': (b) => commit((s) => archiveCosmetic(s, Number(b.dataset.id), today()), '使い切りに移しました（戻せます）'),
  'cos-restore': (b) => {
    const g = can(state, 'cosmetics', monthOf(today()));
    if (!g.allowed) return toast(g.reason);
    commit((s) => restoreCosmetic(s, Number(b.dataset.id)), '使用中に戻しました');
  },
  'cos-delete': (b) => { commit((s) => deleteCosmetic(s, Number(b.dataset.id)), '削除しました'); closeSheet(); },
  'photo-soon': () => openSheet('photo'),
  'event-new': () => {
    const g = can(state, 'events', monthOf(today()));
    if (!g.allowed) { toast(g.reason); return go('premium'); }
    openSheet('event-new');
  },
  'event-open': (b) => openSheet('event', Number(b.dataset.id)),
  'event-delete': (b) => { commit((s) => deleteEvent(s, Number(b.dataset.id)), 'イベントを削除しました（登録した予定は残ります）'); closeSheet(); },
  'trial-toggle': () => commit((s) => setTrialPlan(s, currentPlan(s) === 'plus' ? 'free' : 'plus'), currentPlan(state) === 'plus' ? 'Free に戻しました' : 'Plus を試用中です（請求なし）'),
  'mode-switch': () => switchMode(state.mode === 'demo' ? 'personal' : 'demo'),
  'data-export': () => { download(`belle-${state.mode}-${today()}.json`, store.exportJSON(state)); toast('書き出しました'); },
  'data-delete': () => openSheet('confirm-delete'),
  'data-delete-confirm': () => { store.clear('personal'); state = emptyState({ mode: 'personal' }); store.saveMode('personal'); ui.onboard = { step: 0 }; closeSheet(); render(); toast('マイデータを削除しました'); },
  'demo-reset': () => { state = demoState(today()); persist(); ui.ym = monthOf(today()); closeSheet(); go('home'); toast('サンプルデータを初期化しました'); },
  'onboard-start': () => { store.saveMode('personal'); if (state.mode !== 'personal') state = store.load('personal', today()); ui.onboard = { step: 1, protect: [] }; render(); },
  'onboard-demo': () => { ui.onboard = null; switchMode('demo'); toast('サンプルデータで体験中です'); },
  'onboard-preset': (b) => { const el = $('input[name=budget]'); if (el) el.value = b.dataset.v; },
  'onboard-skip': () => { finishOnboardStep3({}); },
  'onboard-finish': () => { commit((s) => { s.profile.onboarded = true; }); ui.onboard = null; ui.tab = 'home'; render(); },
};

function finishOnboardStep3(values) {
  const w = ui.onboard;
  commit((s) => {
    rec.setBudget(s, monthOf(today()), w.budget, { asDefault: true });
    rec.setProtect(s, w.protect || []);
    const t = today();
    for (let i = 0; i < 4; i++) {
      const amount = values[`q${i}`];
      if (amount && Number(String(amount).replace(/[^\d]/g, '')) > 0) {
        const cat = values[`c${i}`];
        rec.addPlan(s, { title: { 'ヘア': '美容室', 'ネイル': 'ネイル', 'アイ': 'まつ毛・眉', 'メイク': 'コスメ購入' }[cat], category: cat, amount, date: t, cosmeticCategory: '' });
      }
    }
  });
  ui.onboard = { ...w, step: 4 };
  render();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  if (a === 'backdrop' && e.target !== b) return;
  try {
    if (a.startsWith('go-')) return go(a.slice(3));
    actions[a]?.(b, e);
  } catch (err) {
    reportBug(err);
    toast(err.message || 'エラーが発生しました');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.sheet) closeSheet();
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.task) {
    try { commit((s) => toggleTask(s, Number(t.dataset.event), Number(t.dataset.task), t.checked)); } catch (err) { toast(err.message); }
  }
  if (t.dataset.aChange === 'data-import' && t.files?.[0]) {
    t.files[0].text().then((text) => {
      const s = store.importJSON(text);
      state = s;
      persist();
      closeSheet();
      render();
      toast('データを読み込みました');
    }).catch((err) => toast(err.message || '読み込めませんでした'));
  }
});

// ───────── フォーム送信 ─────────
const fd = (form) => Object.fromEntries(new FormData(form));
const forms = {
  expense: (f, d) => { const id = Number(f.dataset.id); commit((s) => (id ? rec.updateExpense(s, id, d) : rec.addExpense(s, d)), '保存しました'); ui.ym = monthOf(d.date) || ui.ym; closeSheet(); render(false); },
  plan: (f, d) => { const id = Number(f.dataset.id); commit((s) => (id ? rec.updatePlan(s, id, d) : rec.addPlan(s, d)), '保存しました'); closeSheet(); },
  'plan-done': (f, d) => { const r = commit((s) => rec.completePlan(s, Number(f.dataset.id), d, { createNext: !!d.createNext }), '支出に移しました'); closeSheet(); if (r.next) toast(`次回の予定（${r.next.date}）も登録しました`); },
  budget: (f, d) => { commit((s) => rec.setBudget(s, ui.ym, d.amount, { asDefault: !!d.asDefault }), '予算を変更しました'); closeSheet(); },
  protect: (f) => { commit((s) => rec.setProtect(s, new FormData(f).getAll('protect')), '保存しました'); closeSheet(); },
  cosmetic: (f, d) => {
    const id = Number(f.dataset.id);
    if (!id) { const g = can(state, 'cosmetics', monthOf(today())); if (!g.allowed) throw new Error(g.reason); }
    commit((s) => (id ? updateCosmetic(s, id, d) : addCosmetic(s, d)), '保存しました');
    closeSheet();
  },
  consult: (f, d) => {
    const ym = monthOf(today());
    const g = can(state, 'consult', ym);
    if (!g.allowed) throw new Error(g.reason);
    ui.consultDraft = d;
    const analysis = analyzeConsult(state, d);
    commit((s) => consume(s, 'consult', ym));
    ui.consult = { analysis, token: newToken() };
    ui.consultDone = null;
    render(false);
    $('#result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  alt: (f, d) => {
    const cands = [0, 1, 2].map((i) => ({ name: d[`c${i}_name`], price: d[`c${i}_price`], volume: d[`c${i}_volume`], unit: d[`c${i}_unit`] }));
    ui.altDraft = { b_name: d.b_name, b_price: d.b_price, b_volume: d.b_volume, b_unit: d.b_unit, cands };
    if (!cands[0].name) throw new Error('候補を1件以上入力してください');
    ui.altResult = compareAlternatives({ name: d.b_name, price: d.b_price, volume: d.b_volume, unit: d.b_unit }, cands);
    render(false);
    $('#result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  salon: (f, d) => {
    const cands = [0, 1].map((i) => ({ name: d[`s${i}_name`], firstPrice: d[`s${i}_first`], regularPrice: d[`s${i}_regular`], extraFee: d[`s${i}_extra`], note: d[`s${i}_note`] }));
    ui.salonDraft = { ...d, cands };
    if (!cands[0].name) throw new Error('候補を1件以上入力してください');
    const r = compareSalons({ name: d.cur_name, regularPrice: d.cur_price, extraFee: d.cur_extra }, cands, d.visits);
    ui.salonResult = { ...r, category: d.category };
    render(false);
    $('#result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  'advisor-cut': (f, d) => { ui.advisorAmount = d.amount; ui.advisorAnswer = ruleAnswer('cut', { amount: Number(String(d.amount).replace(/[^\d]/g, '')) }, state, today()); render(false); },
  event: (f, d) => {
    const ev = commit((s) => createEvent(s, { ...d, categories: new FormData(f).getAll('categories') }, today()), '逆算プランを作成しました');
    ui.ym = monthOf(ev.date);
    openSheet('event', ev.id);
  },
  'task-plan': (f, d) => commit((s) => linkTaskToPlan(s, Number(f.dataset.event), Number(f.dataset.task), d), '予定に登録しました'),
  diag1: (f, d) => { const v = Number(String(d.budget).replace(/[^\d]/g, '')); if (!v) throw new ValidationError({ budget: '予算を入力してください' }); ui.diag = { ...ui.diag, step: 2, budget: v }; renderSheet(); },
  diag2: (f) => { ui.diag = { ...ui.diag, step: 3, protect: new FormData(f).getAll('protect') }; renderSheet(); },
  onboard1: (f, d) => { const v = Number(String(d.budget).replace(/[,，¥円\s]/g, '')); if (!Number.isInteger(v) || v <= 0) throw new ValidationError({ budget: '1円以上の金額を入力してください' }); ui.onboard = { ...ui.onboard, step: 2, budget: v }; render(); },
  onboard2: (f) => { ui.onboard = { ...ui.onboard, step: 3, protect: new FormData(f).getAll('protect') }; render(); },
  onboard3: (f, d) => finishOnboardStep3(d),
};

document.addEventListener('submit', (e) => {
  const f = e.target;
  const type = f.dataset.f;
  if (!type || !forms[type]) return;
  e.preventDefault();
  try {
    forms[type](f, fd(f));
  } catch (err) {
    reportBug(err);
    if (f.isConnected) showErrors(f, err); else toast(err.message);
  }
});

boot();
