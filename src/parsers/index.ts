import type { StatementParser } from '../core/types';
import { barclays } from './barclays';
import { hsbc } from './hsbc';
import { monzo } from './monzo';
import { starling } from './starling';

/** Every supported bank. To add one, write a parser and list it here. */
export const PARSERS: StatementParser[] = [barclays, hsbc, monzo, starling];

export function getParser(id: string): StatementParser | undefined {
  return PARSERS.find((p) => p.id === id);
}

/** Below this score we don't trust auto-detection and ask the user to pick. */
export const MIN_DETECT_SCORE = 0.5;

/** Ranks parsers by how well they recognise the statement, best first. */
export function detectBank(lines: string[]): { parser: StatementParser; score: number }[] {
  return PARSERS.map((parser) => ({ parser, score: parser.detect(lines) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}
