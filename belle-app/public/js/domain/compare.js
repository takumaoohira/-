// 代替コスメ比較（F05）とサロン料金比較（F06）。
// 商品・サロンデータは未連携のため、ユーザーが入力した値同士を比較する。
import { validate } from '../core/validate.js';

export const UNITS = ['ml', 'g', '個', '回分'];

const itemRules = {
  name: { type: 'text', required: true, max: 60, label: '商品名' },
  price: { type: 'yen', required: true, min: 1, label: '価格' },
  volume: { type: 'int', min: 1, max: 100000, label: '容量', default: null },
  unit: { type: 'enum', values: UNITS, label: '単位', default: 'ml' },
  note: { type: 'text', max: 80, label: 'メモ', default: '' },
};

/** 容量あたり単価（小数1桁）。容量不明なら null */
export const unitPrice = (x) => (x.volume ? Math.round((x.price / x.volume) * 10) / 10 : null);

export function compareAlternatives(baseInput, candidateInputs) {
  const base = validate(baseInput, itemRules);
  const baseUnit = unitPrice(base);
  const rows = candidateInputs
    .filter((c) => c && String(c.name ?? '').trim())
    .slice(0, 3)
    .map((c) => validate(c, itemRules))
    .map((c) => {
      const u = unitPrice(c);
      const comparableUnit = baseUnit !== null && u !== null && c.unit === base.unit;
      return {
        ...c, unitPrice: u,
        priceDiff: base.price - c.price,
        unitDiff: comparableUnit ? Math.round((baseUnit - u) * 10) / 10 : null,
        unitNote: comparableUnit ? '' : '容量または単位が揃っていないため単価は比較できません',
      };
    });
  return { base: { ...base, unitPrice: baseUnit }, rows };
}

const salonRules = {
  name: { type: 'text', required: true, max: 40, label: '店舗・メニュー名' },
  firstPrice: { type: 'yen', label: '初回料金', default: null },
  regularPrice: { type: 'yen', required: true, min: 1, label: '通常（再来）料金' },
  extraFee: { type: 'yen', label: '追加料金（毎回）', default: 0 },
  note: { type: 'text', max: 80, label: '条件メモ', default: '' },
};

/** 年間費用 = 初回料金 + 通常料金×(回数−1) + 追加料金×回数（料金・回数が一定と仮定） */
export function annualSalonCost(s, visits) {
  if (visits <= 0) return 0;
  const first = s.firstPrice ?? s.regularPrice;
  return first + s.regularPrice * (visits - 1) + (s.extraFee || 0) * visits;
}

export function compareSalons(currentInput, candidateInputs, visitsPerYear) {
  const visits = Number(visitsPerYear);
  if (!Number.isInteger(visits) || visits < 1 || visits > 52) throw new Error('年間の利用回数は1〜52回で入力してください');
  const current = validate(currentInput, salonRules);
  const currentAnnual = (current.regularPrice + (current.extraFee || 0)) * visits; // 現在の店は再来料金で計算
  const rows = candidateInputs
    .filter((c) => c && String(c.name ?? '').trim())
    .slice(0, 3)
    .map((c) => validate(c, salonRules))
    .map((c) => {
      const annual = annualSalonCost(c, visits);
      return { ...c, annual, annualDiff: currentAnnual - annual, firstYearOnly: c.firstPrice !== null && c.firstPrice !== c.regularPrice };
    });
  return { current: { ...current, annual: currentAnnual }, visits, rows };
}
