// Old Claude Code (docs/06, section 2): without chunked reads, the requested part comes back whole. "Atualize" (update) sentence (CL-010).
import { expect, test } from 'vitest';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW } from './helpers';
import { createHost } from '../../node-host/shim';
import { generateFull } from '../../../plugins/claudin/src/app/generate';

test('chunked read ignored: "update Claude Code" sentence, CL-010 in errors.log, no content', async () => {
  const home = fixtureHome('single');
  const dataDir = join(home, '.claudin');
  mkdirSync(dataDir, { recursive: true });
  const host = createHost({ env: { HOME: home, CLAUDIN_HOME: dataDir }, writableRoot: dataDir, now: () => NOW, log: () => undefined });
  const read = host.fs.read;
  // Like a version without `offset` and `length`: returns the whole file.
  host.fs.read = async (path) => read(path);
  const r = await generateFull(host, { args: 'global', surface: 'node', isInteractive: false, dev: { runAll: true, open: false, locale: 'pt-BR', chunkSize: 64 } });
  expect(r.text).toBe('Atualize o Claude Code: o ClaudIn precisa da versão 2.1.326 ou mais nova. Para ver a sua versão, digite /status no Claude. Nada foi alterado na sua máquina. Código: CL-010.');
  expect(readFileSync(join(dataDir, 'errors.log'), 'utf8')).toMatch(/ CL-010 OldClaudeCodeError\n?$/);
});
