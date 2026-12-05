import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoState } from '../public/js/data/demo-seed.js';
import { emptyState, migrate } from '../public/js/data/schema.js';
import { monthSummary, remaining } from '../public/js/domain/ledger.js';
import { candidates, applyCandidate, undoDecision, planToCut } from '../public/js/domain/review.js';
import { addPlan, addExpense, completePlan, deletePlan, setBudget } from '../public/js/domain/records.js';
import { analyzeConsult, commitConsult, undoConsult } from '../public/js/domain/consult.js';
import { addCosmetic, archiveCosmetic, restoreCosmetic, shelfSummary } from '../public/js/domain/cosmetics.js';
import { createEvent, linkTaskToPlan, eventProgress } from '../public/js/domain/events.js';
import { annualForecast } from '../public/js/domain/forecast.js';
import { compareAlternatives, compareSalons } from '../public/js/domain/compare.js';
import { check, consume, setTrialPlan } from '../public/js/domain/entitlements.js';
import { addMonthsToDate, addMonthsToMonth, isValidDate, todayISO } from '../public/js/core/dates.js';
import { parseYen, formatYen } from '../public/js/core/money.js';
import { validateAdvice, ruleAnswer } from '../public/js/services/advisor.js';

const TODAY = '2026-12-06';
const YM = '2026-12';
const find = (s, title) => s.plans.find((p) => p.title === title);

test('受入テスト：初期値 → 見送り・代替 → 繰延', () => {
  const s = demoState(TODAY);
  let m = monthSummary(s, YM);
  assert.equal(m.budget, 25000);
  assert.equal(m.spent, 6000);
  assert.equal(m.planned, 22650);
  assert.equal(m.forecast, 28650);
  assert.equal(m.remaining, -3650);

  // 美容室（ヘア）は優先設定のため候補に入らない
  const cs = candidates(s, YM);
  assert.ok(!cs.some((c) => c.plan.category === 'ヘア'));
  assert.deepEqual(cs.map((c) => [c.plan.title, c.kind, c.value]), [
    ['新作リップ', 'avoid', 3850], ['ジェルネイル', 'reduce', 1000], ['まつ毛パーマ', 'defer', 4500],
  ]);

  applyCandidate(s, find(s, '新作リップ').id, { now: 't' });
  applyCandidate(s, find(s, 'ジェルネイル').id, { now: 't' });
  m = monthSummary(s, YM);
  assert.equal(m.forecast, 23800);
  assert.equal(m.remaining, 1200);
  // 引き継ぎ書：見直し決定額 4,850（= 見送り 3,850 + 価格差 1,000）
  assert.equal(m.savings, 4850);

  applyCandidate(s, find(s, 'まつ毛パーマ').id, { now: 't' });
  m = monthSummary(s, YM);
  assert.equal(m.forecast, 19300);
  assert.equal(m.remaining, 5700);
  assert.equal(m.savings, 4850);
  assert.equal(m.deferred, 4500);
  assert.equal(m.savings - 680, 4170);
  assert.equal(find(s, 'まつ毛パーマ').date, '2027-01-26');
});

test('同じ提案は2回適用できない／取り消しで元に戻る', () => {
  const s = demoState(TODAY);
  const lipId = find(s, '新作リップ').id;
  const d = applyCandidate(s, lipId);
  assert.throws(() => applyCandidate(s, lipId));
  undoDecision(s, d.id);
  assert.equal(monthSummary(s, YM).forecast, 28650);
  assert.equal(monthSummary(s, YM).savings, 0);
  assert.throws(() => undoDecision(s, d.id));
  // 取り消し後は再度提案に出る
  assert.ok(candidates(s, YM).some((c) => c.plan.id === lipId));
});

test('優先カテゴリを外すと美容室も候補に入る', () => {
  const s = demoState(TODAY);
  s.settings.protect = [];
  assert.ok(candidates(s, YM).some((c) => c.plan.title === '美容室・カラー'));
});

test('繰延：月末・年末・2月・うるう年', () => {
  assert.equal(addMonthsToDate('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonthsToDate('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonthsToDate('2026-12-31', 1), '2027-01-31');
  assert.equal(addMonthsToDate('2026-03-31', 1), '2026-04-30');
  assert.equal(addMonthsToMonth('2026-12', 1), '2027-01');
  assert.equal(addMonthsToMonth('2027-01', -1), '2026-12');
  assert.ok(!isValidDate('2026-02-30'));
  assert.ok(isValidDate('2028-02-29'));
  assert.equal(todayISO('Asia/Tokyo', new Date('2026-12-31T15:30:00Z')), '2027-01-01');
});

test('予定の完了は1回だけ支出になり、繰り返し予定を作る', () => {
  const s = demoState(TODAY);
  const hair = find(s, '美容室・カラー');
  const { next } = completePlan(s, hair.id, { amount: 9000, date: '2026-12-12' });
  assert.equal(monthSummary(s, YM).spent, 15000);
  assert.equal(monthSummary(s, YM).planned, 22650 - 8800);
  assert.equal(next.date, '2027-02-12');
  assert.throws(() => completePlan(s, hair.id, { amount: 9000, date: '2026-12-12' }));
});

test('過去月への登録は正しい月に入る／0円・空データ', () => {
  const s = emptyState();
  assert.deepEqual(monthSummary(s, YM), { ym: YM, budget: 0, spent: 0, planned: 0, forecast: 0, remaining: 0, savings: 0, deferred: 0, usageRate: null });
  addExpense(s, { title: 'サンプル', category: 'その他', amount: '0', date: '2026-11-30' });
  addExpense(s, { title: 'ネイル', category: 'ネイル', amount: '5,000', date: '2026-11-15' });
  assert.equal(monthSummary(s, '2026-11').spent, 5000);
  assert.equal(monthSummary(s, YM).spent, 0);
  assert.throws(() => addExpense(s, { title: '', category: 'ネイル', amount: '1', date: '2026-11-15' }));
  assert.throws(() => addExpense(s, { title: 'x', category: 'ネイル', amount: '1.5', date: '2026-11-15' }));
  assert.throws(() => addExpense(s, { title: 'x', category: '不正', amount: '1', date: '2026-11-15' }));
});

test('月別予算：未設定月は既定予算', () => {
  const s = emptyState();
  setBudget(s, YM, 25000, { asDefault: true });
  setBudget(s, '2027-01', 30000);
  assert.equal(monthSummary(s, YM).budget, 25000);
  assert.equal(monthSummary(s, '2027-01').budget, 30000);
  assert.equal(monthSummary(s, '2027-02').budget, 25000);
});

test('見直し決定に使われている予定は削除できない', () => {
  const s = demoState(TODAY);
  const nail = find(s, 'ジェルネイル');
  applyCandidate(s, nail.id);
  assert.throws(() => deletePlan(s, nail.id));
});

test('購入相談：手持ち比較・予定の置き換え・見送り・取り消し', () => {
  const s = demoState(TODAY);
  const a = analyzeConsult(s, { name: '新作リップ', category: 'リップ', price: '3850', date: TODAY, reason: '気になっている・新作', shade: 'ローズ', texture: 'ツヤ' });
  assert.equal(a.matches.length, 2);
  assert.equal(a.matches[0].cosmetic.name, 'ローズベージュ リップ'); // 共通語「ローズ」と質感が同じ
  assert.ok(a.matches[0].same.some((x) => x.includes('ローズ')));
  assert.equal(a.replacedPlan.title, '新作リップ');
  assert.equal(a.budget.after, -3650); // 既存予定を置き換えるので変化なし
  const rec = commitConsult(s, a, 'avoid', { token: 'tok1', today: TODAY });
  assert.equal(monthSummary(s, YM).forecast, 28650 - 3850);
  assert.equal(monthSummary(s, YM).savings, 3850);
  assert.throws(() => commitConsult(s, a, 'avoid', { token: 'tok1', today: TODAY }), /反映済み/);
  undoConsult(s, rec.id);
  assert.equal(monthSummary(s, YM).forecast, 28650);
  assert.equal(monthSummary(s, YM).savings, 0);
});

test('購入相談：購入は支出に1回だけ／コスメ未登録でも相談できる', () => {
  const s = emptyState();
  setBudget(s, YM, 10000, { asDefault: true });
  const a = analyzeConsult(s, { name: 'クッションファンデ', category: 'ベースメイク', price: '3000', date: TODAY, reason: 'その他' });
  assert.equal(a.matches.length, 0);
  assert.equal(a.budget.after, 7000);
  commitConsult(s, a, 'buy', { token: 'x', today: TODAY, addToShelf: true });
  assert.equal(monthSummary(s, YM).spent, 3000);
  assert.equal(s.cosmetics.length, 1);
  assert.equal(s.expenses[0].category, 'メイク');
});

test('購入相談：保留は予定に追加、取り消しで消える', () => {
  const s = emptyState();
  const a = analyzeConsult(s, { name: 'アイシャドウ', category: 'アイメイク', price: '4000', date: '2026-12-20', reason: 'その他' });
  const r = commitConsult(s, a, 'hold', { token: 'h', today: TODAY });
  assert.equal(monthSummary(s, YM).planned, 4000);
  undoConsult(s, r.id);
  assert.equal(monthSummary(s, YM).planned, 0);
});

test('コスメの使い切りは削除ではなくアーカイブ', () => {
  const s = demoState(TODAY);
  archiveCosmetic(s, 7, TODAY);
  assert.equal(shelfSummary(s, TODAY).count, 2);
  assert.equal(shelfSummary(s, TODAY).archived, 1);
  // 使い切り後はリップが1点 → 新作リップはまだ見送り候補
  assert.equal(candidates(s, YM)[0].owned.length, 1);
  restoreCosmetic(s, 7);
  assert.equal(shelfSummary(s, TODAY).count, 3);
  assert.throws(() => addCosmetic(s, { name: '', category: 'リップ' }));
});

test('イベント逆算：タスク生成・予定連携・二重登録防止', () => {
  const s = demoState(TODAY);
  assert.throws(() => createEvent(s, { title: '過去', date: '2026-12-01', categories: [] }, TODAY));
  const ev = createEvent(s, { title: '友人の結婚式', date: '2027-01-16', budget: '20000', categories: ['ヘア', 'ネイル'] }, TODAY);
  assert.equal(ev.tasks[0].due, '2026-12-17'); // 30日前
  const nailTask = ev.tasks.find((t) => t.costCategory === 'ネイル');
  assert.equal(nailTask.due, '2027-01-12');
  linkTaskToPlan(s, ev.id, nailTask.id, { amount: '4500' });
  assert.throws(() => linkTaskToPlan(s, ev.id, nailTask.id, { amount: '4500' }));
  const pr = eventProgress(s, ev, TODAY);
  assert.equal(pr.linkedCost, 4500);
  assert.equal(pr.budgetLeft, 15500);
  // 近いイベントでは過去の目安日が「作成時点で経過」と記録される
  const ev2 = createEvent(s, { title: '撮影', date: '2026-12-10', categories: ['ヘア'] }, TODAY);
  assert.ok(ev2.tasks.some((t) => t.overdueAtCreation));
});

test('12か月推計：繰り返し予定を積み上げ、重複しない', () => {
  const s = demoState(TODAY);
  const f = annualForecast(s, YM, 12);
  assert.equal(f.rows[0].total, 28650);
  // 1月：ネイル(毎月) 5,500 のみ。2月：ヘア 8,800 + ネイル 5,500 + まつ毛 4,500
  assert.equal(f.rows[1].projected, 5500);
  assert.equal(f.rows[2].projected, 8800 + 5500 + 4500);
  assert.equal(f.budget, 25000 * 12);
});

test('代替コスメ比較・サロン比較', () => {
  const r = compareAlternatives({ name: 'A美容液', price: '12000', volume: '30', unit: 'ml' }, [{ name: 'B美容液', price: '3800', volume: '30', unit: 'ml' }, { name: 'C', price: '2000', volume: '', unit: 'ml' }]);
  assert.equal(r.rows[0].priceDiff, 8200);
  assert.equal(r.rows[0].unitDiff, 273.3);
  assert.equal(r.rows[1].unitDiff, null);
  const s = compareSalons({ name: '今のお店', regularPrice: '12000' }, [{ name: '候補', regularPrice: '8500' }], 8);
  assert.equal(s.rows[0].annualDiff, 28000);
  const s2 = compareSalons({ name: '今', regularPrice: '12000' }, [{ name: '新規割', firstPrice: '5000', regularPrice: '9000', extraFee: '500' }], 8);
  assert.equal(s2.rows[0].annual, 5000 + 9000 * 7 + 500 * 8);
  assert.throws(() => compareSalons({ name: '今', regularPrice: '1' }, [], 0));
});

test('権限：Free の上限・Plus・デモ', () => {
  const s = emptyState();
  for (let i = 0; i < 3; i++) { assert.ok(check(s, 'consult', YM).allowed); consume(s, 'consult', YM); }
  assert.equal(check(s, 'consult', YM).allowed, false);
  assert.ok(check(s, 'consult', '2027-01').allowed); // 翌月はリセット
  assert.equal(check(s, 'alternatives', YM).allowed, false);
  setTrialPlan(s, 'plus');
  assert.ok(check(s, 'consult', YM).allowed);
  assert.ok(check(s, 'alternatives', YM).allowed);
  for (let i = 0; i < 5; i++) addCosmetic(s, { name: `c${i}`, category: 'リップ' });
  setTrialPlan(s, 'free');
  assert.equal(check(s, 'cosmetics', YM).allowed, false);
  assert.ok(check(demoState(TODAY), 'salon', YM).allowed);
});

test('AI応答の検証：架空の予定IDや金額の不一致は破棄', () => {
  const s = demoState(TODAY);
  const lip = find(s, '新作リップ');
  const r = validateAdvice({ summary: '提案です', suggestions: [{ planId: lip.id, kind: 'avoid', value: 3850 }, { planId: 999, kind: 'avoid', value: 1 }, { planId: find(s, 'ジェルネイル').id, kind: 'reduce', value: 3000 }] }, s, TODAY);
  assert.equal(r.ok, false);
  assert.equal(r.suggestions.length, 1);
  assert.equal(r.errors.length, 2);
});

test('ルールベース相談：抑えたい金額', () => {
  const s = demoState(TODAY);
  const ans = ruleAnswer('cut', { amount: 5000 }, s, TODAY);
  assert.ok(ans.lines.some((l) => l.includes('新作リップ')));
  assert.equal(planToCut(s, YM, 5000).savings, 4850);
  assert.equal(planToCut(s, YM, 5000).total, 9350);
});

test('金額の入力と表示', () => {
  assert.equal(parseYen('１２，０００円'), 12000);
  assert.equal(parseYen('-1'), null);
  assert.equal(parseYen('abc'), null);
  assert.equal(formatYen(-3650), '−¥3,650');
  assert.equal(remaining(demoState(TODAY), YM), -3650);
});

test('保存データの移行：壊れたデータは読み込まない', () => {
  assert.equal(migrate(null), null);
  assert.equal(migrate({ schemaVersion: 99 }), null);
  const s = migrate({ schemaVersion: 1, mode: 'personal', plans: 'x' });
  assert.deepEqual(s.plans, []);
  addPlan(s, { title: 'a', category: 'ネイル', amount: '1', date: '2026-12-01' });
  assert.equal(s.plans.length, 1);
});
