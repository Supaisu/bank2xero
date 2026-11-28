const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const MONTH_NAME =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

/**
 * A UK-style date at the start of a string (leading spaces allowed):
 * `01/03/2026`, `1/3/26`, `01-03-2026`, `01.03.2026`, `01 Mar 2026`,
 * `1 March 26`, `01Mar26`, `3 Mar`.
 */
export const DATE_AT_START_RE = new RegExp(
  `^\\s*(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{1,2}\\s?${MONTH_NAME}\\.?(?:\\s?\\d{2,4})?)(?=\\s|$)`,
  'i',
);

export interface DateParts {
  year?: number;
  month: number;
  day: number;
}

/** Parses a UK date string into parts. The year is missing if the string has none. */
export function parseUkDate(s: string): DateParts | null {
  const t = s.trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(t);
  if (m) {
    return valid({ day: +m[1]!, month: +m[2]!, year: fullYear(+m[3]!) });
  }
  m = new RegExp(`^(\\d{1,2})\\s?(${MONTH_NAME})\\.?(?:\\s?(\\d{2,4}))?$`, 'i').exec(t);
  if (m) {
    const month = MONTHS[m[2]!.toLowerCase().slice(0, 3)]!;
    return valid({ day: +m[1]!, month, year: m[3] ? fullYear(+m[3]) : undefined });
  }
  return null;
}

function fullYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

function valid(p: DateParts): DateParts | null {
  if (p.month < 1 || p.month > 12 || p.day < 1 || p.day > 31) return null;
  return p;
}

export function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** `2026-03-01` → `01/03/2026`. */
export function isoToUk(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** First four-digit year (20xx) found in the lines, used when rows omit the year. */
export function findYearHint(lines: string[]): number | undefined {
  for (const line of lines) {
    const m = /\b(20\d{2})\b/.exec(line);
    if (m) return +m[1]!;
  }
  return undefined;
}
