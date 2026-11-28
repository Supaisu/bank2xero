import type { StatementParser } from '../core/types';
import { parseTable, scoreMarkers, type TableConfig } from './table';

/** HSBC payment type codes, printed before the payment details. */
const CODES: Record<string, string> = {
  DD: 'Direct debit',
  SO: 'Standing order',
  BP: 'Bill payment',
  CR: 'Credit',
  DR: 'Debit',
  VIS: 'Visa card',
  ')))': 'Contactless',
  ATM: 'Cash machine',
  CHQ: 'Cheque',
  TFR: 'Transfer',
  OBP: 'Online bill payment',
  DIV: 'Dividend',
};

const config: TableConfig = {
  bankId: 'hsbc',
  columns: [
    { kind: 'date', label: /\bDate\b/ },
    { kind: 'description', label: /Payment type and details/i },
    { kind: 'out', label: /Paid out/i },
    { kind: 'in', label: /Paid in/i },
    { kind: 'balance', label: /\bBalance\b/ },
  ],
  // HSBC prints the amount on the last line of each item.
  multiline: 'before',
  typeCodes: Object.keys(CODES),
  openingBalance: /BALANCE BROUGHT FORWARD/i,
  closingBalance: /BALANCE CARRIED FORWARD/i,
  enrich(row) {
    const [payee = '', ...rest] = row.lines;
    const label = row.type ? (CODES[row.type] ?? row.type) : '';
    return {
      payee,
      description: [label, row.lines.join(' ')].filter(Boolean).join(': '),
      reference: rest.join(' '),
    };
  },
};

export const hsbc: StatementParser = {
  id: 'hsbc',
  name: 'HSBC UK',
  detect: (lines) => scoreMarkers(lines, [/\bHSBC\b/, /Payment type and details/i, /Paid out/i]),
  parse: (lines) => parseTable(lines, config),
};
