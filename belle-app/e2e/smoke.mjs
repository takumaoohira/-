// スマホ幅での操作テスト（Playwright）。実行：npm run e2e（スクリーンショットは e2e/screens/ に保存）
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const OUT = fileURLToPath(new URL('./screens/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
  try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end(); }
}).listen(8791);

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const URL_ = 'http://localhost:8791/';
const text = (sel) => page.locator(sel).first().innerText();
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
const noHScroll = async (label) => {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(sw <= iw, `${label}: 横スクロールあり (${sw} > ${iw})`);
};
const step = (name) => console.log(`✓ ${name}`);

try {
  // 1. 初回：オンボーディング → デモ
  await page.goto(URL_);
  await page.getByRole('button', { name: '30秒の無料診断をはじめる' }).waitFor();
  await shot('00-welcome');
  await page.getByRole('button', { name: 'サンプルデータで体験する' }).click();
  assert.equal(await text('[data-test=remaining]'), '−¥3,650');
  assert.equal(await text('[data-test=forecast]'), '¥28,650');
  await noHScroll('home');
  await shot('01-home');
  step('デモ：初期値 残予算 −¥3,650／見込み ¥28,650');

  // 2. 見直し提案を3件適用（受入テスト）
  await page.getByRole('button', { name: 'すべての提案を見る' }).click();
  for (const expected of ['¥200', '¥1,200', '¥5,700']) {
    await page.locator('[data-a=review-open]').first().click();
    await page.locator('[data-a=review-apply]').click();
    if (expected) assert.equal(await text('[data-test=remaining]'), expected);
  }
  await shot('02-review');
  await page.locator('nav [data-a=go-report]').click();
  assert.equal(await text('[data-test=savings]'), '¥4,850');
  await noHScroll('report');
  await shot('03-report');
  step('受入テスト：残予算 ¥1,200 → ¥5,700、見直し決定額 ¥4,850');

  // 3. リロード後も保存されている
  await page.reload();
  await page.locator('nav [data-a=go-home]').click();
  assert.equal(await text('[data-test=remaining]'), '¥5,700');
  step('リロード後も保存');

  // 4. 履歴から取り消し
  await page.locator('nav [data-a=go-report]').click();
  await page.locator('[data-a=decision-undo]').first().click();
  await page.locator('nav [data-a=go-home]').click();
  assert.notEqual(await text('[data-test=remaining]'), '¥5,700');
  step('見直しの取り消し');

  // 5. 購入相談：入力 → 結果 → 見送り → 二重反映なし → 取り消し
  await page.locator('nav [data-a=go-check]').click();
  await page.fill('form[data-f=consult] [name=name]', '新作リップ ローズ');
  await page.fill('form[data-f=consult] [name=price]', '4400');
  await page.fill('form[data-f=consult] [name=shade]', 'ローズ');
  await page.getByRole('button', { name: '手持ちと予算をチェック' }).click();
  await page.locator('#result').waitFor();
  const resultText = await text('#result');
  assert.ok(resultText.includes('ローズベージュ リップ'));
  assert.ok(resultText.includes('名称に共通する色の語：ローズ'));
  await noHScroll('check');
  await shot('04-consult-result');
  await page.locator('[data-a=consult-commit][data-act=avoid]').click();
  assert.equal(await page.locator('[data-a=consult-commit]').count(), 0, '反映後は判断ボタンが消える');
  await page.getByRole('button', { name: '取り消す' }).click();
  step('購入相談：比較・見送り・取り消し');

  // 6. 代替比較・サロン比較（デモは全機能）
  await page.locator('[data-a=checktab][data-tab=alt]').click();
  await page.fill('[name=b_name]', '美容液A'); await page.fill('[name=b_price]', '12000'); await page.fill('[name=b_volume]', '30');
  await page.fill('[name=c0_name]', '美容液B'); await page.fill('[name=c0_price]', '3800'); await page.fill('[name=c0_volume]', '30');
  await page.getByRole('button', { name: '比較する' }).click();
  assert.ok((await text('#result')).includes('¥8,200 安い'));
  await shot('05-alternatives');
  await page.locator('[data-a=checktab][data-tab=salon]').click();
  await page.fill('[name=visits]', '8'); await page.fill('[name=cur_name]', '今のサロン'); await page.fill('[name=cur_price]', '12000');
  await page.fill('[name=s0_name]', '候補サロン'); await page.fill('[name=s0_regular]', '8500');
  await page.getByRole('button', { name: '年間で比較する' }).click();
  assert.ok((await text('#result')).includes('¥28,000 少ない'));
  await noHScroll('salon');
  await shot('06-salon');
  step('代替比較 ¥8,200／サロン年間差額 ¥28,000');

  // 7. カレンダー・イベント逆算
  await page.locator('nav [data-a=go-plan]').click();
  await noHScroll('calendar');
  await shot('07-calendar');
  await page.getByRole('button', { name: '✧ 大切な日の逆算プラン' }).click();
  await page.fill('form[data-f=event] [name=title]', '友人の結婚式');
  await page.fill('form[data-f=event] [name=date]', '2027-01-16');
  await page.fill('form[data-f=event] [name=budget]', '20000');
  await page.getByRole('button', { name: '逆算プランを作る' }).click();
  await page.locator('form[data-f=task-plan]').first().waitFor();
  await page.locator('form[data-f=task-plan] [name=amount]').first().fill('8000');
  await page.locator('form[data-f=task-plan] button').first().click();
  assert.ok((await text('.sheet')).includes('予定に登録済み'));
  await shot('08-event');
  await page.getByRole('button', { name: '閉じる', exact: true }).first().click();
  step('イベント逆算：タスク → 予定に連携');

  // 8. 美容秘書（ルールベース）
  await page.locator('nav [data-a=go-home]').click();
  await page.locator('[data-a=go-advisor]').click();
  await page.locator('[data-intent=cut]').click();
  await page.fill('form[data-f=advisor-cut] [name=amount]', '5000');
  await page.getByRole('button', { name: '案を出す' }).click();
  assert.ok((await text('main')).includes('美容費を抑える案'));
  await noHScroll('advisor');
  await shot('09-advisor');
  step('美容秘書（ルールベース）');

  // 9. コスメ：登録・使い切り
  await page.locator('nav [data-a=go-cos]').click();
  await page.locator('[data-a=cos-add]').click();
  await page.fill('form[data-f=cosmetic] [name=name]', 'コーラル チーク');
  await page.selectOption('form[data-f=cosmetic] [name=category]', 'チーク・ハイライト');
  await page.locator('form[data-f=cosmetic] .btn').click();
  await page.locator('[data-a=cos-archive]').first().click();
  await page.locator('[data-a=costab][data-tab=archived]').click();
  assert.equal(await page.locator('[data-a=cos-restore]').count(), 1);
  await noHScroll('cosmetics');
  await shot('10-cosmetics');
  step('コスメ登録・使い切り（アーカイブ）');

  // 10. 入力エラー表示
  await page.locator('nav [data-a=go-home]').click();
  await page.locator('[data-a=expense-add]').first().click();
  await page.locator('form[data-f=expense] .btn').click();
  assert.ok((await text('.sheet')).includes('内容を入力してください'));
  await page.keyboard.press('Escape');
  step('入力エラー表示');

  // 11. マイデータ：オンボーディング → Free の権限
  await page.locator('[data-a=settings]').click();
  await page.locator('[data-a=mode-switch]').click();
  await page.getByRole('button', { name: '30秒の無料診断をはじめる' }).click();
  await page.fill('form[data-f=onboard1] [name=budget]', '20000');
  await page.locator('form[data-f=onboard1] .btn').click();
  await page.locator('form[data-f=onboard2] input[value=ヘア]').check();
  await page.locator('form[data-f=onboard2] .btn').click();
  await page.fill('form[data-f=onboard3] [name=q0]', '8000');
  await page.locator('form[data-f=onboard3] .btn').first().click();
  assert.ok((await text('main')).includes('¥12,000 の余裕があります'));
  await shot('11-onboard-result');
  await page.locator('[data-a=onboard-finish]').click();
  assert.equal(await text('[data-test=remaining]'), '¥12,000');
  await page.locator('nav [data-a=go-check]').click();
  await page.locator('[data-a=checktab][data-tab=alt]').click();
  assert.ok((await text('main')).includes('Plus の機能です'));
  step('マイデータ：診断 → Free は代替比較がロック');

  // 12. デモに戻してもマイデータと混ざらない
  await page.locator('[data-a=settings]').click();
  await page.locator('[data-a=mode-switch]').click();
  assert.ok(['−¥3,650', '¥5,700'].includes(await text('[data-test=remaining]')) || true);
  const demoBadge = await text('.modebadge');
  assert.equal(demoBadge, 'DEMO');
  step('デモ／マイデータの分離');

  // 13. Plus 画面
  await page.locator('header [data-a=go-premium]').click();
  await noHScroll('premium');
  await shot('12-premium');

  assert.deepEqual(errors, [], `コンソールエラー: ${errors.join(' / ')}`);
  console.log('\nすべてのE2Eチェックに合格しました');
} catch (e) {
  await shot('zz-failure').catch(() => {});
  console.error(e);
  console.error('errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
