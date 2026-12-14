// Testes dourados (docs/07, seção 4): o pacote em JSON com chaves em ordem fixa, o resumo da conversa e o
// texto completo de cada ação disparada. Atualizar um dourado é decisão consciente: `npm test -- -u` só
// depois de ler a diferença linha a linha, e nunca no mesmo commit de uma mudança de cálculo.
// O histórico `ai-prompts` e os pedidos ao modelo entram no Marco 8.
import { describe, expect, test } from 'vitest';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NOW, BRT } from '../unit/helpers';
import { FIXTURES, writeFixture } from '../../scripts/gen-fixtures';
import { runNode } from '../../node-host/run';
import { messagesFor } from '../../../plugins/claudin/src/report/messages/index';
import { actionText } from '../../../plugins/claudin/src/report/text';

/** JSON com as chaves em ordem alfabética, a versão do produto e a casa temporária trocadas por marcas fixas. */
export function stableJson(value: unknown, home: string): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (typeof v !== 'object' || v === null) return v;
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]));
  };
  const text = JSON.stringify(sort(value), null, 2);
  return text.split(home).join('<HOME>').replace(/"version": "[^"]*"/, '"version": "<VERSION>"') + '\n';
}

for (const name of ['single', 'unsafe', 'high-impact', 'empty']) {
  describe(`dourado: ${name}`, async () => {
    // Casa de caminho fixo: o identificador de cada projeto sai do caminho da pasta e entra no pacote.
    const home = writeFixture(name, FIXTURES[name]!(), join(tmpdir(), 'claudin-golden'));
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    test('pacote de dados', async () => {
      await expect(stableJson(r.bundle, home)).toMatchFileSnapshot(`./${name}.bundle.json`);
    });
    test('resumo da conversa', async () => {
      await expect(r.text.split(home).join('<HOME>') + '\n').toMatchFileSnapshot(`./${name}.summary.txt`);
    });
    test('texto de cada ação disparada, nos dois idiomas', async () => {
      const out: string[] = [];
      for (const p of r.bundle?.periods ?? []) {
        for (const locale of ['pt-BR', 'en'] as const) {
          const M = messagesFor(locale);
          for (const a of p.actions) out.push(`=== ${p.id} · ${locale} · ${a.id}\n${actionText(M, locale, a)}\n`);
        }
      }
      await expect(out.join('\n') || '(nenhuma ação)\n').toMatchFileSnapshot(`./${name}.actions.txt`);
    });
  });
}
