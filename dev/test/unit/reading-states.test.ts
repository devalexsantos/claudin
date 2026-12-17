// Notices that depend on reading the history (docs/05, section 8): unpriced models and calls with no model.
import { describe, expect, test } from 'vitest';
import { BRT, NOW, fixtureHome } from './helpers';
import { runNode } from '../../node-host/run';
import { readingStates } from '../../../plugins/claudin/src/report/states';
import type { ReportBundle } from '../../../plugins/claudin/src/report/bundle';

describe('cost notices', async () => {
  const base = (await runNode({ home: fixtureHome('single'), now: NOW, utcOffsetMinutes: BRT, quiet: true })).bundle!;
  const withModels = (models: string[]): ReportBundle => {
    const b = structuredClone(base);
    for (const p of b.periods) {
      p.spend.byModel = [...p.spend.byModel, ...models.map((model) => ({ model, tier: 'unknown' as const, calls: 50, tokens: 1_000, costUsd: null }))];
      p.spend.costUsd = { ...p.spend.costUsd, total: null };
    }
    return b;
  };
  const ids = (b: ReportBundle) => readingStates(b).map((h) => [h.id, h.values]);

  test('none when every model is priced', () => {
    const got = ids(base).map(([id]) => id);
    expect(got).not.toContain('state.unpriced');
    expect(got).not.toContain('state.unknownModel');
  });
  test('a model missing from the table is named, with "update"', () => {
    expect(ids(withModels(['claude-new-9']))).toContainEqual(['state.unpriced', { models: 'claude-new-9' }]);
  });
  test('"unknown" is never shown as a model name; it gets its own notice', () => {
    const got = ids(withModels(['unknown']));
    expect(got).toContainEqual(['state.unknownModel', {}]);
    expect(got.map(([id]) => id)).not.toContain('state.unpriced');
    expect(ids(withModels(['unknown', 'claude-new-9']))).toContainEqual(['state.unpriced', { models: 'claude-new-9' }]);
  });
});
