// Guardas de estrutura (plan.md, Marco 0, tarefa 13; docs/02 e docs/08).
import { describe, expect, test } from 'vitest';
import { codeOnly, productSources } from './plugin-files';

const files = productSources();
const DOLLAR_ALLOWED = (rel: string) => rel === 'hooks/register.ts' || rel.startsWith('src/app/') || rel.startsWith('src/io/');
const NODE_MODULES = /\bfrom\s+['"](node:|fs['"]|path['"]|os['"]|child_process|crypto['"]|http['"]|https['"]|url['"])/;

describe('guardas do código do mod', () => {
  test('há código para conferir', () => {
    expect(files.map((f) => f.rel)).toContain('hooks/register.ts');
  });

  test('`$` só em hooks/register.ts, src/app/ e src/io/', () => {
    const bad = files.filter((f) => !DOLLAR_ALLOWED(f.rel) && /(^|[^\w$])\$\s*[.:,)]/.test(codeOnly(f.text)));
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('nenhum import do Node nem de pacote (só caminho relativo e tipos de claude-code)', () => {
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

  test('`$.model.` só em src/io/model.ts; `$.model.fork` e `from:` nunca', () => {
    const bad: string[] = [];
    for (const f of files) {
      const code = codeOnly(f.text);
      if (/\$\.model\./.test(code) && f.rel !== 'src/io/model.ts') bad.push(`${f.rel}: $.model fora de io/model.ts`);
      if (/\$\.model\.fork|\bfork\s*\(/.test(code)) bad.push(`${f.rel}: fork`);
      if (f.rel === 'src/io/model.ts' && /\bfrom\s*:/.test(code)) bad.push(`${f.rel}: from:`);
    }
    expect(bad).toEqual([]);
  });

  test('rede (`$.http.`) só em src/io/license-http.ts', () => {
    const bad = files.filter((f) => /\$\.http\./.test(codeOnly(f.text)) && f.rel !== 'src/io/license-http.ts');
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('sem setTimeout, sem enum, sem namespace, sem `const x = $.algo`', () => {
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

  test('nenhum separador de linha cru (U+2028, U+2029) no código: o analisador do mod recusa', () => {
    const bad = files.filter((f) => /[\u2028\u2029]/.test(f.text));
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  test('não há package.json nem node_modules dentro do plugin', async () => {
    const { existsSync } = await import('node:fs');
    const { PLUGIN_DIR } = await import('./plugin-files');
    expect(existsSync(`${PLUGIN_DIR}package.json`)).toBe(false);
    expect(existsSync(`${PLUGIN_DIR}node_modules`)).toBe(false);
  });
});
