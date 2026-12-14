// Apoio dos testes: históricos sintéticos em pasta temporária e o substituto em Node.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FIXTURES, FIXTURE_NOW, writeFixture } from '../../scripts/gen-fixtures';
import { runNode } from '../../node-host/run';
import type { NodeRunOptions } from '../../node-host/run';

export const NOW = FIXTURE_NOW;
export const BRT = -180;

export function fixtureHome(name: string): string {
  const root = mkdtempSync(join(tmpdir(), 'claudin-fx-'));
  const make = FIXTURES[name];
  if (!make) throw new Error(`histórico desconhecido: ${name}`);
  return writeFixture(name, make(), root);
}

export async function runFixture(name: string, extra: Partial<NodeRunOptions> = {}) {
  const home = fixtureHome(name);
  const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, ...extra });
  return { ...r, home };
}
