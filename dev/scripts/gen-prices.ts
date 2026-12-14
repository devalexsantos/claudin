// Gera plugins/claudin/src/pricing/prices.generated.ts a partir de dev/data/prices.json.
// npm run build roda isto; o teste de guarda confere que o arquivo está em dia.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const PRICES_SOURCE = join(here, '..', 'data', 'prices.json');
export const PRICES_TARGET = join(here, '..', '..', 'plugins', 'claudin', 'src', 'pricing', 'prices.generated.ts');

interface Row {
  name: string; match: string; tier: string; input: number; output: number;
  cacheWrite5m: number; cacheWrite1h: number; cacheRead: number;
  fast?: { input: number; output: number };
  longContext?: { aboveContextTokens: number; input: number; output: number; cacheWrite5m: number; cacheWrite1h: number; cacheRead: number };
}

export function renderPrices(sourceText: string): string {
  const src = JSON.parse(sourceText) as { verifiedAt: string; providers: { anthropic: { models: Row[] } } };
  const rows = src.providers.anthropic.models.map((m) => {
    const out: Record<string, unknown> = {
      name: m.name, match: m.match, tier: m.tier,
      input: m.input, output: m.output, cacheWrite5m: m.cacheWrite5m, cacheWrite1h: m.cacheWrite1h, cacheRead: m.cacheRead,
    };
    if (m.fast) out['fast'] = { input: m.fast.input, output: m.fast.output };
    if (m.longContext) {
      const l = m.longContext;
      out['longContext'] = { aboveContextTokens: l.aboveContextTokens, input: l.input, output: l.output, cacheWrite5m: l.cacheWrite5m, cacheWrite1h: l.cacheWrite1h, cacheRead: l.cacheRead };
    }
    return out;
  });
  const body = rows.map((r) => `  ${JSON.stringify(r)},`).join('\n');
  return `// GERADO por dev/scripts/gen-prices.ts a partir de dev/data/prices.json. Não edite à mão.
import type { PriceTable } from './types';

export const PRICES: PriceTable = {
  verifiedAt: ${JSON.stringify(src.verifiedAt)},
  models: [
${body.replace(/^/gm, '  ')}
  ],
};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(PRICES_TARGET, renderPrices(readFileSync(PRICES_SOURCE, 'utf8')));
  console.log('prices.generated.ts atualizado');
}
