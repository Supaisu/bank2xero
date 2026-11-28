import { describe, expect, it } from 'vitest';
import { detectBank, PARSERS } from '../src/parsers';
import { barclays } from '../src/parsers/barclays';
import { hsbc } from '../src/parsers/hsbc';
import { monzo } from '../src/parsers/monzo';
import { starling } from '../src/parsers/starling';
import type { StatementParser } from '../src/core/types';
import { expected, sampleLines } from './helpers';

/** Checks every parser shares: detection, amounts, dates, balances, no warnings. */
function commonChecks(name: string, parser: StatementParser) {
  const lines = sampleLines(name);
  const exp = expected(name);
  const result = parser.parse(lines);

  it('is auto-detected', () => {
    expect(detectBank(lines)[0]?.parser.id).toBe(parser.id);
  });

  it('reads every transaction with the right date and signed amount', () => {
    expect(result.transactions.map((t) => ({ date: t.date, amount: t.amount }))).toEqual(exp.transactions);
  });

  it('reconciles with the printed balances', () => {
    expect(result.warnings).toEqual([]);
    expect(result.openingBalance).toBeCloseTo(exp.openingBalance, 2);
    expect(result.closingBalance).toBeCloseTo(exp.closingBalance, 2);
  });

  return result;
}

describe('Monzo', () => {
  const r = commonChecks('monzo', monzo);
  it('splits payee and reference', () => {
    expect(r.transactions[1]).toMatchObject({ payee: 'ACME LTD', reference: 'SALARY MAR', amount: 2450 });
    expect(r.transactions[0]).toMatchObject({ payee: 'Tesco Stores', reference: '' });
  });
});

describe('Starling', () => {
  const r = commonChecks('starling', starling);
  it('splits "PAYEE / REF" and labels the type', () => {
    expect(r.transactions[1]).toMatchObject({
      payee: 'CLIENT CO LTD',
      reference: 'INV-1042',
      description: 'Faster payment: CLIENT CO LTD / INV-1042',
    });
    expect(r.transactions[2]).toMatchObject({ payee: 'BRITISH GAS', amount: -62.4 });
  });
});

describe('Barclays', () => {
  const r = commonChecks('barclays', barclays);
  it('carries the date forward and joins continuation lines', () => {
    expect(r.transactions[1]).toMatchObject({
      date: '2026-03-02',
      payee: 'Thames Water',
      reference: '7781234',
      description: 'Direct Debit to Thames Water Ref: 7781234',
    });
  });
  it('extracts payees from the description phrase', () => {
    expect(r.transactions.map((t) => t.payee)).toEqual([
      "Sainsbury's S/Mkts",
      'Thames Water',
      'Acme Ltd',
      'J Smith',
      'Uber *Trip',
      'Barclaycard',
      'Barclays Islington',
      'Savings Acct',
      'Vodafone Ltd',
    ]);
  });
  it('survives the page break', () => {
    expect(r.transactions[5]?.date).toBe('2026-03-11');
  });
});

describe('HSBC', () => {
  const r = commonChecks('hsbc', hsbc);
  it('collects details printed above the amount line', () => {
    expect(r.transactions[0]).toMatchObject({
      payee: 'THAMES WATER',
      reference: '12345678901',
      description: 'Direct debit: THAMES WATER 12345678901',
    });
    expect(r.transactions[3]).toMatchObject({ payee: 'PRET A MANGER', description: 'Contactless: PRET A MANGER LONDON' });
  });
  it('reads 2-digit years', () => {
    expect(r.transactions.at(-1)?.date).toBe('2026-03-30');
  });
});

describe('balance checks', () => {
  it('warns when an amount is misread', () => {
    // Not the first row: Monzo prints no opening balance, so it is derived from row 1.
    const lines = sampleLines('monzo').map((l) => l.replace('-6.80', '-8.60'));
    const r = monzo.parse(lines);
    expect(r.warnings.some((w) => w.includes('Balance check failed'))).toBe(true);
  });

  it('warns when the statement belongs to another bank', () => {
    const r = hsbc.parse(sampleLines('monzo'));
    expect(r.transactions).toEqual([]);
    expect(r.warnings[0]).toMatch(/header/);
  });
});

describe('detection', () => {
  it('gives each sample to exactly one confident parser', () => {
    for (const name of ['monzo', 'starling', 'barclays', 'hsbc']) {
      const confident = PARSERS.filter((p) => p.detect(sampleLines(name)) >= 0.5).map((p) => p.id);
      expect(confident).toEqual([name]);
    }
  });
});
