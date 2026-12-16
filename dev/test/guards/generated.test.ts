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
