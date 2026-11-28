# bank2xero

Turn UK bank statement PDFs into CSV files you can import into **Xero**
(bank statement import) or **QuickBooks Online**.

Everything runs in your browser. Your statements are never uploaded: there is
no server, and a Content-Security-Policy blocks the page from contacting any
other site.

Supported banks: **Barclays, HSBC UK, Monzo, Starling**. Adding a bank takes
one small file; see [Adding a new bank](#adding-a-new-bank).

> The bundled samples are **synthetic**. They imitate each bank's layout, but
> the parsers have not yet been checked against real statements from every
> bank. If a real statement fails, use "Show extracted text" and follow the
> steps below.

## Using it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/, host anywhere
```

1. Drop one or more PDF statements on the page. The bank is detected
   automatically; if that fails, pick it from the list and add the file again.
2. Check the preview table. Every cell is editable. Money in is positive,
   money out negative.
3. Read any warnings. After parsing, each statement is checked against the
   running balances printed on it, so a misread amount or a missed row shows up
   as a "Balance check failed" warning.
4. Edit the category rules if you want ("if the text contains *keyword*, set
   category *X*"). Rules are saved in your browser. A category you type in the
   table yourself is never overwritten by a rule.
5. Choose **Xero** or **QuickBooks** and download.

### Output formats

| Format | Columns | Notes |
| --- | --- | --- |
| Xero | `*Date, *Amount, Payee, Description, Reference, Cheque Number` | dd/mm/yyyy, signed amounts. Import in Xero via *Bank account → Import a statement*. Xero lets you map each column on import. |
| QuickBooks Online | `Date, Description, Amount` | The 3-column bank upload layout, dd/mm/yyyy. |

Tick **Include category column** to add a `Category` column. Neither
product's bank statement import codes transactions from a CSV column, so treat
it as a review aid, or map/ignore it on import.

## How it works

```
PDF ──pdf.js──▶ positioned text ──layout.ts──▶ layout text ──parser──▶ transactions ──rules──▶ CSV
```

- **Layout text.** `src/core/layout.ts` groups pdf.js text items into lines and
  pads each item to a character column based on its x position. Columns in the
  PDF therefore line up in plain text, much like `pdftotext -layout`.
- **Parsers only ever see layout text** (`string[]`), never PDFs. That keeps
  them simple and lets the tests use `.txt` samples.
- **Most parsers are configuration.** `src/parsers/table.ts` handles the usual
  layout: a header row, a date that may only appear on the first row of each
  day, descriptions over several lines, separate *paid in* / *paid out*
  columns, and a running balance. Which column an amount belongs to is decided
  by its position under the header, then cross-checked against the balances.

## Adding a new bank

1. **Get the layout text.** Run `npm run dev`, drop a statement from the bank on
   the page, and open **Show extracted text**. (It will say it couldn't detect
   the bank; that's fine.)

2. **Make an anonymised sample.** Copy the text into `samples/<bank>.txt`.
   Replace names, account numbers and payees. Keep the spacing exactly as it
   is: column positions matter. Then write `samples/<bank>.expected.json`:

   ```json
   {
     "openingBalance": 100.00,
     "closingBalance": 87.50,
     "transactions": [{ "date": "2026-03-01", "amount": -12.50 }]
   }
   ```

   Never commit a real statement. `samples/private/` is gitignored for keeping
   real files locally.

3. **Write the parser**, `src/parsers/<bank>.ts`. For a typical table:

   ```ts
   import type { StatementParser } from '../core/types';
   import { parseTable, scoreMarkers, type TableConfig } from './table';

   const config: TableConfig = {
     bankId: 'examplebank',
     // Header labels, left to right, exactly as they appear on the statement.
     columns: [
       { kind: 'date', label: /\bDate\b/ },
       { kind: 'description', label: /\bDetails\b/ },
       { kind: 'out', label: /Withdrawals/ },
       { kind: 'in', label: /Deposits/ },
       { kind: 'balance', label: /\bBalance\b/ },
     ],
     // 'after': the amount is on a transaction's first line, extra lines follow.
     // 'before': extra lines come first and the amount is on the last line.
     multiline: 'after',
     openingBalance: /Opening balance/i,
     closingBalance: /Closing balance/i,
     endTable: [/^\s*Page \d+/],      // footer lines that end a page's table
     enrich: (row) => ({               // optional: split payee / reference
       payee: row.lines[0] ?? '',
       description: row.lines.join(' '),
       reference: row.lines.slice(1).join(' '),
     }),
   };

   export const examplebank: StatementParser = {
     id: 'examplebank',
     name: 'Example Bank',
     detect: (lines) => scoreMarkers(lines, [/Example Bank plc/i, /Withdrawals.*Deposits/]),
     parse: (lines) => parseTable(lines, config),
   };
   ```

   Column kinds: `date`, `type`, `description`, `in`, `out`, `amount` (one
   signed column), `balance`. Other options: `typeCodes` (codes such as `DD`
   or `SO` at the start of the description, see `hsbc.ts`) and `ignore`
   (lines to skip). For a layout the engine can't handle, implement
   `StatementParser.parse` yourself. It only has to return `{ bankId,
   transactions, warnings }`.

4. **Register it** in `src/parsers/index.ts` by adding it to `PARSERS`.

5. **Test it.** Add a block to `tests/parsers.test.ts`:

   ```ts
   describe('Example Bank', () => {
     const r = commonChecks('examplebank', examplebank);
     it('splits payee and reference', () => {
       expect(r.transactions[0]).toMatchObject({ payee: '…', reference: '…' });
     });
   });
   ```

   `commonChecks` covers auto-detection, every date and signed amount, and the
   balance reconciliation (which must give no warnings). Add the bank's name to
   the list in the "detection" test, then run `npm test`.

6. Optional: add the sample to `tests/pdf.test.ts`, and run
   `node scripts/make-sample-pdfs.mjs` to also test it through pdf.js.

## Limitations

- Text-based PDFs only. Scanned statements have no text layer (no OCR).
- If a statement prints no opening balance (e.g. Monzo), the first row can't
  be balance-checked.
- If dates have no year, the first 20xx year in the statement is used, with a
  Dec→Jan rollover.

## Development

```sh
npm test                           # unit + end-to-end PDF tests
npm run typecheck
node scripts/make-samples.mjs      # regenerate synthetic text samples
node scripts/make-sample-pdfs.mjs  # render them as PDFs
```
