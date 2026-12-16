// Lançamento (docs/06, seção 8; docs/15): a pasta publicada não leva teste, tipo gerado nem pacote.
import { expect, test } from 'vitest';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRelease, checkRelease, releaseBlockers } from '../../scripts/release';

test('sem LICENSE ou autor, o lançamento recusa e diz por quê; com eles, monta', () => {
  const blockers = releaseBlockers();
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  const r = buildRelease({ out, dryRun: false, validate: false });
  if (blockers.length > 0) {
    expect(r.out).toBeNull();
    expect(existsSync(out)).toBe(false);
  } else {
    expect(r.problems).toEqual([]);
  }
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

test('a conferência de verdade acusa o que não devia ir junto', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  buildRelease({ out, dryRun: true, validate: false });
  writeFileSync(join(out, 'plugins/claudin/tsconfig.json'), '{}');
  writeFileSync(join(out, 'plugins/claudin/package.json'), '{}');
  const problems = checkRelease(out, false, false);
  expect(problems).toEqual(expect.arrayContaining([
    'não devia ir junto: plugins/claudin/package.json',
    'não devia ir junto: plugins/claudin/tsconfig.json',
  ]));
});
