// Só desenvolvimento: página de referência da direção visual (decisão D3), num build separado do relatório.
import { defineConfig } from 'vite';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  base: './',
  build: { outDir: 'dist-reference', target: 'es2022', modulePreload: { polyfill: false }, rolldownOptions: { input: 'reference.html' }, reportCompressedSize: false },
});
