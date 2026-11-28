/** The subset of a pdf.js TextItem we need, already converted to page coordinates. */
export interface PositionedText {
  str: string;
  /** Left edge, in PDF units. */
  x: number;
  /** Baseline, in PDF units (pdf.js: larger y is higher up the page). */
  y: number;
  width: number;
  height: number;
}

/**
 * Turns the positioned text on one page into "layout text": one string per
 * visual line, with each piece of text padded to a character column worked out
 * from its x position. Columns in the PDF therefore line up in the output,
 * which is what lets parsers tell a "Paid in" amount from a "Paid out" one.
 */
export function pageToLines(items: PositionedText[]): string[] {
  const parts = items.filter((i) => i.str.trim() !== '');
  if (parts.length === 0) return [];

  const charW = median(parts.map((i) => i.width / Math.max(1, i.str.length))) || 5;
  const lineH = median(parts.map((i) => i.height)) || 10;
  const tolerance = lineH * 0.4;
  const minX = Math.min(...parts.map((i) => i.x));

  // Top of the page first, then group items whose baselines are close.
  const sorted = [...parts].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedText[][] = [];
  for (const item of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0]!.y - item.y) <= tolerance) row.push(item);
    else rows.push([item]);
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    for (const item of row) {
      const col = Math.round((item.x - minX) / charW);
      if (col > line.length) line = line.padEnd(col, ' ');
      else if (line.length > 0 && !line.endsWith(' ') && !item.str.startsWith(' ')) {
        // Items that touch: add a space only if pdf.js left a visible gap.
        const prev = row[row.indexOf(item) - 1]!;
        if (item.x - (prev.x + prev.width) > charW * 0.25) line += ' ';
      }
      line += item.str;
    }
    return line.trimEnd();
  });
}

function median(ns: number[]): number {
  if (ns.length === 0) return 0;
  const s = [...ns].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}
