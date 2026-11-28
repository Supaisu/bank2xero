import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const legacy = (f: string) => fileURLToPath(new URL(`node_modules/pdfjs-dist/legacy/build/${f}`, import.meta.url));

export default defineConfig({
  test: {
    // pdf.js asks for its legacy build under Node. The browser app keeps the modern build.
    alias: [
      { find: /^pdfjs-dist$/, replacement: legacy('pdf.mjs') },
      { find: /^pdfjs-dist\/build\/pdf\.worker\.min\.mjs\?url$/, replacement: fileURLToPath(new URL('tests/worker-url.ts', import.meta.url)) },
    ],
  },
});
