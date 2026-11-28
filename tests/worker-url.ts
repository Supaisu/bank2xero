// Stand-in for the `?url` worker import under Vitest: a file:// URL to the legacy worker.
export default new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).href;
