// Golden tests (docs/07, section 4): the JSON bundle with keys in a fixed order, the chat summary and the
// full text of each triggered action. Updating a golden file is a deliberate decision: `npm test -- -u` only
// after reading the diff line by line, and never in the same commit as a calculation change.
// The `ai-prompts` history and the requests to the model come in M8.
import { describe, expect, test } from 'vitest';
import { NOW, BRT } from '../unit/helpers';
import { FIXTURES, writeFixture } from '../../scripts/gen-fixtures';
import { runNode } from '../../node-host/run';
import { messagesFor } from '../../../plugins/claudin/src/report/messages/index';
import { actionText } from '../../../plugins/claudin/src/report/text';

/** JSON with keys in alphabetical order, the product version and the temporary home replaced by fixed markers. */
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
  describe(`golden: ${name}`, async () => {
    // Home with a fixed path, the same on every machine: each project's identifier is a hash of the folder
    // path and goes into the bundle, so a path under the system temp folder would change it from one machine to another.
    const home = writeFixture(name, FIXTURES[name]!(), '/tmp/claudin-golden');
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    test('data bundle', async () => {
      await expect(stableJson(r.bundle, home)).toMatchFileSnapshot(`./${name}.bundle.json`);
    });
    test('chat summary', async () => {
      await expect(r.text.split(home).join('<HOME>') + '\n').toMatchFileSnapshot(`./${name}.summary.txt`);
    });
    test('text of each triggered action, in both languages', async () => {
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
