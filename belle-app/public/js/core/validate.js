import { parseYen } from './money.js';
import { isValidDate } from './dates.js';

export class ValidationError extends Error {
  constructor(errors) {
    super(Object.values(errors).join('\n'));
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

/** フォーム値の検証。rules: { field: { type:'text'|'yen'|'date'|'enum'|'int', required, max, min, values, label } } */
export function validate(input, rules) {
  const out = {};
  const errors = {};
  for (const [key, r] of Object.entries(rules)) {
    const raw = input?.[key];
    const empty = raw === undefined || raw === null || String(raw).trim() === '';
    const label = r.label || key;
    if (empty) {
      if (r.required) errors[key] = `${label}を入力してください`;
      else out[key] = r.default ?? null;
      continue;
    }
    switch (r.type) {
      case 'text': {
        const v = String(raw).replace(/[\u0000-\u001f\u007f]/g, '').trim();
        if (v.length > (r.max ?? 60)) errors[key] = `${label}は${r.max ?? 60}文字以内にしてください`;
        else out[key] = v;
        break;
      }
      case 'yen': {
        const v = parseYen(raw, { min: r.min ?? 0, max: r.max });
        if (v === null) errors[key] = `${label}は${(r.min ?? 0).toLocaleString()}円以上の整数で入力してください`;
        else out[key] = v;
        break;
      }
      case 'int': {
        const v = Number(raw);
        if (!Number.isInteger(v) || v < (r.min ?? 0) || v > (r.max ?? 1e6)) errors[key] = `${label}の値が正しくありません`;
        else out[key] = v;
        break;
      }
      case 'date':
        if (!isValidDate(raw)) errors[key] = `${label}の日付が正しくありません`;
        else out[key] = String(raw);
        break;
      case 'enum':
        if (!r.values.includes(raw)) errors[key] = `${label}を選択してください`;
        else out[key] = raw;
        break;
      default:
        out[key] = raw;
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}
