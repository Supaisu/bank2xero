import { describe, expect, it } from 'vitest';
import type { Transaction } from '../src/core/types';
import { toCsv } from '../src/export/csv';
import { quickbooks, xero } from '../src/export/formats';
import { categorise, loadRules, RULES_KEY, saveRules, type Rule } from '../src/rules/rules';

const txs: Transaction[] = [
  { date: '2026-03-02', amount: -32.5, payee: 'Thames Water', description: 'Direct Debit to Thames Water', reference: '7781234', category: 'Utilities' },
  { date: '2026-03-03', amount: 2100, payee: 'Acme, Ltd', description: 'Received From "Acme"', reference: '' },
];

describe('Xero export', () => {
  it('uses the Xero template columns, UK dates and signed amounts', () => {
    expect(xero.build(txs)).toBe(
      '*Date,*Amount,Payee,Description,Reference,Cheque Number\r\n' +
        '02/03/2026,-32.50,Thames Water,Direct Debit to Thames Water,7781234,\r\n' +
        '03/03/2026,2100.00,"Acme, Ltd","Received From ""Acme""",,\r\n',
    );
  });
  it('can add a category column', () => {
    expect(xero.build(txs, { includeCategory: true }).split('\r\n')[1]).toMatch(/,Utilities$/);
  });
});

describe('QuickBooks export', () => {
  it('uses the 3-column layout', () => {
    expect(quickbooks.build(txs).split('\r\n').slice(0, 2)).toEqual([
      'Date,Description,Amount',
      '02/03/2026,Direct Debit to Thames Water - 7781234,-32.50',
    ]);
  });
});

describe('toCsv', () => {
  it('neutralises spreadsheet formulas in text cells', () => {
    expect(toCsv([['=HYPERLINK("x")', '+1', -5]])).toBe(`"'=HYPERLINK(""x"")",'+1,-5.00\r\n`);
  });
});

describe('rules', () => {
  const rules: Rule[] = [
    { id: '1', keyword: 'thames', category: 'Utilities' },
    { id: '2', keyword: '/^acme/i', category: 'Sales' },
    { id: '3', keyword: '/(/', category: 'Broken' },
  ];
  it('matches case-insensitive keywords and /regex/', () => {
    expect(categorise(txs[0]!, rules)).toBe('Utilities');
    expect(categorise(txs[1]!, rules)).toBe('Sales');
    expect(categorise({ payee: 'x', description: '(', reference: '' }, rules)).toBeUndefined();
  });

  it('round-trips through storage and falls back to defaults on junk', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveRules(rules, storage);
    expect(loadRules(storage)).toEqual(rules);
    store.set(RULES_KEY, '{nope');
    expect(loadRules(storage).length).toBeGreaterThan(0);
  });
});
