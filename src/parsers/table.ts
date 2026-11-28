import { DATE_AT_START_RE, findYearHint, parseUkDate, toIso } from '../core/date';
import { findMoney, round2, type MoneyToken } from '../core/money';
import type { ParseResult, Transaction } from '../core/types';

/**
 * A configurable engine for the usual UK statement layout: a header row, then
 * one row per transaction with a date column, a description, money in/out
 * columns and a running balance. Most bank parsers are just a TableConfig.
 */

export type ColumnKind = 'date' | 'type' | 'description' | 'in' | 'out' | 'amount' | 'balance';

export interface ColumnSpec {
  kind: ColumnKind;
  /** Matches the column's heading text on the header line. */
  label: RegExp;
}

/** A transaction as read from the table, before payee/reference are split out. */
export interface RawRow {
  date: string;
  amount: number;
  balance?: number;
  /** Transaction type text or code (e.g. "DD", "CARD"), if the layout has one. */
  type?: string;
  /** Description text, one entry per line the transaction spans. */
  lines: string[];
}

export interface TableConfig {
  bankId: string;
  /** Column headings in the order they appear. A line matching all of them is a header. */
  columns: ColumnSpec[];
  /**
   * Where a transaction's extra description lines sit relative to the line
   * carrying its amount. "after": the amount is on the first line (Barclays,
   * Monzo). "before": the amount is on the last line (HSBC).
   */
  multiline: 'before' | 'after';
  /** A line holding the opening balance, e.g. /BALANCE BROUGHT FORWARD/. */
  openingBalance?: RegExp;
  /** A line holding the closing (or carried forward) balance. The last one wins. Ends the table. */
  closingBalance?: RegExp;
  /** Lines to skip completely. */
  ignore?: RegExp[];
  /** Lines that end the table (e.g. page footer); the next header restarts it. */
  endTable?: RegExp[];
  /**
   * Known transaction type codes that appear as the first word of the
   * description (HSBC: DD, VIS, CR...). They are split off into RawRow.type,
   * and a code also marks the start of a new transaction in "before" mode.
   */
  typeCodes?: string[];
  /** Turns a raw row into payee / description / reference. */
  enrich?: (row: RawRow) => Pick<Transaction, 'payee' | 'description' | 'reference'>;
}

interface Column extends ColumnSpec {
  start: number;
  end: number;
}

export function defaultEnrich(row: RawRow): Pick<Transaction, 'payee' | 'description' | 'reference'> {
  const [first = '', ...rest] = row.lines;
  return {
    payee: first,
    description: row.lines.join(' '),
    reference: rest.join(' '),
  };
}

export function parseTable(lines: string[], cfg: TableConfig): ParseResult {
  const warnings: string[] = [];
  const rows: RawRow[] = [];
  const yearHint = findYearHint(lines);
  const moneyKinds = new Set<ColumnKind>(['in', 'out', 'amount', 'balance']);

  let cols: Column[] | null = null;
  let inTable = false;
  let currentDate: string | undefined;
  let lastMonth: number | undefined;
  let year = yearHint;
  let opening: number | undefined;
  let closing: number | undefined;
  let pending: string[] = [];
  let pendingType: string | undefined;
  let last: RawRow | undefined;

  const resetItem = () => {
    pending = [];
    pendingType = undefined;
    last = undefined;
  };

  for (const [lineNo, line] of lines.entries()) {
    if (line.trim() === '') continue;

    const header = matchHeader(line, cfg.columns);
    if (header) {
      cols = header;
      inTable = true;
      resetItem();
      continue;
    }
    if (!inTable || !cols) continue;
    if (cfg.endTable?.some((r) => r.test(line))) {
      inTable = false;
      resetItem();
      continue;
    }
    if (cfg.ignore?.some((r) => r.test(line))) continue;

    // Date, if the line starts with one inside the date column.
    let rest = line;
    const descCol = cols.find((c) => c.kind === 'description' || c.kind === 'type');
    const dm = DATE_AT_START_RE.exec(line);
    if (dm && (!descCol || dm.index + dm[0].trimStart().length <= descCol.start + 2)) {
      const p = parseUkDate(dm[1]!);
      if (p) {
        let y = p.year ?? year;
        if (p.year === undefined && y !== undefined && lastMonth !== undefined && p.month < lastMonth - 6) {
          y += 1; // statement runs over new year: Dec → Jan
          year = y;
        }
        if (y === undefined) {
          warnings.push(`Line ${lineNo + 1}: date "${dm[1]}" has no year and none was found in the statement.`);
        } else {
          currentDate = toIso(y, p.month, p.day);
          lastMonth = p.month;
        }
        rest = blank(rest, 0, dm[0].length);
      }
    }

    // Money amounts, assigned to the nearest money column by right edge.
    const money: Partial<Record<ColumnKind, MoneyToken>> = {};
    for (const tok of findMoney(rest)) {
      const col = nearestColumn(tok, cols.filter((c) => moneyKinds.has(c.kind)));
      if (col) money[col.kind] = tok;
      rest = blank(rest, tok.start, tok.end);
    }

    // Transaction type: a dedicated column, or a known code at the start of the text.
    let type: string | undefined;
    const typeCol = cols.find((c) => c.kind === 'type');
    const textCol = cols.find((c) => c.kind === 'description');
    if (typeCol && textCol) {
      type = squash(rest.slice(0, textCol.start)) || undefined;
      rest = rest.slice(textCol.start);
    }
    let text = squash(rest);
    if (cfg.typeCodes) {
      const first = text.split(' ')[0] ?? '';
      if (cfg.typeCodes.includes(first)) {
        type = first;
        text = text.slice(first.length).trim();
      }
    }

    if (cfg.openingBalance?.test(line)) {
      const bal = money.balance ?? money.amount ?? money.in ?? money.out;
      if (bal && opening === undefined && rows.length === 0) opening = bal.value;
      resetItem();
      continue;
    }
    if (cfg.closingBalance?.test(line)) {
      const bal = money.balance ?? money.amount ?? money.in ?? money.out;
      if (bal) closing = bal.value;
      // A closing / carried-forward balance ends the table until the next header,
      // so page footers are not mistaken for transaction text.
      inTable = false;
      resetItem();
      continue;
    }

    const amountTok = money.in ?? money.out ?? money.amount;
    if (amountTok) {
      const amount = money.in
        ? Math.abs(money.in.value)
        : money.out
          ? -Math.abs(money.out.value)
          : amountTok.value;
      const descLines = cfg.multiline === 'before' ? [...pending, text] : [text];
      if (!currentDate) warnings.push(`Line ${lineNo + 1}: transaction with no date was skipped.`);
      else {
        last = {
          date: currentDate,
          amount: round2(amount),
          balance: money.balance?.value,
          type: type ?? pendingType,
          lines: descLines.filter(Boolean),
        };
        rows.push(last);
      }
      pending = [];
      pendingType = undefined;
    } else if (money.balance) {
      // Balance printed on its own line: attach it to the previous transaction.
      if (last && last.balance === undefined) last.balance = money.balance.value;
    } else if (text || type) {
      if (cfg.multiline === 'after') {
        if (last && text) last.lines.push(text);
      } else if (type) {
        pending = text ? [text] : [];
        pendingType = type;
      } else if (text) {
        pending.push(text);
      }
    }
  }

  if (!cols) warnings.push('No transaction table header was found. Is this the right bank?');

  const reconciled = reconcile(rows, opening, closing, warnings);
  const enrich = cfg.enrich ?? defaultEnrich;
  return {
    bankId: cfg.bankId,
    transactions: rows.map((r) => ({ date: r.date, amount: r.amount, ...enrich(r) })),
    warnings,
    openingBalance: reconciled.opening,
    closingBalance: closing ?? reconciled.closing,
  };
}

/**
 * Checks the parsed amounts against the balances printed on the statement.
 * A mismatch almost always means an amount was read from the wrong column or
 * a row was missed, so it is reported to the user.
 */
function reconcile(
  rows: RawRow[],
  opening: number | undefined,
  closing: number | undefined,
  warnings: string[],
): { opening?: number; closing?: number } {
  let running = opening;
  if (running === undefined) {
    // No opening balance printed: back it out of the first balance we see.
    const i = rows.findIndex((r) => r.balance !== undefined);
    if (i >= 0) running = round2(rows[i]!.balance! - rows.slice(0, i + 1).reduce((s, r) => s + r.amount, 0));
  }
  if (running === undefined) return {};
  const start = running;
  for (const r of rows) {
    running = round2(running + r.amount);
    if (r.balance !== undefined && Math.abs(r.balance - running) > 0.005) {
      warnings.push(
        `Balance check failed on ${r.date} ("${r.lines[0] ?? ''}"): statement says ${r.balance.toFixed(2)}, ` +
          `parsed amounts give ${running.toFixed(2)}.`,
      );
      running = r.balance; // resync so one mistake is reported once
    }
  }
  if (closing !== undefined && Math.abs(closing - running) > 0.005) {
    warnings.push(`Closing balance is ${closing.toFixed(2)} but parsed amounts give ${running.toFixed(2)}.`);
  }
  return { opening: start, closing: running };
}

function matchHeader(line: string, specs: ColumnSpec[]): Column[] | null {
  const cols: Column[] = [];
  let from = 0;
  for (const spec of specs) {
    const re = new RegExp(spec.label.source, spec.label.flags.replace('g', '') + 'g');
    re.lastIndex = from;
    const m = re.exec(line);
    if (!m) return null;
    cols.push({ ...spec, start: m.index, end: m.index + m[0].length });
    from = m.index + m[0].length;
  }
  return cols;
}

function nearestColumn(tok: MoneyToken, cols: Column[]): Column | undefined {
  let best: Column | undefined;
  let bestD = Infinity;
  for (const c of cols) {
    // Amounts are usually right-aligned under their heading; fall back to overlap.
    const d = Math.min(Math.abs(tok.end - c.end), Math.abs(tok.start - c.start));
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

function blank(s: string, start: number, end: number): string {
  return s.slice(0, start) + ' '.repeat(end - start) + s.slice(end);
}

function squash(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** Helper for detect(): fraction of marker patterns found in the first lines. */
export function scoreMarkers(lines: string[], markers: RegExp[], scan = 80): number {
  const head = lines.slice(0, scan).join('\n');
  const hits = markers.filter((m) => m.test(head)).length;
  return markers.length ? hits / markers.length : 0;
}
