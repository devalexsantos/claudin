// Generated files up to date with their sources (docs/02, section 4). To update: npm run build.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PRICES_SOURCE, PRICES_TARGET, renderPrices } from '../../scripts/gen-prices';
import { VERSION_TARGET, currentVersion, renderVersion } from '../../scripts/sync-version';
import { MOD_FIXTURE, MOD_PARITY, renderModFixture, renderModParity } from '../../scripts/gen-fixtures';

test('prices.generated.ts up to date with dev/data/prices.json', () => {
  expect(readFileSync(PRICES_TARGET, 'utf8')).toBe(renderPrices(readFileSync(PRICES_SOURCE, 'utf8')));
});

test('version.ts up to date with dev/package.json and plugin.json', () => {
  expect(readFileSync(VERSION_TARGET, 'utf8')).toBe(renderVersion(currentVersion()));
  const plugin = JSON.parse(readFileSync(new URL('../../../plugins/claudin/.claude-plugin/plugin.json', import.meta.url), 'utf8')) as { version: string };
  expect(plugin.version).toBe(currentVersion());
});

test('the embedded history of the mod tests is up to date with the generator', () => {
  expect(readFileSync(MOD_FIXTURE, 'utf8')).toBe(renderModFixture());
});

test('the mod test parity is up to date with the Node stand-in', async () => {
  expect(readFileSync(MOD_PARITY, 'utf8')).toBe(await renderModParity());
});

test('template.generated.ts up to date with report-ui/ (docs/09, section 9.2) and within the limit', async () => {
  const { uiSourceHash, TEMPLATE_MAX_BYTES } = await import('../../scripts/embed-template');
  const { TEMPLATE, TEMPLATE_SOURCE_HASH } = await import('../../../plugins/claudin/src/report/template.generated');
  expect(TEMPLATE_SOURCE_HASH, 'rode npm run build').toBe(uiSourceHash());
  expect(Buffer.byteLength(TEMPLATE, 'utf8')).toBeLessThanOrEqual(TEMPLATE_MAX_BYTES);
});

test('the page names none of the texts its build leaves out (docs/09, section 9.1)', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { PAGE_DROPS } = await import('../../../report-ui/page-catalog');
  const { EN } = await import('../../../plugins/claudin/src/report/messages/en');
  const root = new URL('../../../', import.meta.url).pathname;
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const f = join(d, n); if (statSync(f).isDirectory()) walk(f); else if (/\.tsx?$/.test(n)) files.push(f); } };
  walk(join(root, 'report-ui/src'));
  // Every core module the page imports, followed to the end.
  const seen = new Set<string>();
  const queue = [...files];
  while (queue.length > 0) {
    const f = queue.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const m of readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
      const base = join(f, '..', m[1] as string);
      for (const c of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (!c.includes('/messages/') && (() => { try { return statSync(c).isFile(); } catch { return false; } })()) queue.push(c);
    }
  }
  const keys = Object.keys(EN);
  const named: string[] = [];
  for (const f of seen) {
    const src = readFileSync(f, 'utf8');
    for (const k of keys) if (src.includes(`'${k}'`) || src.includes(`\`${k}\``)) named.push(k);
    // Keys built at run time: the fixed part before the first `${`.
    for (const m of src.matchAll(/[`]([a-z][\w-]*\.)[^`]*\$\{/g)) named.push(`${m[1]}x`);
  }
  expect(seen.size).toBeGreaterThan(30);
  expect(named.filter((k) => PAGE_DROPS.test(`${k}'`))).toEqual([]);
  // And the cut is real: the conversation summary never reaches the page.
  expect(PAGE_DROPS.test("summary.compare'")).toBe(true);
  expect(PAGE_DROPS.test("config.aiMonth'")).toBe(false);
});
