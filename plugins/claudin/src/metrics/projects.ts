// Per project (docs/04: P7, G8, S8, S9, N1, N5). Pure: receives the period's conversations, the folder
// groups and what was read from each repository. No absolute path, commit subject or secret value.
import type { Session, SecretSeen } from '../model/types';
import type { TimeWindow } from '../model/window';
import type { ProjectGroup } from '../store/projects';
import type { ProjectScan, TrackedSecrets } from '../io/project-scan';
import { callCost } from '../pricing/cost';
import { deliveryStats, groupDeliveries, MIN_DELIVERIES } from '../project/deliveries';
import { PUBLISH_MERGE_MS } from './performance';

import { totalTokens } from './spend';

export interface HistorySecrets {
  likely: number;
  dismissed: number;
  byType: Record<string, number>;
}

export interface ProjectReport {
  id: string;
  /** Name of the root folder (or what the person put in projects.json). Never the path. */
  name: string;
  costUsd: number | null;
  costPct: number | null;
  calls: number;
  sessions: number;
  /** P7. Without git: deliveries from the publish events, and `reworkPct` null. */
  git: { available: boolean; deliveries: number; rework: number; reworkPct: number | null };
  /** G8 and N1: with 5 deliveries or more. */
  costPerDelivery: number | null;
  /** N1 in tokens, for people on a plan (D34). Same 5-delivery rule. */
  tokensPerDelivery: number | null;
  /** Project volume in the period, in tokens. */
  tokens: number;
  /** N5: the person's requests per delivery, with 5 deliveries or more. */
  promptsPerDelivery: number | null;
  /** S8, versioned files. Null without git. */
  secrets: Omit<TrackedSecrets, 'filesScanned' | 'filesSkipped'> | null;
  /** S8, history of the project's conversations in the period. */
  historySecrets: HistorySecrets;
  /** S9 */
  envFiles: { tracked: string[]; gitignoreCoversEnv: boolean | null };
}

export function historySecretsOf(sessions: readonly Session[]): HistorySecrets {
  const out: HistorySecrets = { likely: 0, dismissed: 0, byType: {} };
  const all: SecretSeen[] = sessions.flatMap((s) => s.secrets);
  for (const x of all) {
    if (x.likely) out.likely += 1;
    else out.dismissed += 1;
    out.byType[x.type] = (out.byType[x.type] ?? 0) + 1;
  }
  return out;
}

/** Publishes grouped as in P6 (same project, up to 30 minutes). Delivery for people without git. */
export function publishDeliveries(sessions: readonly Session[], w: TimeWindow): number {
  const times = sessions.flatMap((s) => s.calls.flatMap((c) => c.toolUses.filter((t) => t.activity === 'publish' && t.startedAt >= w.from && t.startedAt < w.to).map((t) => t.startedAt))).sort((a, b) => a - b);
  let n = 0;
  let last = -Infinity;
  for (const t of times) {
    if (t - last >= PUBLISH_MERGE_MS) n += 1;
    last = t;
  }
  return n;
}

function costOf(sessions: readonly Session[]): number | null {
  let total = 0;
  for (const s of sessions) for (const c of s.calls) {
    const cost = callCost(c);
    if (!cost) return null;
    total += cost.total;
  }
  return total;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Conversations of each project (by group id). */
export function sessionsByGroup(sessions: readonly Session[], groups: readonly ProjectGroup[]): Map<string, Session[]> {
  const groupOf = new Map<string, ProjectGroup>();
  for (const g of groups) for (const d of g.dirs) groupOf.set(d, g);
  const byGroup = new Map<string, Session[]>();
  for (const s of sessions) {
    const g = groupOf.get(s.projectPath);
    if (!g) continue;
    const list = byGroup.get(g.id) ?? [];
    list.push(s);
    byGroup.set(g.id, list);
  }
  return byGroup;
}

export function projectReports(sessions: readonly Session[], groups: readonly ProjectGroup[], scans: ReadonlyMap<string, ProjectScan>, w: TimeWindow): ProjectReport[] {
  const byGroup = sessionsByGroup(sessions, groups);
  const totalCost = costOf(sessions);
  const out: ProjectReport[] = [];
  for (const g of groups) {
    const mine = byGroup.get(g.id) ?? [];
    if (mine.length === 0) continue;
    const scan = scans.get(g.id);
    const cost = costOf(mine);
    const tokens = mine.reduce((a, s) => a + s.calls.reduce((b, c) => b + totalTokens(c.tokens), 0), 0);
    const hasGit = scan?.hasGit === true;
    const stats = hasGit ? deliveryStats(groupDeliveries(scan.commits), w.from, w.to) : { deliveries: publishDeliveries(mine, w), rework: 0, reworkPct: null };
    const prompts = mine.reduce((a, s) => a + s.timeline.filter((e) => e.kind === 'user-prompt').length, 0);
    const enough = stats.deliveries >= MIN_DELIVERIES;
    const sec = scan?.secrets ?? null;
    out.push({
      id: g.id,
      name: g.name,
      costUsd: cost === null ? null : round2(cost),
      costPct: cost === null || totalCost === null || totalCost === 0 ? null : Math.round((1000 * cost) / totalCost) / 10,
      calls: mine.reduce((a, s) => a + s.calls.length, 0),
      sessions: mine.length,
      git: { available: hasGit, deliveries: stats.deliveries, rework: stats.rework, reworkPct: hasGit ? stats.reworkPct : null },
      costPerDelivery: enough && cost !== null ? round2(cost / stats.deliveries) : null,
      tokensPerDelivery: enough ? Math.round(tokens / stats.deliveries) : null,
      tokens,
      promptsPerDelivery: enough ? Math.round((10 * prompts) / stats.deliveries) / 10 : null,
      secrets: sec ? { likely: sec.likely, dismissed: sec.dismissed, byType: sec.byType, dismissedBy: sec.dismissedBy, locations: sec.locations, truncated: sec.truncated } : null,
      historySecrets: historySecretsOf(mine),
      envFiles: scan?.envFiles ?? { tracked: [], gitignoreCoversEnv: null },
    });
  }
  return out.sort((a, b) => (b.costUsd ?? 0) - (a.costUsd ?? 0) || (a.id < b.id ? -1 : 1));
}

/** Period totals: deliveries (P7), rework and cost per delivery (G8). */
export function deliveryTotals(reports: readonly ProjectReport[], sessionsCost: number | null, sessionsTokens = 0): { deliveries: number; reworkPct: number | null; costPerDelivery: number | null; tokensPerDelivery: number | null } {
  const deliveries = reports.reduce((a, r) => a + r.git.deliveries, 0);
  const withGit = reports.filter((r) => r.git.available);
  const gitDeliveries = withGit.reduce((a, r) => a + r.git.deliveries, 0);
  const rework = withGit.reduce((a, r) => a + r.git.rework, 0);
  return {
    deliveries,
    reworkPct: gitDeliveries >= MIN_DELIVERIES ? Math.round((1000 * rework) / gitDeliveries) / 10 : null,
    costPerDelivery: deliveries >= MIN_DELIVERIES && sessionsCost !== null ? round2(sessionsCost / deliveries) : null,
    tokensPerDelivery: deliveries >= MIN_DELIVERIES ? Math.round(sessionsTokens / deliveries) : null,
  };
}
