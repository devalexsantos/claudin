// docs/09, seção 9.5: um ReportBundle por estado, para desenvolver e testar a interface sem medir nada.
// Tudo sintético: os históricos de gen-fixtures.ts, rodados pelo substituto em Node, com o modelo de mentira.
// Alguns estados (análises em andamento, leitura incompleta, formato novo) são o pacote real com um campo trocado.
//
//   npx tsx scripts/gen-ui-fixtures.ts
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
/** Limite do plano como o Claude Code devolve: semana em 62%, projeção acima de 80%. */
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
  if (!r.bundle) throw new Error(`sem pacote: ${fixture}`);
  // Sem caminho da máquina de quem gerou.
  return JSON.parse(JSON.stringify(r.bundle).split(home).join('/home/exemplo')) as ReportBundle;
}

export async function uiFixtures(): Promise<Record<string, ReportBundle>> {
  const full = await bundleOf('ai-prompts', { ai: 'granted', plan: true, side: true });
  const usage = await bundleOf('ai-prompts', { ai: 'granted', side: true });
  const running: ReportBundle = { ...full, ai: { ...full.ai, state: 'running', analyses: full.ai.analyses.map((a) => (a.id === 'i1' ? { ...a, state: 'pending', headline: null, body: null } : a)) } };
  const syncing: ReportBundle = { ...full, diagnostics: { ...full.diagnostics, syncIncomplete: true } };
  // Estados especiais (docs/05, seção 8) que só dependem da leitura: derivados do pacote completo.
  const reading: ReportBundle = {
    ...usage,
    diagnostics: { ...usage.diagnostics, filesRead: 40, filesSkipped: 5, invalidLines: 3 },
    periods: usage.periods.map((p) => ({ ...p, spend: { ...p.spend, byModel: [...p.spend.byModel, { model: 'claude-futuro-9', tier: 'unknown', calls: 2, tokens: 3000, costUsd: null }] } })),
  };
  // Economia de tokens (D36): nenhum histórico de teste chega a 5% de economia possível. Derivado do completo: uma
  // ação de uso com economia estimada na frente; a economia é recalculada pela mesma função do núcleo.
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
    projects: await bundleOf('projects', { plan: true }),
    anonymous: await bundleOf('ai-prompts', { ai: 'granted', plan: true, extra: { args: 'anon' } }),
    'ai-running': running,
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
