// Report interface (docs/09, section 9). The build goes to dist/ and `dev/scripts/embed-template.ts` merges it all into a
// single file, with the isolation policy computed over the exact content of the script and the style.
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { PAGE_DROPS } from './page-catalog';

/** Removes the texts in PAGE_DROPS from `messages/en.ts` and `messages/pt-BR.ts` when they go into the page, and nothing else. */
function pageCatalog(): Plugin {
  return {
    name: 'claudin-page-catalog',
    enforce: 'pre',
    transform(code, id) {
      if (!/report\/messages\/(en|pt-BR)\.ts$/.test(id)) return null;
      const out: string[] = [];
      let skipping = false;
      for (const line of code.split('\n')) {
        const key = /^  '([^']+)':/.exec(line);
        if (key) skipping = PAGE_DROPS.test(`${key[1]}'`);
        else if (/^\S/.test(line)) skipping = false;
        if (!skipping) out.push(line);
      }
      return { code: out.join('\n'), map: null };
    },
  };
}

export default defineConfig({
  plugins: [pageCatalog()],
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
