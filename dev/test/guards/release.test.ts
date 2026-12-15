// Lançamento (docs/06, seção 8; docs/10, seção 11): a pasta publicada não leva teste, tipo gerado, fornecedor de teste nem chave de teste.
import { expect, test } from 'vitest';
import { cpSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRelease, checkRelease, releaseBlockers } from '../../scripts/release';

test('enquanto o fornecedor for o de teste, o lançamento recusa e diz por quê', () => {
  expect(releaseBlockers()).toContain('o fornecedor em uso é o de teste (D6: escolher a plataforma e escrever o adaptador de verdade)');
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  const r = buildRelease({ out, dryRun: false, validate: false });
  expect(r.out).toBeNull();
  expect(existsSync(out)).toBe(false);
});

test('ensaio: só catálogo e plugin (manifesto, ganchos, código); sem testes, tsconfig nem tipos gerados', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  const r = buildRelease({ out, dryRun: true, validate: false });
  expect(r.problems).toEqual([]);
  expect(existsSync(join(out, '.claude-plugin/marketplace.json'))).toBe(true);
  expect(existsSync(join(out, 'plugins/claudin/hooks/register.ts'))).toBe(true);
  for (const gone of ['plugins/claudin/tests', 'plugins/claudin/tsconfig.json', 'plugins/claudin/.claude-plugin/types']) expect(existsSync(join(out, gone)), gone).toBe(false);
  expect(existsSync(join(out, 'NAO-PUBLICAR.txt'))).toBe(true);
});

test('a conferência de verdade acusa o fornecedor de teste, a chave de teste e o que não devia ir junto', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  buildRelease({ out, dryRun: true, validate: false });
  writeFileSync(join(out, 'plugins/claudin/tsconfig.json'), '{}');
  cpSync(join(out, 'plugins/claudin/src/license/product.ts'), join(out, 'plugins/claudin/package.json'));
  const problems = checkRelease(out, false, false);
  expect(problems).toEqual(expect.arrayContaining([
    'fornecedor de teste em src/license/providers/stub.ts',
    'chave de teste em plugins/claudin/src/license/providers/stub.ts',
    'não devia ir junto: plugins/claudin/package.json',
    'não devia ir junto: plugins/claudin/tsconfig.json',
  ]));
});
