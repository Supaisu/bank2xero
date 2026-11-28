import { isoToUk } from '../core/date';
import type { Transaction } from '../core/types';
import { toCsv } from './csv';

export interface ExportOptions {
  /** Add the rule/hand-assigned category as an extra column. */
  includeCategory?: boolean;
}

export interface ExportFormat {
  id: string;
  name: string;
  build(txs: Transaction[], opts?: ExportOptions): string;
}

/**
 * Xero bank statement import (Accounting → Bank accounts → Import a statement).
 * Matches Xero's CSV template: Date and Amount are required, dates are
 * dd/mm/yyyy, money out is negative. Xero asks you to map each column on
 * import, so an extra Category column can be mapped or ignored there.
 */
export const xero: ExportFormat = {
  id: 'xero',
  name: 'Xero bank statement',
  build(txs, opts = {}) {
    const head = ['*Date', '*Amount', 'Payee', 'Description', 'Reference', 'Cheque Number'];
    if (opts.includeCategory) head.push('Category');
    const rows = txs.map((t) => {
      const r: (string | number)[] = [isoToUk(t.date), t.amount, t.payee, t.description, t.reference, ''];
      if (opts.includeCategory) r.push(t.category ?? '');
      return r;
    });
    return toCsv([head, ...rows]);
  },
};

/** QuickBooks Online bank upload, 3-column layout (Date, Description, Amount). */
export const quickbooks: ExportFormat = {
  id: 'quickbooks',
  name: 'QuickBooks Online',
  build(txs, opts = {}) {
    const head = ['Date', 'Description', 'Amount'];
    if (opts.includeCategory) head.push('Category');
    const rows = txs.map((t) => {
      // QBO has one text column: use the description, adding payee/reference if it lacks them.
      let desc = t.description || t.payee;
      if (t.payee && !desc.includes(t.payee)) desc = `${t.payee} - ${desc}`;
      if (t.reference && !desc.includes(t.reference)) desc += ` - ${t.reference}`;
      const r: (string | number)[] = [isoToUk(t.date), desc, t.amount];
      if (opts.includeCategory) r.push(t.category ?? '');
      return r;
    });
    return toCsv([head, ...rows]);
  },
};

export const FORMATS: ExportFormat[] = [xero, quickbooks];
