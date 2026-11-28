import type { Transaction } from '../core/types';

/** "If payee, description or reference contains <keyword>, set category to <category>." */
export interface Rule {
  id: string;
  /** Case-insensitive text to look for, or a regular expression written as /pattern/flags. */
  keyword: string;
  category: string;
}

export const RULES_KEY = 'bank2xero.rules.v1';

export const DEFAULT_RULES: Rule[] = [
  { id: 'd1', keyword: 'HMRC', category: 'Taxes' },
  { id: 'd2', keyword: 'Amazon Web Services', category: 'Software & Subscriptions' },
  { id: 'd3', keyword: '/\\b(?:tfl|uber|trainline)\\b/i', category: 'Travel' },
  { id: 'd4', keyword: '/\\b(?:british gas|octopus energy|thames water)\\b/i', category: 'Utilities' },
  { id: 'd5', keyword: 'INTEREST', category: 'Interest Income' },
];

/** Builds a matcher for a rule's keyword. Bad regexes never match instead of throwing. */
export function compileKeyword(keyword: string): (text: string) => boolean {
  const re = /^\/(.+)\/([a-z]*)$/.exec(keyword.trim());
  if (re) {
    try {
      const r = new RegExp(re[1]!, re[2]!.replace('g', ''));
      return (t) => r.test(t);
    } catch {
      return () => false;
    }
  }
  const k = keyword.trim().toLowerCase();
  return k ? (t) => t.toLowerCase().includes(k) : () => false;
}

/** Returns the category of the first matching rule, if any. */
export function categorise(tx: Pick<Transaction, 'payee' | 'description' | 'reference'>, rules: Rule[]): string | undefined {
  const text = `${tx.payee}\n${tx.description}\n${tx.reference}`;
  return rules.find((r) => r.category.trim() && compileKeyword(r.keyword)(text))?.category.trim();
}

export function loadRules(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): Rule[] {
  try {
    const raw = storage?.getItem(RULES_KEY);
    if (!raw) return DEFAULT_RULES.map((r) => ({ ...r }));
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('not an array');
    return parsed
      .filter((r): r is Rule => typeof r?.keyword === 'string' && typeof r?.category === 'string')
      .map((r, i) => ({ id: String(r.id ?? `r${i}`), keyword: r.keyword, category: r.category }));
  } catch {
    return DEFAULT_RULES.map((r) => ({ ...r }));
  }
}

export function saveRules(rules: Rule[], storage: Pick<Storage, 'setItem'> | undefined = safeStorage()): void {
  try {
    storage?.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // Storage full or blocked (private mode): rules just won't persist.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
