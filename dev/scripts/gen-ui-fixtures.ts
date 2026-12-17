// docs/09, section 9.5: one ReportBundle per state, to develop and test the interface without measuring anything.
// All synthetic: the histories from gen-fixtures.ts, run by the Node stand-in, with the fake model.
// Some states (analyses in progress, incomplete reading, new format) are the real bundle with one field swapped.
//
//   npx tsx scripts/gen-ui-fixtures.ts
import { emptyAiBundle } from '../../plugins/claudin/src/ai/types';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureHome, NOW, BRT } from '../test/unit/helpers';
import { writeAiSettings } from '../test/ai/helpers';
import { runNode } from '../node-host/run';
import type { NodeRunOptions } from '../node-host/run';
import { createFakeModel } from '../node-host/fake-model';
import { addModelCalls } from './model-calls-fixture';
import type { ReportBundle } from '../../plugins/claudin/src/report/bundle';
import { savingsOf } from '../../plugins/claudin/src/report/savings';

const OUT = fileURLToPath(new URL('../../report-ui/fixtures/', import.meta.url));
const DAY = 86_400_000;
/** Plan limit as Claude Code returns it: week at 62%, projection above 80%. */
export const PLAN = [
  { kind: 'five_hour', percentUsed: 34, resetsAt: new Date(NOW + 2 * 3_600_000).toISOString() },
  { kind: 'seven_day', percentUsed: 62, resetsAt: new Date(NOW + 2.5 * DAY).toISOString() },
];

async function bundleOf(fixture: string, o: { ai?: 'granted' | 'declined' | null; plan?: boolean; side?: boolean; locale?: 'pt-BR' | 'en'; extra?: Partial<NodeRunOptions> } = {}): Promise<ReportBundle> {
  const home = fixtureHome(fixture);
  writeAiSettings(home, { consent: o.ai ?? 'declined' }, { language: o.locale ?? 'pt-BR' });
  if (o.side) addModelCalls(home, NOW - DAY);
  const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, model: createFakeModel(), ...(o.plan ? { rateLimits: PLAN } : {}), ...(o.locale ? { locale: o.locale } : {}), ...o.extra });
  rmSync(home, { recursive: true, force: true });
  if (!r.bundle) throw new Error(`no bundle: ${fixture}`);
  // No path from the machine that generated it.
  return JSON.parse(JSON.stringify(r.bundle).split(home).join('/home/exemplo')) as ReportBundle;
}

export async function uiFixtures(): Promise<Record<string, ReportBundle>> {
  const full = await bundleOf('ai-prompts', { ai: 'granted', plan: true, side: true });
  const usage = await bundleOf('ai-prompts', { ai: 'granted', side: true });
  // D38: the loading page (the plugin writes it while the AI reads) and the report after "No, this time".
  const loading: ReportBundle = { ...full, ai: { ...emptyAiBundle('granted', 'fast', 'running'), window: { from: '2026-11-15', to: '2026-12-14' }, progress: { done: 3, total: 10, updatedAt: '2026-12-14T15:00:00.000Z' } } };
  const skipped: ReportBundle = { ...full, ai: emptyAiBundle('not-asked', 'fast', 'skipped') };
  const syncing: ReportBundle = { ...full, diagnostics: { ...full.diagnostics, syncIncomplete: true } };
  // Special states (docs/05, section 8) that depend only on reading: derived from the full bundle.
  const reading: ReportBundle = {
    ...usage,
    diagnostics: { ...usage.diagnostics, filesRead: 40, filesSkipped: 5, invalidLines: 3 },
    periods: usage.periods.map((p) => ({ ...p, spend: { ...p.spend, byModel: [...p.spend.byModel, { model: 'claude-futuro-9', tier: 'unknown', calls: 2, tokens: 3000, costUsd: null }] } })),
  };
  // Token savings (D36): no test history reaches 5% possible savings. Derived from the full bundle: a usage
  // action with estimated savings in front; savings are recalculated by the same core function.
  const savings: ReportBundle = {
    ...full,
    periods: full.periods.map((p) => {
      const actions = [{ n: 1, id: 'one-task-per-conversation', pillar: 'spend' as const, scope: 'claude-code' as const, risk: 'low' as const, gain: { kind: 'at-least' as const, pct: 32 }, values: { pct: 48, sessions: 3, tokens: 290_000 }, following: false }, ...p.actions.map((a) => ({ ...a, n: a.following ? 0 : a.n + 1 }))];
      return { ...p, actions, savings: savingsOf({ actions, days: full.days, marks: full.actionsLog, today: full.generatedAt.slice(0, 10) }) };
    }),
  };
  const first = await bundleOf('single');
  const empty: ReportBundle = { ...first, periods: [] };
  const unknown: ReportBundle = { ...first, periods: [], diagnostics: { ...first.diagnostics, filesRead: 3, unknownLineTypes: { 'tipo-novo': 12 } } };
  return {
    full,
    'full-usage': usage,
    'full-en': await bundleOf('ai-prompts', { ai: 'granted', plan: true, locale: 'en', side: true }),
    'first-run': first,
    'reading-issues': reading,
    savings,
    'no-conversations': empty,
    'unknown-format': unknown,
    'few-calls': await bundleOf('chunks'),
    syncing,
    red: await bundleOf('unsafe', { plan: true }),
    'long-history': await bundleOf('ninety-days', { plan: true }),
    // D40: the report after `/claudin compare 2026-10 2026-11`, over 90 made-up days.
    compare: await bundleOf('ninety-days', { plan: true, extra: { args: 'global compare 2026-10 2026-11' } }),
    projects: await bundleOf('projects', { plan: true }),
    anonymous: await bundleOf('ai-prompts', { ai: 'granted', plan: true, extra: { args: 'anon' } }),
    'ai-loading': loading,
    'ai-skipped': skipped,
    'ai-off': await bundleOf('ai-prompts', { ai: 'declined', plan: true }),
    'ai-blocked': await bundleOf('ai-prompts', { ai: 'granted', plan: true, extra: { model: createFakeModel({ fail: 'blocked' }) } }),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true });
  const all = await uiFixtures();
  for (const [name, b] of Object.entries(all)) {
    writeFileSync(join(OUT, `${name}.json`), JSON.stringify(b, null, 1) + '\n');
    const p = b.periods[0];
    console.log(name.padEnd(16), `calls=${p?.calls ?? 0}`, `ai=${b.ai.state}`, `billing=${b.billing.kind}`, `actions=${p?.actions.length ?? 0}`, `spend=${p?.ratings.spend.rating}`);
  }
}
