/** One normalised bank transaction. */
export interface Transaction {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** Signed amount in pounds: money in is positive, money out is negative. */
  amount: number;
  payee: string;
  description: string;
  reference: string;
  /** Filled by keyword rules or by hand in the preview table. */
  category?: string;
}

export interface ParseResult {
  bankId: string;
  transactions: Transaction[];
  /** Non-fatal problems: balance mismatches, rows without dates, etc. */
  warnings: string[];
  openingBalance?: number;
  closingBalance?: number;
}

/**
 * A parser for one bank's statement layout.
 *
 * Parsers receive "layout text": one string per visual line of the PDF, with
 * spaces inserted so that text sitting in the same column lines up vertically
 * (much like `pdftotext -layout`). See src/core/layout.ts.
 */
export interface StatementParser {
  /** Stable identifier, e.g. "hsbc". */
  id: string;
  /** Human name shown in the UI, e.g. "HSBC UK". */
  name: string;
  /**
   * How confident this parser is that the lines belong to its bank: 0 means
   * "not mine", 1 means "definitely mine". Used for auto-detection.
   */
  detect(lines: string[]): number;
  parse(lines: string[]): ParseResult;
}
