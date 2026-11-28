/**
 * Builds RFC 4180 CSV. Text cells starting with = + @ or a control character
 * are prefixed with ' so spreadsheet apps don't run them as formulas
 * (CSV injection). Pass numbers as numbers so they're never prefixed.
 */
export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

function cell(v: string | number): string {
  if (typeof v === 'number') return v.toFixed(2);
  let s = v;
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
