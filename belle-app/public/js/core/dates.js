// 日付は 'YYYY-MM-DD'、月は 'YYYY-MM' の文字列で保持する。
// 計算は UTC 上で行い、端末のタイムゾーンやサマータイムの影響を受けないようにする。
export const DEFAULT_TZ = 'Asia/Tokyo';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM_RE = /^(\d{4})-(\d{2})$/;

export function todayISO(tz = DEFAULT_TZ, now = new Date()) {
  // en-CA は YYYY-MM-DD 形式で出力される
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function isValidDate(s) {
  const m = DATE_RE.exec(String(s ?? ''));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12) return false;
  return d >= 1 && d <= daysInMonth(`${m[1]}-${m[2]}`);
}

export function isValidMonth(s) {
  const m = YM_RE.exec(String(s ?? ''));
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

export const monthOf = (date) => String(date).slice(0, 7);

export function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const pad = (n) => String(n).padStart(2, '0');

export function addMonthsToMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

/** 月をまたいで移動。日は移動先の月末に丸める（1/31 → 2/28）。 */
export function addMonthsToDate(date, n) {
  const ym = addMonthsToMonth(monthOf(date), n);
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(ym));
  return `${ym}-${pad(day)}`;
}

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function diffDays(a, b) {
  const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
}

export function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const monthLabel = (ym) => `${Number(ym.slice(0, 4))}年${Number(ym.slice(5, 7))}月`;
export const shortDate = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
