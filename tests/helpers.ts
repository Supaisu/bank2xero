import { readFileSync } from 'node:fs';

const samples = new URL('../samples/', import.meta.url);

export function sampleLines(name: string): string[] {
  return readFileSync(new URL(`${name}.txt`, samples), 'utf8').replace(/\r\n/g, '\n').split('\n');
}

export interface Expected {
  openingBalance: number;
  closingBalance: number;
  transactions: { date: string; amount: number }[];
}

export function expected(name: string): Expected {
  return JSON.parse(readFileSync(new URL(`${name}.expected.json`, samples), 'utf8'));
}
