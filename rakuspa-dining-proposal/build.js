// RAKU SPA 1010 神田 飲食エリア 売上改善提案書（pptx）生成スクリプト
// 実行: node build.js  → 飲食エリア売上改善提案書.pptx
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const IMG = (f) => path.join(__dirname, "img", f);
const OUT = path.join(__dirname, "飲食エリア売上改善提案書.pptx");

// ---------- テーマ ----------
const THEME = {
  name: "RAKU SPA Dining",
  headFontFace: "Meiryo",
  bodyFontFace: "Meiryo",
  colors: {
    dk1: "2A1E17", lt1: "FFFFFF", dk2: "4A3A2E", lt2: "F3EFEB",
    accent1: "C8762B", accent2: "4E6B3F", accent3: "B23A3A",
    accent4: "8C7B6B", accent5: "E3B35C", accent6: "5B6770",
    hlink: "C8762B", folHlink: "8C7B6B",
  },
};

// ---------- 試算の前提（仮置き） ----------
const A = { guests: 500, rate: 0.30, spend: 1200, days: 30 };
const BASE = A.guests * A.rate * A.spend * A.days; // 月の飲食売上（仮）
const man = (v) => Math.round(v / 10000);

// 施策ごとの月間増分（円）
const M = [
  { no: 1, short: "入口の導線", lo: A.guests * 0.01 * A.spend * A.days, hi: A.guests * 0.02 * A.spend * A.days },
  { no: 2, short: "横断幕", lo: A.guests * 0.005 * A.spend * A.days, hi: A.guests * 0.01 * A.spend * A.days },
  { no: 3, short: "カウンターPOP", lo: BASE * 0.02, hi: BASE * 0.03 },
  { no: 4, short: "卓上POP・注意書き", lo: BASE * 0.01, hi: BASE * 0.02 },
  { no: 5, short: "営業終了後の販売", lo: 100 * 0.10 * 600 * A.days, hi: 100 * 0.15 * 600 * A.days },
  { no: 6, short: "ワイン棚・木", lo: 5 * 700 * A.days, hi: 10 * 700 * A.days },
  { no: 7, short: "返却口の目隠し", lo: 0, hi: 0 },
  { no: 8, short: "スクリーン区画", lo: 4 * 20 * 1500, hi: 4 * 30 * 1500 },
  { no: 9, short: "窓際・ソファ席", lo: BASE * 0.01, hi: BASE * 0.02 },
];
const SUM_LO = M.reduce((s, m) => s + m.lo, 0);
const SUM_HI = M.reduce((s, m) => s + m.hi, 0);
const OVERLAP = 0.7; // 施策の重なりを差し引く係数
const NET_LO = man(SUM_LO * OVERLAP), NET_HI = man(SUM_HI * OVERLAP);
const PCT_LO = Math.round((SUM_LO * OVERLAP / BASE) * 100), PCT_HI = Math.round((SUM_HI * OVERLAP / BASE) * 100);
const range = (m) => (m.hi ? `+${man(m.lo)}〜${man(m.hi)}万円/月` : "試算外（間接効果）");

// ---------- プレゼン ----------
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "飲食エリア 売上改善提案書";
pres.author = "RAKU SPA 1010 神田";
const C = pres.SchemeColor;

const FOOT = "RAKU SPA 1010 神田｜飲食エリア 売上改善提案";

pres.defineSlideMaster({
  title: "TITLE_DARK",
  background: { color: C.text1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.3, w: 11.7, h: 1.6, fontSize: 44, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 4.15, w: 11.7, h: 1.4, fontSize: 18, color: C.accent5, valign: "top", margin: 0 }, text: "" } },
  ],
});

pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  margin: [0.5, 0.6, 0.7, 0.6],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 30, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: FOOT, options: { x: 0.6, y: 7.0, w: 8, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});

// ---------- 部品 ----------
function card(slide, x, y, w, h, head, items, opts = {}) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: C.background2 }, line: { color: C.background2 }, rectRadius: 0.08, objectName: `card-${head}` });
  slide.addText(head, { x: x + 0.25, y: y + 0.18, w: w - 0.5, h: 0.4, fontSize: 16, bold: true, color: opts.headColor || C.accent1, margin: 0, isTextBox: true });
  slide.addText(
    items.map((t, i) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: i < items.length - 1, paraSpaceAfter: 6 } })),
    { x: x + 0.25, y: y + 0.65, w: w - 0.5, h: h - 0.8, fontSize: 14, color: C.text1, valign: "top", margin: 0, isTextBox: true }
  );
}

function badge(slide, x, y, n, size = 0.7) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: size, h: size, fill: { color: C.accent1 }, line: { color: C.background1, width: 2 }, objectName: `badge-${n}` });
  slide.addText(String(n), { x, y, w: size, h: size, fontSize: size > 0.6 ? 24 : 16, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
}

function effectBand(slide, x, y, w, h, m, lines) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: C.text1 }, line: { color: C.text1 }, rectRadius: 0.08, objectName: "effect-band" });
  if (m.stack) {
    slide.addText("期待効果（試算）", { x: x + 0.25, y: y + 0.15, w: w - 0.5, h: 0.3, fontSize: 12, bold: true, color: C.accent5, margin: 0, isTextBox: true });
    slide.addText(m.big, { x: x + 0.25, y: y + 0.45, w: w - 0.5, h: 0.45, fontSize: 22, bold: true, color: C.background1, valign: "middle", margin: 0, isTextBox: true, fit: "none" });
    slide.addText(lines.map((t, i) => ({ text: t, options: { breakLine: i < lines.length - 1, paraSpaceAfter: 2 } })),
      { x: x + 0.25, y: y + 0.95, w: w - 0.5, h: h - 1.05, fontSize: 12, color: C.background1, valign: "top", margin: 0, isTextBox: true });
    return;
  }
  const lw = w * 0.45;
  slide.addText("期待効果（試算）", { x: x + 0.25, y: y + 0.18, w: lw, h: 0.3, fontSize: 12, bold: true, color: C.accent5, margin: 0, isTextBox: true });
  slide.addText(m.big, { x: x + 0.25, y: y + 0.5, w: lw, h: h - 0.7, fontSize: m.bigSize || 28, bold: true, color: C.background1, valign: "middle", margin: 0, isTextBox: true, fit: "none" });
  slide.addText(
    lines.map((t, i) => ({ text: t, options: { breakLine: i < lines.length - 1, paraSpaceAfter: 4 } })),
    { x: x + lw + 0.4, y: y + 0.18, w: w - lw - 0.65, h: h - 0.36, fontSize: 12, color: C.background1, valign: "middle", margin: 0, isTextBox: true }
  );
}

// ---------- 1. 表紙 ----------
pres.addSection({ title: "はじめに" });
let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "はじめに" });
s.addImage({ path: IMG("banner_spot.jpg"), x: 0, y: 0, w: 13.33, h: 7.5, sizing: { type: "cover", w: 13.33, h: 7.5 }, transparency: 78, objectName: "cover-photo" });
s.addText("飲食エリア 売上改善提案書", { placeholder: "title" });
s.addText("RAKU SPA 1010 神田｜1010 Dining & Pub\n場所別の改善策と効果の試算　2026年12月", { placeholder: "body" });

// ---------- 2. 結論 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "はじめに" });
s.addText("提案の結論", { placeholder: "title" });
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 1.45, w: 5.2, h: 5.2, fill: { color: C.text1 }, line: { color: C.text1 }, rectRadius: 0.1, objectName: "hero-stat" });
s.addText("9か所の改善で見込める飲食売上の増分", { x: 0.95, y: 1.8, w: 4.5, h: 0.7, fontSize: 16, color: C.accent5, bold: true, margin: 0, isTextBox: true });
s.addText(`+${NET_LO}〜${NET_HI}`, { x: 0.95, y: 2.6, w: 4.5, h: 1.1, fontSize: 60, bold: true, color: C.background1, margin: 0, isTextBox: true, fit: "none" });
s.addText("万円／月", { x: 0.95, y: 3.7, w: 4.5, h: 0.5, fontSize: 20, color: C.background1, margin: 0, isTextBox: true });
s.addText(`現状比 +${PCT_LO}〜${PCT_HI}%\n年間 約${Math.round(NET_LO * 12 / 10) * 10}〜${Math.round(NET_HI * 12 / 10) * 10}万円`, { x: 0.95, y: 4.4, w: 4.5, h: 0.8, fontSize: 16, color: C.background1, margin: 0, isTextBox: true });
s.addText("※ 仮置きの前提（P4）での試算。施策の重なり分として単純合計の7割で計算", { x: 0.95, y: 5.5, w: 4.5, h: 0.9, fontSize: 11, color: C.background2, margin: 0, isTextBox: true });

const prio = [
  ["まず「売れない時間」をなくす", "レストラン営業の終了後も、調理不要の商品をセルフで売る（⑤）"],
  ["お風呂上がりの1杯目を取る", "入口と奥エリアの入口上部で、推し商品を1つに絞って見せる（①②）"],
  ["「読まれる」売場に整える", "POPを推し3つに絞り、警告柄の注意書きとバックヤードの露出をなくす（③④⑦）"],
];
prio.forEach((p, i) => {
  const y = 1.45 + i * 1.8;
  badge(s, 6.3, y + 0.1, i + 1, 0.6);
  s.addText(p[0], { x: 7.15, y: y, w: 5.55, h: 0.55, fontSize: 20, bold: true, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
  s.addText(p[1], { x: 7.15, y: y + 0.6, w: 5.55, h: 0.9, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
});
s.addNotes("結論：9か所の改善で月62〜110万円の増分を見込む。優先度は、営業終了後の販売、湯上がり導線、POP整理の順。数値は仮置き前提のため、実績データで置き換えて再計算する。");

// ---------- 3. 一覧 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "はじめに" });
s.addText("9つの改善ポイント一覧", { placeholder: "title" });
const rows = [
  ["①", "入口・コラボパネル前", "パネル前が空き、飲食への誘導がない", "「湯上がりの1杯」什器とセット商品", "低"],
  ["②", "奥エリア入口の上部", "視線の終点が何もない暗い面", "防炎の横断幕で推し商品を1つ告知", "中"],
  ["③", "受渡口カウンター", "POPが乱立、厨房の貼り紙が見える", "推し3つに絞り、厨房側を目隠し", "低"],
  ["④", "テーブル上", "警告柄の注意書き、スタンドがバラバラ", "卓上POPを統一、注意書きは小さく柔らかく", "低"],
  ["⑤", "営業終了後のカウンター", "在館者がいるのに売上ゼロ", "調理不要品のセルフ販売（ナイトメニュー）", "中"],
  ["⑥", "ワイン棚・中央の木", "飾りに見え、値段も買い方も分からない", "グラス売りの価格と照明で商品化", "低"],
  ["⑦", "返却口まわり", "紙袋・折りたたみ台・ゴミ箱が見える", "目隠しと定位置化", "低"],
  ["⑧", "スクリーン区画", "用途が伝わらず、空席になっている", "観戦会・上映会と限定セット", "中"],
  ["⑨", "窓際カウンター・ソファ席", "席ごとの過ごし方の提案がない", "おひとり様向けおかわり／グループ向けシェア", "低"],
];
const hdr = ["No.", "場所", "主な課題", "改善施策", "効果（万円/月）", "費用感"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 } } }));
const body = rows.map((r, i) => {
  const m = M[i];
  const eff = m.hi ? `+${man(m.lo)}〜${man(m.hi)}` : "間接効果";
  return [r[0], r[1], r[2], r[3], eff, r[4]].map((t, j) => ({ text: t, options: { fill: { color: i % 2 ? C.background1 : C.background2 }, bold: j === 4, color: j === 4 ? C.accent1 : C.text1, align: j === 0 || j >= 4 ? "center" : "left" } }));
});
s.addTable([hdr, ...body], { x: 0.6, y: 1.4, w: 12.1, colW: [0.6, 2.3, 3.6, 3.6, 1.2, 0.8], fontSize: 12, rowH: 0.5, valign: "middle", border: { type: "solid", pt: 0.5, color: "E2DBD3" }, margin: [0.04, 0.08, 0.04, 0.08] });

// ---------- 4. 試算の前提 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "はじめに" });
s.addText("効果試算の前提（仮置き）", { placeholder: "title" });
const stats = [
  [`${A.guests}人`, "1日の在館者数"],
  [`${Math.round(A.rate * 100)}%`, "飲食の利用率"],
  [`${A.spend.toLocaleString()}円`, "飲食の客単価"],
  [`${A.days}日`, "1か月の営業日数"],
];
stats.forEach((st, i) => {
  const x = 0.6 + i * 3.1;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.45, w: 2.8, h: 2.0, fill: { color: C.background2 }, line: { color: C.background2 }, rectRadius: 0.08, objectName: `stat-${i}` });
  s.addText(st[0], { x, y: 1.6, w: 2.8, h: 1.0, fontSize: 40, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText(st[1], { x, y: 2.65, w: 2.8, h: 0.5, fontSize: 16, color: C.text1, align: "center", margin: 0, isTextBox: true });
});
s.addText([
  { text: "現状の月間飲食売上（仮）", options: { bold: true, breakLine: true } },
  { text: `${A.guests}人 × ${Math.round(A.rate * 100)}% × ${A.spend.toLocaleString()}円 × ${A.days}日 ＝ ${man(BASE)}万円／月`, options: { fontSize: 24, bold: true, color: C.accent1 } },
], { x: 0.6, y: 3.8, w: 12.1, h: 1.1, fontSize: 16, color: C.text1, margin: 0, isTextBox: true });
s.addText([
  { text: "上の4つの数値は試算のための仮置きで、実績ではありません。POSの実績値に差し替えると、各施策の効果額も同じ計算式で更新できます。", options: { bullet: { indent: 14 }, breakLine: true, paraSpaceAfter: 6 } },
  { text: "各施策の効果率（利用率+1pt、客単価+2%など）は本提案での想定値です。2週間のテストで実測して見直します。", options: { bullet: { indent: 14 }, breakLine: true, paraSpaceAfter: 6 } },
  { text: "⑤⑥⑧で使う販売単価（600円・700円・1,500円）も仮の値です。実際の価格設定に合わせて再計算します。", options: { bullet: { indent: 14 } } },
], { x: 0.6, y: 5.05, w: 12.1, h: 1.7, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });

// ---------- 場所別スライド ----------
pres.addSection({ title: "場所別の改善提案" });

const spots = [
  {
    photo: "f01.jpg", title: "① 入口・コラボパネル前",
    issues: ["パネル前の床が空いていて、写真を撮る以外に立ち止まる理由がない", "ここから飲食エリアやメニューが見えず、注文につながらない"],
    actions: ["パネル横に「湯上がりの1杯」の什器と大きなPOPを置く", "推しを「ドリンク＋おつまみのセット」1つに絞る", "コラボ期間中は「パネル撮影＋SNS投稿で特典」を実施"],
    lines: ["KPI：飲食の利用率（在館者のうち注文した人の割合）", "計算：在館者500人 × 利用率+1〜2pt × 客単価1,200円 × 30日", "費用感：低（POP・什器）　時期：1か月以内"],
  },
  {
    photo: "f22.jpg", title: "③ 受渡口カウンター",
    issues: ["浦和レッズ・コラボ・定番のPOPが同じ大きさで並び、推しが分からない", "厨房内の貼り紙・備品・シンクが客席から見えている"],
    actions: ["カウンター前のPOPは推し3つまで（今月の一押し＞コラボ＞定番）", "一押しは写真を大きく、価格と注文方法だけを載せる", "受渡口の奥はロールスクリーン等で目隠しする"],
    lines: ["KPI：推し商品の出数、客単価", "計算：月の飲食売上540万円 × 客単価+2〜3%", "費用感：低（POP作り直し・目隠し）　時期：今週〜2週間"],
  },
  {
    photo: "f08.jpg", title: "④ テーブル上の注意書き・卓上POP",
    issues: ["黄色×黒の警告柄の注意書きが、メニューより先に目に入る", "アクリルスタンドの形・内容・枚数が席ごとに違い、読まれない"],
    actions: ["全席で同じ卓上POPにし、1枚に写真・価格・注文方法だけを載せる", "注意書きはメニューの下に小さく、柔らかい表現にする", "例：「お一人様10杯までとさせていただいております」"],
    lines: ["KPI：追加注文の率、客単価", "計算：月の飲食売上540万円 × 客単価+1〜2%", "費用感：低（印刷・スタンド統一）　時期：今週〜1か月"],
  },
  {
    photo: "f23.jpg", title: "⑤ レストラン営業終了後のカウンター",
    issues: ["「本日のレストラン営業は終了」の表示以降、館内にお客様がいても売上はゼロ", "表示が否定形で、「もう何も買えない」と受け取られる"],
    actions: ["調理不要の商品を冷蔵ケースと券売機・セルフ会計で販売（缶・瓶ドリンク、アイス、おつまみ、冷凍軽食）", "表示を「ナイトメニュー受付中」に変える", "酒類のセルフ販売の可否は事前に確認"],
    lines: ["KPI：営業終了後の売上、購入率", "計算：終了後の在館者100人（仮）× 購入率10〜15% × 600円 × 30日", "費用感：中（冷蔵ケース・会計機器）　時期：1〜3か月"],
  },
  {
    photo: "f19.jpg", title: "⑥ ワイン棚・中央の木",
    issues: ["ワイン棚・樽・木箱が飾りに見え、値段も買い方も分からない", "「1010 Dining & Pub」の世界観が売上につながっていない"],
    actions: ["棚に「グラスで〇〇円」のプライスカードと照明を付けて商品として見せる", "樽・木箱の上に今月のおすすめボトルと価格を置く", "「本日のグラスワイン」を日替わりで1種に絞る"],
    lines: ["KPI：グラスワインの出数", "計算：1日5〜10杯 × 700円（仮）× 30日", "費用感：低（プライスカード・小型照明）　時期：2週間〜1か月"],
  },
  {
    photo: "f31.jpg", title: "⑦ 返却口まわり",
    issues: ["プレミアムワインの棚の手前に、紙袋・折りたたみ台・ゴミ箱が見えている", "高単価の商品の印象が下がり、エリア全体が雑然と見える"],
    actions: ["備品はカーテンか腰高の板で目隠しする", "ゴミ箱・台車などの定位置を決め、床にテープで表示する", "閉店時のチェックリストに「返却口まわり」を加える"],
    lines: ["KPI：清潔感に関するアンケート・口コミ評価", "直接の売上は試算に入れていません。⑥のワイン施策の効果を落とさないための前提条件です", "費用感：低（目隠し資材）　時期：今週"],
    big: "前提づくり（間接効果）", bigSize: 20,
  },
  {
    photo: "f12.jpg", title: "⑧ スクリーン区画",
    issues: ["スクリーンと折りたたみチェアがあるのに、使い道がお客様に伝わらない", "空席になりやすく、席数が売上につながっていない"],
    actions: ["スポーツ観戦会（浦和レッズの試合など）や上映会を月4回開く", "その時間だけの「観戦セット」（ドリンク＋おつまみ）を販売", "貸切プランとして団体予約も受ける"],
    lines: ["KPI：イベント1回あたりの参加者数・売上", "計算：月4回 × 20〜30人 × 観戦セット1,500円（仮）", "費用感：中（放映権・告知物の確認）　時期：1〜3か月"],
  },
  {
    photo: "f26.jpg", title: "⑨ 窓際カウンター・ソファ席",
    issues: ["窓際席は夜景が見える良い席なのに、席ごとの過ごし方の提案がない", "一人客・グループ客に向けたメニューの違いがない"],
    actions: ["窓際は「おひとり様席」として、2杯目割引などのおかわり施策を置く", "ソファ席にはシェアメニュー（大皿・ピッチャー）の卓上POP", "席の名前（例：夜景カウンター）を付けて案内する"],
    lines: ["KPI：1人あたりの注文杯数、グループの客単価", "計算：月の飲食売上540万円 × 客単価+1〜2%", "費用感：低（卓上POP）　時期：2週間〜1か月"],
  },
];
const spotNo = [1, 3, 4, 5, 6, 7, 8, 9];

function spotSlide(sp, m) {
  const sl = pres.addSlide({ masterName: "CONTENT", sectionTitle: "場所別の改善提案" });
  sl.addText(sp.title, { placeholder: "title" });
  sl.addImage({ path: IMG(sp.photo), x: 0.6, y: 1.45, w: 3.9, h: 5.2, altText: sp.title + "の現状写真", objectName: "photo" });
  badge(sl, 0.75, 1.6, m.no);
  card(sl, 4.85, 1.45, 3.79, 2.9, "現状の課題", sp.issues, { headColor: C.accent3 });
  card(sl, 8.94, 1.45, 3.79, 2.9, "改善提案", sp.actions, { headColor: C.accent2 });
  effectBand(sl, 4.85, 4.6, 7.88, 2.05, { big: sp.big || range(m), bigSize: sp.bigSize }, sp.lines);
  sl.addNotes(`${sp.title}：${sp.issues.join(" ")} 改善策：${sp.actions.join(" ")} 効果：${sp.big || range(m)}。${sp.lines.join(" ")}`);
}

// ① 入口
spotSlide(spots[0], M[0]);

// ② 横断幕（横長写真の別レイアウト）
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "場所別の改善提案" });
s.addText("② 奥エリア入口の上部（横断幕）", { placeholder: "title" });
s.addImage({ path: IMG("banner_spot.jpg"), x: 0.6, y: 1.45, w: 6.9, h: 5.18, altText: "横断幕の設置候補位置（赤丸）", objectName: "photo" });
badge(s, 0.75, 1.6, 2);
card(s, 7.8, 1.45, 4.93, 1.55, "なぜ効くのか", ["視線の終点で、どの席からも正面に見える", "奥にも席があると伝わり、奥の利用も増える"], { headColor: C.accent3 });
card(s, 7.8, 3.15, 4.93, 1.55, "設置の条件", ["防炎素材、黒・焦げ茶の地に白・金の文字", "照明・消防設備にかけない／差し替え式"], { headColor: C.accent2 });
effectBand(s, 7.8, 4.85, 4.93, 1.8, { big: range(M[1]), stack: true }, ["KPI：告知した商品の出数", "計算：在館者500人×利用率+0.5〜1pt×1,200円×30日", "費用感：中　時期：1か月"]);
s.addNotes("横断幕は視線の終点に置くので効果が高い。文字はキャッチ1行と商品・価格だけ。防炎素材・消防設備・施設側の許可・開口部の実寸を確認してから発注する。");

// ③〜⑨
for (let i = 1; i < spots.length; i++) spotSlide(spots[i], M[spotNo[i] - 1]);

// ---------- 効果まとめ（グラフ） ----------
pres.addSection({ title: "効果と進め方" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "効果と進め方" });
s.addText("施策別の効果（試算）", { placeholder: "title" });
const chartM = M.filter((m) => m.hi);
s.addChart(pres.charts.BAR, [
  { name: "下限", labels: chartM.map((m) => `${"①②③④⑤⑥⑦⑧⑨"[m.no - 1]} ${m.short}`), values: chartM.map((m) => man(m.lo)) },
  { name: "上限", labels: chartM.map((m) => `${"①②③④⑤⑥⑦⑧⑨"[m.no - 1]} ${m.short}`), values: chartM.map((m) => man(m.hi)) },
], {
  x: 0.6, y: 1.4, w: 7.9, h: 5.3, barDir: "bar", barGrouping: "clustered", catAxisOrientation: "maxMin",
  chartColors: ["E3B35C", "C8762B"], showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 11, dataLabelColor: "2A1E17", dataLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 12, catAxisLabelColor: "4A3A2E", catAxisLabelFontFace: "+mn-lt", valAxisHidden: true,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 12, legendFontFace: "+mn-lt",
  showTitle: true, title: "月間の増分売上（万円）", titleFontSize: 14, titleColor: "2A1E17", titleFontFace: "+mn-lt",
});
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.9, y: 1.45, w: 3.83, h: 5.2, fill: { color: C.text1 }, line: { color: C.text1 }, rectRadius: 0.1, objectName: "total" });
s.addText("単純合計", { x: 9.2, y: 1.75, w: 3.2, h: 0.35, fontSize: 14, color: C.accent5, bold: true, margin: 0, isTextBox: true });
s.addText(`${man(SUM_LO)}〜${man(SUM_HI)}万円/月`, { x: 9.2, y: 2.1, w: 3.2, h: 0.6, fontSize: 22, bold: true, color: C.background1, margin: 0, isTextBox: true });
s.addText("重なりを差し引いた見込み", { x: 9.2, y: 3.0, w: 3.2, h: 0.35, fontSize: 14, color: C.accent5, bold: true, margin: 0, isTextBox: true });
s.addText(`${NET_LO}〜${NET_HI}`, { x: 9.2, y: 3.35, w: 3.2, h: 0.9, fontSize: 44, bold: true, color: C.background1, margin: 0, isTextBox: true, fit: "none" });
s.addText(`万円／月（+${PCT_LO}〜${PCT_HI}%）`, { x: 9.2, y: 4.25, w: 3.2, h: 0.4, fontSize: 16, color: C.background1, margin: 0, isTextBox: true });
s.addText("同じお客様に複数の施策が効くため、単純合計の7割で見込んでいます。⑦は直接効果を試算に入れていません。", { x: 9.2, y: 5.0, w: 3.2, h: 1.4, fontSize: 11, color: C.background2, margin: 0, isTextBox: true });

// ---------- ロードマップ ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "効果と進め方" });
s.addText("実行スケジュール", { placeholder: "title" });
const road = [
  ["今週", "費用ほぼ0円", ["④ 警告柄の注意書きを差し替え", "⑦ 返却口の備品を片付け・目隠し", "③ カウンターPOPを推し3つに絞る"]],
  ["1か月以内", "費用 低", ["① 入口に「湯上がりの1杯」什器", "④ 卓上POPを全席で統一", "⑥ ワイン棚にプライスカードと照明", "⑨ 席別メニューの卓上POP"]],
  ["1〜3か月", "費用 中（要見積・申請）", ["② 防炎横断幕の設置", "⑤ 営業終了後のセルフ販売", "⑧ 観戦会・上映会の開始"]],
];
road.forEach((r, i) => {
  const x = 0.6 + i * 4.1;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.45, w: 3.8, h: 5.2, fill: { color: C.background2 }, line: { color: C.background2 }, rectRadius: 0.08, objectName: `road-${i}` });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.25, y: 1.7, w: 3.3, h: 0.9, fill: { color: i === 0 ? C.accent1 : i === 1 ? C.accent2 : C.text1 }, line: { color: C.background2 }, rectRadius: 0.06, objectName: `road-head-${i}` });
  s.addText([{ text: r[0], options: { fontSize: 22, bold: true, breakLine: true } }, { text: r[1], options: { fontSize: 12 } }], { x: x + 0.25, y: 1.7, w: 3.3, h: 0.9, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText(r[2].map((t, j) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: j < r[2].length - 1, paraSpaceAfter: 10 } })), { x: x + 0.3, y: 2.85, w: 3.2, h: 3.6, fontSize: 16, color: C.text1, valign: "top", margin: 0, isTextBox: true });
});

// ---------- 効果測定と次のステップ ----------
s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "効果と進め方" });
s.addText("効果の測り方と、お願いしたいこと", { x: 0.8, y: 0.5, w: 11.7, h: 0.9, fontSize: 32, bold: true, color: C.background1, margin: 0, isTextBox: true });
const cols = [
  ["効果の測り方", ["施策ごとに、実施前2週間と実施後2週間のPOS実績を比べる", "見る数字：飲食の利用率、客単価、推し商品の出数、営業終了後の売上", "効果が出ない施策は、2週間で内容を変えるか取りやめる"]],
  ["決めていただきたいこと", ["試算用の実績データの共有（在館者数・飲食売上・客単価）", "今週分（③④⑦）の実施の承認", "横断幕・セルフ販売・観戦会の見積と社内申請の開始", "消防設備・施設側の許可・開口部の実寸の確認"]],
];
cols.forEach((c, i) => {
  const x = 0.8 + i * 6.0;
  s.addText(c[0], { x, y: 1.7, w: 5.6, h: 0.5, fontSize: 20, bold: true, color: C.accent5, margin: 0, isTextBox: true });
  s.addText(c[1].map((t, j) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: j < c[1].length - 1, paraSpaceAfter: 10 } })), { x, y: 2.35, w: 5.6, h: 4.2, fontSize: 18, color: C.background1, valign: "top", margin: 0, isTextBox: true });
});

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("written", OUT, { BASE: man(BASE), SUM_LO: man(SUM_LO), SUM_HI: man(SUM_HI), NET_LO, NET_HI, PCT_LO, PCT_HI });
})();
