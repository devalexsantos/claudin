// Claude Code antigo (docs/06, seção 2): sem leitura em partes, a parte pedida volta inteira. Frase "Atualize" (CL-010).
import { expect, test } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW } from './helpers';
import { createHost } from '../../node-host/shim';
import { stubLicenseJson } from '../../node-host/run';
import { generateFull } from '../../../plugins/claudin/src/app/generate';

test('leitura em partes ignorada: "Atualize o Claude Code", CL-010 no errors.log, nada de conteúdo', async () => {
  const home = fixtureHome('single');
  const dataDir = join(home, '.claudin');
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, 'license.json'), stubLicenseJson(new Date(NOW).toISOString()));
  const host = createHost({ env: { HOME: home, CLAUDIN_HOME: dataDir }, writableRoot: dataDir, now: () => NOW, log: () => undefined });
  const read = host.fs.read;
  // Como uma versão sem `offset` e `length`: devolve o arquivo inteiro.
  host.fs.read = async (path) => read(path);
  const r = await generateFull(host, { args: 'global', surface: 'node', isInteractive: false, dev: { runAll: true, open: false, locale: 'pt-BR', chunkSize: 64 } });
  expect(r.text).toBe('Atualize o Claude Code: o ClaudIn precisa da versão 2.1.326 ou mais nova. Para ver a sua versão, digite /status no Claude. Nada foi alterado na sua máquina. Código: CL-010.');
  expect(readFileSync(join(dataDir, 'errors.log'), 'utf8')).toMatch(/ CL-010 OldClaudeCodeError\n?$/);
});
