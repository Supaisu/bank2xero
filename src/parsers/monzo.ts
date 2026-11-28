import type { StatementParser } from '../core/types';
import { parseTable, scoreMarkers, type TableConfig } from './table';

const config: TableConfig = {
  bankId: 'monzo',
  columns: [
    { kind: 'date', label: /\bDate\b/ },
    { kind: 'description', label: /\bDescription\b/ },
    { kind: 'amount', label: /\(GBP\)\s*Amount/ },
    { kind: 'balance', label: /\(GBP\)\s*Balance/ },
  ],
  multiline: 'after',
  endTable: [/authorised by the Prudential/i, /^\s*Page \d+ of \d+/],
  enrich(row) {
    const [payee = '', ...rest] = row.lines;
    const refLine = rest.find((l) => /^Reference:/i.test(l));
    return {
      payee,
      description: row.lines.join(' '),
      reference: refLine ? refLine.replace(/^Reference:\s*/i, '') : '',
    };
  },
};

export const monzo: StatementParser = {
  id: 'monzo',
  name: 'Monzo',
  detect: (lines) => scoreMarkers(lines, [/Monzo Bank/i, /\(GBP\)\s*Amount/, /\(GBP\)\s*Balance/]),
  parse: (lines) => parseTable(lines, config),
};
