// Arquivos gerados em dia. No Marco 0 ainda não há gerador (o relatório nasce
// no Marco 4); a guarda confere que nenhum *.generated.ts foi escrito à mão.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { PLUGIN_DIR } from './plugin-files';

function generated(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === '.claude-plugin') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) generated(p, out);
    else if (n.endsWith('.generated.ts') || n === 'version.ts') out.push(p);
  }
  return out;
}

test('arquivos gerados: nenhum ainda, até existir `npm run build`', () => {
  expect(generated(PLUGIN_DIR)).toEqual([]);
});
