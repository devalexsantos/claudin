// What Claude itself already computes (docs/03, section 2). Read-only on ~/.claude; never runs /insights
// nor calls the AI. Only numbers and closed-list labels leave here (the rest stays in parse/).
import type { Host } from '../host/types';
import type { ClaudeOwnData, ClaudeStatsDay, PlanLimits } from '../model/claude-own';
import { planLimitsOf } from '../metrics/plan-limits';
import { parseStatsCache } from '../parse/claude-stats';
import { addFacet, emptyInsightsAcc, facetSessionId, insightsOf, latestReportDate } from '../parse/insights-data';
import { readJson } from './data-dir';
import { joinPath } from './paths';
import type { ProductPaths } from './paths';

/** Cap on conversations read from `/insights` (Claude itself analyzes up to 200 at a time). */
const MAX_FACETS = 2000;

export interface ClaudeOwnOptions {
  /** Only the conversations with these ids (project scope); null = all. */
  sessionIds: ReadonlySet<string> | null;
  /** First day (YYYY-MM-DD) of the history that still exists: Claude's days before it become `statsDays`. */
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

/** The plan limit right now, to check it again between batches (D38). Null when Claude Code does not say. */
export async function readPlanLimitsNow($: Host, now: number): Promise<PlanLimits | null> {
  try {
    return planLimitsOf((await $.session.usage()).rateLimits ?? [], now);
  } catch {
    return null;
  }
}

export async function readClaudeOwn($: Host, paths: ProductPaths, o: ClaudeOwnOptions): Promise<ClaudeOwnData> {
  // A4: Claude Code answers; empty in `claude -p` and without a subscription.
  let planLimits = null;
  try {
    planLimits = planLimitsOf((await $.session.usage()).rateLimits ?? [], o.now);
  } catch {
    planLimits = null;
  }

  // Organization settings: only whether some key exists. No value is read.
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

  // A6: `usage-data/facets`, closed-list fields only.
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
