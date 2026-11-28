import './style.css';
import type { Transaction } from './core/types';
import { FORMATS } from './export/formats';
import { detectBank, getParser, MIN_DETECT_SCORE, PARSERS } from './parsers';
import { pdfToLines } from './pdf/extract';
import { categorise, loadRules, saveRules } from './rules/rules';

interface Row extends Transaction {
  id: number;
  source: string;
  /** True once the user typed a category: rules no longer overwrite it. */
  manualCategory: boolean;
}

interface FileReport {
  name: string;
  bank?: string;
  count: number;
  messages: string[];
  error?: boolean;
  lines?: string[];
}

const state = {
  rows: [] as Row[],
  rules: loadRules(),
  reports: [] as FileReport[],
  nextId: 1,
};

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header>
    <h1>bank2xero</h1>
    <p class="tagline">UK bank statement PDF → Xero / QuickBooks CSV.
      <strong>Your statements never leave this browser:</strong> nothing is uploaded.</p>
  </header>

  <section class="card" id="import">
    <h2>1. Add statements</h2>
    <label class="drop" id="drop">
      <input type="file" id="file" accept="application/pdf,.pdf" multiple hidden>
      <span>Drop PDF statements here, or <u>choose files</u></span>
    </label>
    <div class="row">
      <label>Bank
        <select id="bank">
          <option value="auto">Auto-detect</option>
          ${PARSERS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
        </select>
      </label>
      <button type="button" id="clear" class="secondary">Clear all rows</button>
    </div>
    <div id="reports"></div>
  </section>

  <section class="card">
    <h2>2. Check and edit</h2>
    <p class="hint">Click any cell to edit. Money in is positive, money out negative.</p>
    <div class="table-wrap">
      <table id="tx">
        <thead><tr><th>Date</th><th class="num">Amount</th><th>Payee</th><th>Description</th><th>Reference</th><th>Category</th><th></th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <p id="empty" class="hint">No transactions yet.</p>
    <p id="totals"></p>
  </section>

  <section class="card">
    <h2>3. Category rules</h2>
    <p class="hint">If the payee, description or reference contains the keyword, the category is set.
      The first matching rule wins. Write <code>/pattern/i</code> for a regular expression. Rules are saved in this browser.</p>
    <table id="rules">
      <thead><tr><th>Keyword</th><th>Category</th><th></th></tr></thead>
      <tbody></tbody>
    </table>
    <button type="button" id="add-rule" class="secondary">Add rule</button>
  </section>

  <section class="card">
    <h2>4. Export</h2>
    <div class="row">
      <label>Format
        <select id="format">${FORMATS.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
      </label>
      <label class="check"><input type="checkbox" id="with-cat"> Include category column</label>
      <button type="button" id="export">Download CSV</button>
    </div>
  </section>
  <datalist id="categories"></datalist>
`;

const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const txBody = $<HTMLTableSectionElement>('#tx tbody');
const rulesBody = $<HTMLTableSectionElement>('#rules tbody');

// ---------------------------------------------------------------- import

const fileInput = $<HTMLInputElement>('#file');
const drop = $<HTMLLabelElement>('#drop');
fileInput.addEventListener('change', () => {
  if (fileInput.files) void importFiles([...fileInput.files]);
  fileInput.value = '';
});
drop.addEventListener('dragover', (e) => {
  e.preventDefault();
  drop.classList.add('over');
});
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('over');
  const files = [...(e.dataTransfer?.files ?? [])].filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  void importFiles(files);
});
$('#clear').addEventListener('click', () => {
  state.rows = [];
  state.reports = [];
  renderAll();
});

async function importFiles(files: File[]) {
  const choice = $<HTMLSelectElement>('#bank').value;
  for (const file of files) {
    const report: FileReport = { name: file.name, count: 0, messages: [] };
    state.reports.push(report);
    renderReports();
    try {
      const lines = await pdfToLines(await file.arrayBuffer());
      report.lines = lines;
      let parser = choice === 'auto' ? undefined : getParser(choice);
      if (!parser) {
        const best = detectBank(lines)[0];
        if (!best || best.score < MIN_DETECT_SCORE) {
          report.error = true;
          report.messages.push('Could not tell which bank this is. Pick the bank above and add the file again.');
          continue;
        }
        parser = best.parser;
      }
      const result = parser.parse(lines);
      report.bank = parser.name;
      report.count = result.transactions.length;
      report.messages.push(...result.warnings);
      if (result.transactions.length === 0) report.error = true;
      for (const t of result.transactions) {
        state.rows.push({ ...t, id: state.nextId++, source: file.name, category: categorise(t, state.rules), manualCategory: false });
      }
      state.rows.sort((a, b) => a.date.localeCompare(b.date));
    } catch (err) {
      report.error = true;
      report.messages.push(err instanceof Error ? err.message : String(err));
    } finally {
      renderAll();
    }
  }
}

function renderReports() {
  $('#reports').innerHTML = state.reports
    .map(
      (r) => `
      <div class="report ${r.error ? 'bad' : r.messages.length ? 'warn' : 'ok'}">
        <strong>${esc(r.name)}</strong>
        ${r.bank ? ` · ${esc(r.bank)} · ${r.count} transactions` : r.lines || r.error ? '' : ' · reading…'}
        ${r.messages.length ? `<ul>${r.messages.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
        ${
          r.lines
            ? `<details><summary>Show extracted text</summary><p class="hint">Use this to write a parser for a new bank (see README).</p><pre>${esc(r.lines.join('\n'))}</pre></details>`
            : ''
        }
      </div>`,
    )
    .join('');
}

// ---------------------------------------------------------------- table

const FIELDS = ['date', 'amount', 'payee', 'description', 'reference', 'category'] as const;
type Field = (typeof FIELDS)[number];

function renderTable() {
  txBody.innerHTML = state.rows
    .map(
      (r) => `<tr data-id="${r.id}" class="${r.amount < 0 ? 'out' : 'in'}">
        <td><input type="date" data-f="date" value="${r.date}" required></td>
        <td class="num"><input type="number" step="0.01" data-f="amount" value="${r.amount.toFixed(2)}" required></td>
        <td><input data-f="payee" value="${esc(r.payee)}"></td>
        <td><input data-f="description" value="${esc(r.description)}" title="${esc(r.description)}"></td>
        <td><input data-f="reference" value="${esc(r.reference)}"></td>
        <td><input data-f="category" list="categories" value="${esc(r.category ?? '')}" class="${r.manualCategory ? 'manual' : ''}"></td>
        <td><button type="button" class="icon" data-del title="Delete row" aria-label="Delete row">×</button></td>
      </tr>`,
    )
    .join('');
  $('#empty').hidden = state.rows.length > 0;
  renderTotals();
}

txBody.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  const row = rowFor(input);
  const f = input.dataset.f as Field | undefined;
  if (!row || !f) return;
  if (f === 'amount') {
    const n = Number(input.value);
    if (input.value !== '' && Number.isFinite(n)) row.amount = Math.round(n * 100) / 100;
    input.closest('tr')!.className = row.amount < 0 ? 'out' : 'in';
  } else if (f === 'date') {
    if (input.value) row.date = input.value;
  } else if (f === 'category') {
    row.category = input.value;
    row.manualCategory = input.value.trim() !== '';
    input.classList.toggle('manual', row.manualCategory);
    if (!row.manualCategory) row.category = categorise(row, state.rules);
  } else {
    row[f] = input.value;
  }
  renderTotals();
});

txBody.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('[data-del]');
  const row = btn && rowFor(btn as HTMLElement);
  if (!row) return;
  state.rows = state.rows.filter((r) => r !== row);
  renderTable();
});

function rowFor(el: HTMLElement): Row | undefined {
  const id = Number(el.closest('tr')?.dataset.id);
  return state.rows.find((r) => r.id === id);
}

function renderTotals() {
  const inn = state.rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const out = state.rows.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0);
  const uncategorised = state.rows.filter((r) => !r.category).length;
  $('#totals').textContent = state.rows.length
    ? `${state.rows.length} transactions · in £${gbp(inn)} · out £${gbp(-out)} · net £${gbp(inn + out)}` +
      (uncategorised ? ` · ${uncategorised} without a category` : '')
    : '';
  $('#categories').innerHTML = [...new Set([...state.rules.map((r) => r.category), ...state.rows.map((r) => r.category ?? '')])]
    .filter(Boolean)
    .map((c) => `<option value="${esc(c)}">`)
    .join('');
}

// ---------------------------------------------------------------- rules

function renderRules() {
  rulesBody.innerHTML = state.rules
    .map(
      (r) => `<tr data-rule="${esc(r.id)}">
        <td><input data-k="keyword" value="${esc(r.keyword)}" placeholder="e.g. Tesco"></td>
        <td><input data-k="category" list="categories" value="${esc(r.category)}" placeholder="e.g. Groceries"></td>
        <td><button type="button" class="icon" data-del-rule title="Delete rule" aria-label="Delete rule">×</button></td>
      </tr>`,
    )
    .join('');
}

rulesBody.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  const rule = state.rules.find((r) => r.id === input.closest('tr')?.dataset.rule);
  const k = input.dataset.k as 'keyword' | 'category' | undefined;
  if (!rule || !k) return;
  rule[k] = input.value;
  rulesChanged(false);
});
rulesBody.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-del-rule]')) return;
  const id = (e.target as HTMLElement).closest('tr')?.dataset.rule;
  state.rules = state.rules.filter((r) => r.id !== id);
  rulesChanged(true);
});
$('#add-rule').addEventListener('click', () => {
  state.rules.push({ id: `r${Date.now()}`, keyword: '', category: '' });
  rulesChanged(true);
  rulesBody.querySelector<HTMLInputElement>('tr:last-child input')?.focus();
});

let recategoriseTimer: number | undefined;
function rulesChanged(rerenderRules: boolean) {
  saveRules(state.rules);
  if (rerenderRules) renderRules();
  // Debounced so typing a keyword doesn't rebuild the table on every key.
  clearTimeout(recategoriseTimer);
  recategoriseTimer = window.setTimeout(() => {
    for (const r of state.rows) if (!r.manualCategory) r.category = categorise(r, state.rules);
    renderTable();
  }, 250);
}

// ---------------------------------------------------------------- export

$('#export').addEventListener('click', () => {
  if (state.rows.length === 0) return;
  const format = FORMATS.find((f) => f.id === $<HTMLSelectElement>('#format').value)!;
  const csv = format.build(state.rows, { includeCategory: $<HTMLInputElement>('#with-cat').checked });
  const first = state.rows[0]!.date;
  const last = state.rows.at(-1)!.date;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `statement-${first}-to-${last}-${format.id}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ---------------------------------------------------------------- utils

function renderAll() {
  renderReports();
  renderTable();
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function gbp(n: number): string {
  return n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

renderRules();
renderAll();
