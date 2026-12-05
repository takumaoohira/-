// 金額はすべて「整数の円」で扱う。小数・NaN・極端な値はここで弾く。
export const YEN_MAX = 10_000_000;

/** 入力値を整数円に変換。不正なら null。 */
export function parseYen(value, { min = 0, max = YEN_MAX } = {}) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/[,，¥￥円\s]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (text === '' || !/^-?\d+$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

export function sumYen(items, key = 'amount') {
  return items.reduce((s, x) => s + (Number.isFinite(x?.[key]) ? x[key] : 0), 0);
}

const fmt = new Intl.NumberFormat('ja-JP');
/** ¥1,200 / −¥3,650 */
export function formatYen(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '−¥' : '¥') + fmt.format(Math.abs(v));
}
