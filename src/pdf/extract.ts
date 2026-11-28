import * as pdfjs from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { pageToLines, type PositionedText } from '../core/layout';

// The worker is bundled with the app and served from the same origin:
// the PDF never leaves the browser.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Extracts layout text from a PDF: one string per visual line, pages separated by a blank line. */
export async function pdfToLines(data: ArrayBuffer): Promise<string[]> {
  const task = pdfjs.getDocument({ data });
  try {
    const doc = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: PositionedText[] = content.items
        .filter((i): i is TextItem => 'str' in i)
        .map((i) => {
          const [, , c, d, e, f] = i.transform as number[];
          return { str: i.str, x: e!, y: f!, width: i.width, height: i.height || Math.hypot(c!, d!) };
        });
      lines.push(...pageToLines(items), '');
    }
    if (lines.every((l) => l.trim() === '')) {
      throw new Error('This PDF has no text layer (it is probably a scan). Text-based statements only.');
    }
    return lines;
  } finally {
    await task.destroy();
  }
}
