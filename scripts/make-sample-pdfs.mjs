// Renders samples/*.txt into real (synthetic) PDFs in samples/pdf/, so the
// whole pipeline (pdf.js → layout text → parser) can be tested end to end.
// Each run of text separated by 2+ spaces becomes its own text item at its x
// position, the way bank statement PDFs place each table cell.
// Run: node scripts/make-sample-pdfs.mjs
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../samples/', import.meta.url);
const outDir = new URL('pdf/', dir);
mkdirSync(outDir, { recursive: true });

const SIZE = 8;
const CHAR_W = SIZE * 0.6; // Courier
const LEAD = 11;
const LINES_PER_PAGE = 60;

function pdfString(s) {
  let out = '';
  for (const ch of s) {
    if (ch === '(' || ch === ')' || ch === '\\') out += '\\' + ch;
    else if (ch === '£') out += '\\243'; // WinAnsiEncoding
    else if (ch.charCodeAt(0) < 128) out += ch;
    else out += '?';
  }
  return `(${out})`;
}

function contentFor(lines) {
  const ops = ['BT', `/F1 ${SIZE} Tf`];
  lines.forEach((line, i) => {
    const y = 800 - i * LEAD;
    for (const m of line.matchAll(/\S+(?: \S+)*/g)) {
      const x = 40 + m.index * CHAR_W;
      ops.push(`1 0 0 1 ${x.toFixed(2)} ${y} Tm ${pdfString(m[0])} Tj`);
    }
  });
  ops.push('ET');
  return ops.join('\n');
}

function buildPdf(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const pages = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) pages.push(lines.slice(i, i + LINES_PER_PAGE));

  const objs = []; // index 0 → object 1
  const add = (body) => objs.push(body) && objs.length;
  const catalog = add(null);
  const pagesObj = add(null);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  const kids = pages.map((p) => {
    const stream = contentFor(p);
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = objs.map((body, i) => {
    const off = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return off;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt'))) {
  writeFileSync(new URL(f.replace(/\.txt$/, '.pdf'), outDir), buildPdf(readFileSync(new URL(f, dir), 'utf8')));
}
console.log('sample PDFs written');
