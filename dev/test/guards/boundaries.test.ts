// Structure guards (docs/ROADMAP.md, M0, task 13; docs/02 and docs/08).
import { describe, expect, test } from 'vitest';
import { codeOnly, productSources } from './plugin-files';

const files = productSources();
const DOLLAR_ALLOWED = (rel: string) => rel === 'hooks/register.ts' || rel.startsWith('src/app/') || rel.startsWith('src/io/');
const NODE_MODULES = /\bfrom\s+['"](node:|fs['"]|path['"]|os['"]|child_process|crypto['"]|http['"]|https['"]|url['"])/;

describe('mod code guards', () => {
  test('there is code to check', () => {
    expect(files.map((f) => f.rel)).toContain('hooks/register.ts');
  });

  test('`$` only in hooks/register.ts, src/app/ and src/io/', () => {
    const bad = files.filter((f) => !DOLLAR_ALLOWED(f.rel) && /(^|[^\w$])\$\s*[.:,)]/.test(codeOnly(f.text)));
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('no Node or package imports (only relative paths and claude-code types)', () => {
    const bad: string[] = [];
    for (const f of files) {
      for (const m of f.text.matchAll(/^\s*import\s+(type\s+)?[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
        const isType = Boolean(m[1]);
        const spec = m[2] ?? '';
        if (spec.startsWith('./') || spec.startsWith('../')) continue;
        if (isType && spec === 'claude-code') continue;
        bad.push(`${f.rel}: ${spec}`);
      }
      if (NODE_MODULES.test(f.text) || /\brequire\s*\(/.test(codeOnly(f.text))) bad.push(`${f.rel}: Node`);
    }
    expect(bad).toEqual([]);
  });

  test('`$.model.` only in src/io/model.ts; `$.model.fork` and `from:` never', () => {
    const bad: string[] = [];
    for (const f of files) {
      const code = codeOnly(f.text);
      if (/\$\.model\./.test(code) && f.rel !== 'src/io/model.ts') bad.push(`${f.rel}: $.model fora de io/model.ts`);
      if (/\$\.model\.fork|\bfork\s*\(/.test(code)) bad.push(`${f.rel}: fork`);
      if (f.rel === 'src/io/model.ts' && /\bfrom\s*:/.test(code)) bad.push(`${f.rel}: from:`);
    }
    expect(bad).toEqual([]);
  });

  test('no network: `$.http.` nowhere', () => {
    const bad = files.filter((f) => /\$\.http\./.test(codeOnly(f.text)));
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('no setTimeout, no enum, no namespace, no `const x = $.something`', () => {
    const bad: string[] = [];
    for (const f of files) {
      const code = codeOnly(f.text);
      if (/\bset(Timeout|Interval)\s*\(/.test(code)) bad.push(`${f.rel}: setTimeout`);
      if (/^\s*(export\s+)?(const\s+)?enum\s/m.test(code)) bad.push(`${f.rel}: enum`);
      if (/^\s*(export\s+)?namespace\s/m.test(code)) bad.push(`${f.rel}: namespace`);
      if (/=\s*\$\s*(\.\s*[a-z]+)?\s*;/.test(code)) bad.push(`${f.rel}: alias de $`);
    }
    expect(bad).toEqual([]);
  });

  test('no raw line separator (U+2028, U+2029) in code: the mod parser rejects it', () => {
    const bad = files.filter((f) => /[\u2028\u2029]/.test(f.text));
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('no package.json or node_modules inside the plugin', async () => {
    const { existsSync } = await import('node:fs');
    const { PLUGIN_DIR } = await import('./plugin-files');
    expect(existsSync(`${PLUGIN_DIR}package.json`)).toBe(false);
    expect(existsSync(`${PLUGIN_DIR}node_modules`)).toBe(false);
  });
});
