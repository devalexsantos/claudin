// O que o próprio Claude já calcula (docs/03, seção 2). Só leitura de ~/.claude; nunca roda /insights
// nem chama a IA. Sai daqui só número e rótulo de lista fechada (o resto fica em parse/).
import type { Host } from '../host/types';
import type { ClaudeOwnData, ClaudeStatsDay } from '../model/claude-own';
import { planLimitsOf } from '../metrics/plan-limits';
import { parseStatsCache } from '../parse/claude-stats';
import { addFacet, emptyInsightsAcc, facetSessionId, insightsOf, latestReportDate } from '../parse/insights-data';
import { readJson } from './data-dir';
import { joinPath } from './paths';
import type { ProductPaths } from './paths';

/** Teto de conversas lidas do `/insights` (o próprio Claude analisa até 200 por vez). */
const MAX_FACETS = 2000;

export interface ClaudeOwnOptions {
  /** Só as conversas destes ids (escopo de projeto); null = todas. */
  sessionIds: ReadonlySet<string> | null;
  /** Primeiro dia (AAAA-MM-DD) do histórico que ainda existe: os dias do Claude antes dele viram `statsDays`. */
  firstHistoryDay: string | null;
  now: number;
}

async function names($: Host, dir: string): Promise<string[]> {
  try {
    if (!(await $.fs.exists(dir))) return [];
    return (await $.fs.list(dir)).filter((e) => e.kind === 'file').map((e) => e.name);
  } catch {
    return [];
  }
}

export async function readClaudeOwn($: Host, paths: ProductPaths, o: ClaudeOwnOptions): Promise<ClaudeOwnData> {
  // A4: o Claude Code responde; vazio em `claude -p` e fora de assinatura.
  let planLimits = null;
  try {
    planLimits = planLimitsOf((await $.session.usage()).rateLimits ?? [], o.now);
  } catch {
    planLimits = null;
  }

  // Configuração da organização: só se existe alguma chave. Nenhum valor é lido.
  let managedSettings: ClaudeOwnData['managedSettings'] = null;
  try {
    const policy = await $.settings.read({ source: 'policy' });
    managedSettings = { present: typeof policy === 'object' && policy !== null && Object.keys(policy).length > 0 };
  } catch {
    managedSettings = null;
  }

  // A5: `stats-cache.json`.
  const stats = parseStatsCache(await readJson($, joinPath(paths.claudeDir, 'stats-cache.json')));
  const statsDays: ClaudeStatsDay[] = stats && o.firstHistoryDay !== null ? stats.days.filter((d) => d.date < o.firstHistoryDay!) : [];

  // A6: `usage-data/facets`, só campos de lista fechada.
  const usage = joinPath(paths.claudeDir, 'usage-data');
  const acc = emptyInsightsAcc();
  let read = 0;
  for (const name of (await names($, joinPath(usage, 'facets'))).sort()) {
    const id = facetSessionId(name);
    if (id === null || (o.sessionIds !== null && !o.sessionIds.has(id))) continue;
    if (++read > MAX_FACETS) break;
    addFacet(acc, await readJson($, joinPath(usage, 'facets', name)));
  }
  const rootNames = await names($, usage);
  const reportPath = rootNames.includes('report.html') ? joinPath(usage, 'report.html') : null;

  return {
    planLimits,
    allTime: stats?.allTime ?? null,
    statsDays,
    insights: insightsOf(acc, latestReportDate(rootNames), reportPath),
    managedSettings,
  };
}
