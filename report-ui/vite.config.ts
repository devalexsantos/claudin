// Interface do relatório (docs/09, seção 9). O build sai em dist/ e `dev/scripts/embed-template.ts` junta tudo num
// arquivo só, com a política de isolamento calculada sobre o conteúdo exato do script e do estilo.
import { defineConfig } from 'vite';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    reportCompressedSize: false,
  },
  server: { fs: { allow: ['..'] } },
});
