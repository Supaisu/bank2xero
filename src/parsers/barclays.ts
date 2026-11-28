import type { StatementParser } from '../core/types';
import { parseTable, scoreMarkers, type TableConfig } from './table';

/** Barclays starts each description with a phrase naming the counterparty. */
const PAYEE_PATTERNS = [
  /^Card Payment to (.+)$/i,
  /^(?:Direct Debit|Bill Payment|Standing Order|Transfer|Payment) to (.+)$/i,
  /^(?:Received From|Transfer from|Credit from) (.+)$/i,
  /^Cash Machine Withdrawal at (.+)$/i,
];

const config: TableConfig = {
  bankId: 'barclays',
  columns: [
    { kind: 'date', label: /\bDate\b/ },
    { kind: 'description', label: /\bDescription\b/ },
    { kind: 'out', label: /Money out(?: £)?/ },
    { kind: 'in', label: /Money in(?: £)?/ },
    { kind: 'balance', label: /Balance(?: £)?/ },
  ],
  multiline: 'after',
  openingBalance: /\bStart balance\b/i,
  closingBalance: /\bEnd balance\b/i,
  endTable: [/^\s*Continued\b/i, /^\s*Page \d+/],
  enrich(row) {
    const [first = '', ...rest] = row.lines;
    let payee = first;
    for (const re of PAYEE_PATTERNS) {
      const m = re.exec(first);
      if (m) {
        payee = m[1]!.trim();
        break;
      }
    }
    const refLine = rest.find((l) => /^Ref:/i.test(l));
    return {
      payee,
      description: row.lines.join(' '),
      reference: refLine ? refLine.replace(/^Ref:\s*/i, '') : '',
    };
  },
};

export const barclays: StatementParser = {
  id: 'barclays',
  name: 'Barclays',
  detect: (lines) => scoreMarkers(lines, [/Barclays Bank/i, /Money out/i, /Money in/i]),
  parse: (lines) => parseTable(lines, config),
};
