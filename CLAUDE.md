# bank2xero

Client-side web app that converts UK bank statement PDFs into Xero-ready CSVs
(QuickBooks Online as a second format).

## Goals and hard constraints

- **No backend, ever.** All processing happens in the browser. Privacy is the
  selling point: no network calls with statement data, no analytics, no
  third-party CDNs at runtime. The pdf.js worker is bundled and served from
  the same origin.
- Stack: Vite + vanilla TypeScript, pdf.js (`pdfjs-dist`), Vitest. No UI framework.
- Output fields per transaction: Date (ISO internally, dd/mm/yyyy on export),
  Amount (signed: money in +, money out −), Payee, Description, Reference,
  optional Category.
- Keyword→category rules are user-editable and saved in `localStorage`
  (`bank2xero.rules.v1`). Hand edits in the preview table win over rules.
- Every parser has unit tests driven by a sample in `/samples`.
- Commit after each working step.

## Layout

- `src/core/` — types, money/date parsing, `layout.ts` (pdf.js items → layout text)
- `src/pdf/extract.ts` — the only file that touches pdf.js
- `src/parsers/` — `table.ts` engine, one file per bank, `index.ts` registry + `detectBank`
- `src/rules/`, `src/export/` — category rules and CSV formats
- `samples/*.txt` + `*.expected.json` — **synthetic** statements made by
  `scripts/make-samples.mjs`. No real statement data in the repo; real PDFs go
  in `samples/private/` (gitignored).
- `tests/` — Vitest. `pdf.test.ts` runs `samples/pdf/*.pdf` (made by
  `scripts/make-sample-pdfs.mjs`) through pdf.js end to end; `vitest.config.ts`
  aliases pdf.js to its legacy build for Node.
- `README.md` holds the user-facing "Adding a new bank" guide. Keep it in sync
  with `TableConfig`.

## Parser conventions

- Parsers never see PDFs. They take **layout text**: `string[]`, one string per
  visual line, with columns lined up by spaces (like `pdftotext -layout`). This
  keeps them pure and testable from `.txt` samples.
- Interface: `StatementParser { id, name, detect(lines) → 0..1, parse(lines) → ParseResult }`
  (`src/core/types.ts`). Register new parsers in `src/parsers/index.ts`.
- `detect` uses `scoreMarkers` with bank name plus header markers. A sample must
  score ≥ 0.5 for its own parser only (a test enforces this).
- Prefer a `TableConfig` for `parseTable` over hand-written parsing. Bank-specific
  logic belongs in `enrich` (payee/reference splitting), type codes, and
  ignore/endTable patterns.
- Amount direction comes from **column position** (the token's right edge
  nearest a header label), never from guessing. The engine then reconciles
  against printed balances. A mismatch becomes a warning, not a silent fix.
- `multiline: 'after'` when the amount is on the first line of a transaction
  (Barclays, Monzo); `'before'` when it is on the last (HSBC).
- Parsers return warnings rather than throwing for bad rows.
- Each parser needs a sample + expected JSON and a `describe` block in
  `tests/parsers.test.ts` covering detection, dates/amounts, balances (no
  warnings), and payee/reference splitting.

## Known limitations

- Without a printed opening balance, the first row can't be balance-checked.
- Dates without a year use the first 20xx year in the statement, then roll
  over Dec→Jan.
- Scanned (image-only) PDFs aren't supported (no OCR).

## Commands

- `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`
- `node scripts/make-samples.mjs` regenerates the samples
- On Windows PowerShell, commit with `git commit -F <file>`: messages containing
  double quotes get mangled when passed with `-m`.
