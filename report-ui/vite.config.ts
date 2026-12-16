// Report interface (docs/09, section 9). The build goes to dist/ and `dev/scripts/embed-template.ts` merges it all into a
// single file, with the isolation policy computed over the exact content of the script and the style.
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
