// Development only: reference page for the visual direction (decision D3), in a build separate from the report.
import { defineConfig } from 'vite';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  base: './',
  build: { outDir: 'dist-reference', target: 'es2022', modulePreload: { polyfill: false }, rolldownOptions: { input: 'reference.html' }, reportCompressedSize: false },
});
