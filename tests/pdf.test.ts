import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectBank } from '../src/parsers';
import { pdfToLines } from '../src/pdf/extract';
import { expected } from './helpers';

/** End to end: synthetic PDF → pdf.js → layout text → auto-detected parser. */
describe.each(['monzo', 'starling', 'barclays', 'hsbc'])('%s PDF', (name) => {
  it('parses the same transactions as the text sample', async () => {
    const data = readFileSync(new URL(`../samples/pdf/${name}.pdf`, import.meta.url));
    const lines = await pdfToLines(new Uint8Array(data).buffer);
    const best = detectBank(lines)[0]!;
    expect(best.parser.id).toBe(name);
    const r = best.parser.parse(lines);
    expect(r.warnings).toEqual([]);
    expect(r.transactions.map((t) => ({ date: t.date, amount: t.amount }))).toEqual(expected(name).transactions);
  });
});
