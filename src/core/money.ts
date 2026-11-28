/**
 * Matches a money amount with exactly two decimal places, e.g. `1,234.56`,
 * `-12.50`, `£7.99`, `45.00 CR`, `10.00 D`. The guards stop it matching
 * pieces of dates like `01.03.2026` or long reference numbers.
 */
export const MONEY_RE =
  /(?<![\d.,£])([-+]?)£?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?![\d.])(?:\s?(CR|DR|D)\b)?/g;

export interface MoneyToken {
  value: number;
  /** Index of the first character of the match in the line. */
  start: number;
  /** Index just past the last character of the match. */
  end: number;
  raw: string;
}

/** Finds every money amount on a line, with its position. */
export function findMoney(line: string): MoneyToken[] {
  const out: MoneyToken[] = [];
  for (const m of line.matchAll(MONEY_RE)) {
    const sign = m[1] === '-' ? -1 : 1;
    const suffix = m[3];
    const debit = suffix === 'DR' || suffix === 'D';
    const n = Number(m[2]!.replace(/,/g, ''));
    out.push({
      value: (debit ? -1 : 1) * sign * n,
      start: m.index!,
      end: m.index! + m[0].length,
      raw: m[0],
    });
  }
  return out;
}

/** Parses a single amount string. Returns null if it is not one. */
export function parseAmount(s: string): number | null {
  const t = s.trim();
  const neg = /^\(.*\)$/.test(t);
  const tokens = findMoney(neg ? t.slice(1, -1) : t);
  if (tokens.length !== 1) return null;
  return neg ? -Math.abs(tokens[0]!.value) : tokens[0]!.value;
}

/** Rounds to pennies to avoid floating point drift when summing. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
