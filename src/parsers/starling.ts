import type { StatementParser } from '../core/types';
import { parseTable, scoreMarkers, type TableConfig } from './table';

const TYPE_LABELS: Record<string, string> = {
  CARD: 'Card payment',
  'FASTER PAYMENT': 'Faster payment',
  'DIRECT DEBIT': 'Direct debit',
  'ONLINE PAYMENT': 'Online payment',
  'STANDING ORDER': 'Standing order',
  INTEREST: 'Interest',
};

const config: TableConfig = {
  bankId: 'starling',
  columns: [
    { kind: 'date', label: /\bDATE\b/ },
    { kind: 'type', label: /\bTYPE\b/ },
    { kind: 'description', label: /\bTRANSACTION\b/ },
    { kind: 'in', label: /\bIN\b/ },
    { kind: 'out', label: /\bOUT\b/ },
    { kind: 'balance', label: /\b(?:ACCOUNT )?BALANCE\b/ },
  ],
  multiline: 'after',
  endTable: [/registered in England/i],
  enrich(row) {
    // Starling shows "PAYEE / REFERENCE" in the transaction column.
    const text = row.lines.join(' ');
    const [payee = text, ...ref] = text.split(' / ');
    const type = row.type ? (TYPE_LABELS[row.type] ?? row.type) : '';
    return {
      payee: payee.trim(),
      description: [type, text].filter(Boolean).join(': '),
      reference: ref.join(' / ').trim(),
    };
  },
};

export const starling: StatementParser = {
  id: 'starling',
  name: 'Starling Bank',
  detect: (lines) => scoreMarkers(lines, [/Starling Bank/i, /\bTRANSACTION\b.*\bIN\b.*\bOUT\b/]),
  parse: (lines) => parseTable(lines, config),
};
