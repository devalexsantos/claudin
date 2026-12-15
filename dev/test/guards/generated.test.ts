// Arquivos gerados em dia com as fontes (docs/02, seção 4). Para atualizar: npm run build.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PRICES_SOURCE, PRICES_TARGET, renderPrices } from '../../scripts/gen-prices';
import { VERSION_TARGET, currentVersion, renderVersion } from '../../scripts/sync-version';
import { MOD_FIXTURE, MOD_PARITY, renderModFixture, renderModParity } from '../../scripts/gen-fixtures';

test('prices.generated.ts em dia com dev/data/prices.json', () => {
  expect(readFileSync(PRICES_TARGET, 'utf8')).toBe(renderPrices(readFileSync(PRICES_SOURCE, 'utf8')));
});

test('version.ts em dia com dev/package.json e com o plugin.json', () => {
  expect(readFileSync(VERSION_TARGET, 'utf8')).toBe(renderVersion(currentVersion()));
  const plugin = JSON.parse(readFileSync(new URL('../../../plugins/claudin/.claude-plugin/plugin.json', import.meta.url), 'utf8')) as { version: string };
  expect(plugin.version).toBe(currentVersion());
});

test('o histórico embutido dos testes do mod está em dia com o gerador', () => {
  expect(readFileSync(MOD_FIXTURE, 'utf8')).toBe(renderModFixture());
});

test('a paridade dos testes do mod está em dia com o substituto em Node', async () => {
  expect(readFileSync(MOD_PARITY, 'utf8')).toBe(await renderModParity());
});

test('template.generated.ts em dia com report-ui/ (docs/09, seção 9.2) e dentro do limite', async () => {
  const { uiSourceHash, TEMPLATE_MAX_BYTES } = await import('../../scripts/embed-template');
  const { TEMPLATE, TEMPLATE_SOURCE_HASH } = await import('../../../plugins/claudin/src/report/template.generated');
  expect(TEMPLATE_SOURCE_HASH, 'rode npm run build').toBe(uiSourceHash());
  expect(Buffer.byteLength(TEMPLATE, 'utf8')).toBeLessThanOrEqual(TEMPLATE_MAX_BYTES);
});
