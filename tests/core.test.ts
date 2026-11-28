import { describe, expect, it } from 'vitest';
import { parseUkDate } from '../src/core/date';
import { pageToLines } from '../src/core/layout';
import { findMoney, parseAmount } from '../src/core/money';

describe('parseAmount', () => {
  it.each([
    ['1,234.56', 1234.56],
    ['-12.50', -12.5],
    ['£7.99', 7.99],
    ['45.00 CR', 45],
    ['10.00 D', -10],
    ['(3.20)', -3.2],
    ['12', null],
    ['01.03.2026', null],
  ])('%s → %s', (s, v) => expect(parseAmount(s)).toBe(v));

  it('ignores long reference numbers and finds positions', () => {
    const toks = findMoney('Ref 12345678901    32.50   1,442.70');
    expect(toks.map((t) => t.value)).toEqual([32.5, 1442.7]);
    expect(toks[0]!.start).toBe(19);
  });
});

describe('parseUkDate', () => {
  it.each([
    ['01/03/2026', { day: 1, month: 3, year: 2026 }],
    ['1/3/26', { day: 1, month: 3, year: 2026 }],
    ['01 Mar 26', { day: 1, month: 3, year: 2026 }],
    ['1 March 2026', { day: 1, month: 3, year: 2026 }],
    ['01Mar26', { day: 1, month: 3, year: 2026 }],
    ['3 Sept', { day: 3, month: 9, year: undefined }],
  ])('%s', (s, v) => expect(parseUkDate(s)).toEqual(v));

  it('rejects nonsense', () => {
    expect(parseUkDate('32/01/2026')).toBeNull();
    expect(parseUkDate('Mar 3')).toBeNull();
  });
});

describe('pageToLines', () => {
  it('groups by baseline and keeps columns aligned', () => {
    const w = 5; // 5 units per character
    const item = (str: string, col: number, y: number) => ({ str, x: col * w, y, width: str.length * w, height: 10 });
    const lines = pageToLines([
      item('Balance', 30, 700),
      item('Date', 0, 700),
      item('Paid out', 15, 700),
      item('01 Mar', 0, 688),
      item('12.50', 18, 688.5),
      item('100.00', 31, 688),
    ]);
    expect(lines).toEqual(['Date           Paid out       Balance', '01 Mar            12.50        100.00']);
  });
});
