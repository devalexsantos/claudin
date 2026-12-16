// Daily record (docs/02, section 10; docs/05, section 6). Pure: builds the days, decides which close,
// joins with the ones already written and compares the before and after of an action. Only numbers and project ids.
import type { Session, TokenCounts } from '../model/types';
import type { TimeWindow } from '../model/window';
import { dayRangeWindow, localDayOf } from '../model/window';
import type { Assembled } from '../parse/assemble';
import { sessionsIn } from '../parse/assemble';
import type { HighImpactKind, SafetyMetrics } from '../metrics/safety';
import { safetyOf } from '../metrics/safety';
import { spendMetrics } from '../metrics/spend';
import { baseContextOf, spendDetails } from '../metrics/spend-details';
import { performanceOf } from '../metrics/performance';
import { projectIdOf } from '../metrics/insights';
import { sessionsByGroup } from '../metrics/projects';
import type { ProjectGroup } from './projects';
import type { ProjectScan } from '../io/project-scan';
import { deliveryStats, groupDeliveries } from '../project/deliveries';
import { emptyPart } from '../model/safety';
import type { PermissionRule } from '../model/safety';
import type { ClaudeStatsDay, PlanLimits } from '../model/claude-own';
import { callCost } from '../pricing/cost';
import type { IndicatorId } from '../scale/actions/catalog';
import { THRESHOLDS_VERSION } from '../scale/thresholds';

export const MAX_DAYS = 400;
/** A day 2 days old or more, with a complete read, closes and is no longer recomputed. */
export const CLOSE_AFTER_DAYS = 2;

export interface DayProject {
  projectId: string;
  calls: number;
  sessions: number;
  costUsd: number | null;
  tokens: TokenCounts;
  byModel: { model: string; calls: number; costUsd: number | null }[];
  longContextCostUsd: number | null;
  rereadExtraCostUsd: number | null;
  helperCostUsd: number | null;
  activeMinutes: number | null;
  waitingMinutes: number | null;
  userPrompts: number;
  deliveries: number;
  reworks: number;
  publishes: number;
  publishesWithoutCheck: number;
  highImpact: { kind: HighImpactKind; count: number; inUnattendedMode: number }[];
  sensitiveFileEdits: number;
  toolResults: number;
  toolFailures: number | null;
}

export interface DaySnapshot {
  guards: number;
  broadRules: number;
  thirdPartyExtensions: number;
  envFilesTracked: number;
  secretsLikely: number;
  thresholdsVersion: number;
}

export interface DayRecord {
  schemaVersion: 1;
  day: string;
  closed: boolean;
  origin: 'measured' | 'claude-stats';
  claudeStats: { messages: number; sessions: number; toolCalls: number } | null;
  byProject: DayProject[];
  sessionsStarted: number;
  startingWeightMedian: number | null;
  sessionsByMode: Record<string, number>;
  overlappingPublishes: number;
  snapshot: DaySnapshot | null;
  planLimits: PlanLimits | null;
  /** Version of the scale that rated the day. */
  thresholdsVersion: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const costSum = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x === null) ? null : round2(xs.reduce<number>((a, x) => a + (x ?? 0), 0)));

function projectDay(id: string, sessions: Session[], w: TimeWindow, offsetAt: (at: number) => number, scan: ProjectScan | undefined, rules: readonly PermissionRule[]): DayProject {
  const calls = sessions.flatMap((s) => s.calls).sort((a, b) => a.at - b.at);
  const spend = spendMetrics(calls, w, offsetAt);
  const priced = spend.costUsd.total !== null;
  const details = spendDetails(sessions, priced);
  const perf = performanceOf(sessions, w, offsetAt, priced);
  const safety = safetyOf(sessions, emptyPart(), rules);
  const costOf = (list: typeof calls) => costSum(list.map((c) => callCost(c)?.total ?? null));
  const waiting = perf.metrics.split === null ? null : perf.metrics.toolMinutesByActivity.filter((x) => x.activity === 'wait' || x.activity === 'test-build').reduce((a, x) => a + x.minutes, 0);
  const judged = calls.flatMap((c) => c.toolUses).filter((t) => t.startedAt >= w.from && t.startedAt < w.to);
  const stats = scan?.hasGit ? deliveryStats(groupDeliveries(scan.commits), w.from, w.to) : { deliveries: perf.insights.publishes.events, rework: 0 };
  return {
    projectId: id,
    calls: calls.length,
    sessions: sessions.length,
    costUsd: spend.costUsd.total === null ? null : round2(spend.costUsd.total),
    tokens: { input: spend.tokens.input, cacheWrite5m: spend.tokens.cacheWrite5m, cacheWrite1h: spend.tokens.cacheWrite1h, cacheRead: spend.tokens.cacheRead, output: spend.tokens.output },
    byModel: spend.byModel.map((m) => ({ model: m.model, calls: m.calls, costUsd: m.costUsd === null ? null : round2(m.costUsd) })),
    longContextCostUsd: priced ? costOf(calls.filter((c) => c.contextTokens > 150_000)) : null,
    rereadExtraCostUsd: details.coldResumes.extraCostUsd === null ? null : round2(details.coldResumes.extraCostUsd),
    helperCostUsd: priced ? costOf(calls.filter((c) => c.isSubagent)) : null,
    activeMinutes: perf.metrics.activeMinutes,
    waitingMinutes: waiting === null ? null : Math.round(waiting * 10) / 10,
    userPrompts: sessions.reduce((a, s) => a + s.timeline.filter((e) => e.kind === 'user-prompt' && e.at >= w.from && e.at < w.to).length, 0),
    deliveries: stats.deliveries,
    reworks: stats.rework,
    publishes: perf.insights.publishes.events,
    publishesWithoutCheck: perf.insights.publishes.withoutCheck,
    highImpact: safety.insights.highImpact.byKind.map((k) => ({ kind: k.kind, count: k.count, inUnattendedMode: k.inUnattendedMode })),
    sensitiveFileEdits: safety.insights.sensitiveFiles.total,
    toolResults: judged.length,
    toolFailures: judged.some((t) => t.failed !== null) ? judged.filter((t) => t.failed === true).length : null,
  };
}

export interface DaysInput {
  all: Assembled;
  /** Local days to measure (those that still have history and are not closed). */
  days: readonly string[];
  offsetAt: (at: number) => number;
  groups: readonly ProjectGroup[];
  scans: ReadonlyMap<string, ProjectScan>;
  rules: readonly PermissionRule[];
  today: string;
  syncComplete: boolean;
}

/** Measures each requested day. Today gets the settings snapshot (`snapshot`) and the plan limit. */
export function measureDays(i: DaysInput, snapshot: Omit<DaySnapshot, 'thresholdsVersion'> | null, planLimits: PlanLimits | null): DayRecord[] {
  const out: DayRecord[] = [];
  const dayOf = (at: number) => localDayOf(at, i.offsetAt);
  for (const day of i.days) {
    const w = dayRangeWindow(day, day, i.offsetAt);
    if (!w) continue;
    const sessions = sessionsIn(i.all, w, null, dayOf);
    if (sessions.length === 0 && day !== i.today) continue;
    const byGroup = sessionsByGroup(sessions, i.groups);
    const grouped = new Set([...byGroup.values()].flat().map((s) => s.id));
    const loose = new Map<string, Session[]>();
    for (const s of sessions) {
      if (grouped.has(s.id)) continue;
      const id = projectIdOf(s.projectPath);
      loose.set(id, [...(loose.get(id) ?? []), s]);
    }
    const byProject = [...[...byGroup].map(([id, list]) => projectDay(id, list, w, i.offsetAt, i.scans.get(id), i.rules)), ...[...loose].map(([id, list]) => projectDay(id, list, w, i.offsetAt, undefined, i.rules))]
      .sort((a, b) => (a.projectId < b.projectId ? -1 : 1));
    const perf = performanceOf(sessions, w, i.offsetAt, false);
    const modes = safetyOf(sessions, emptyPart(), i.rules).metrics.permissionModes;
    const age = Math.round((Date.parse(`${i.today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
    out.push({
      schemaVersion: 1,
      day,
      closed: i.syncComplete && age >= CLOSE_AFTER_DAYS,
      origin: 'measured',
      claudeStats: null,
      byProject,
      sessionsStarted: sessions.filter((s) => s.startedInWindow).length,
      startingWeightMedian: baseContextOf(sessions).summary.medianTokens,
      sessionsByMode: modes,
      overlappingPublishes: perf.insights.publishes.overlapping,
      snapshot: day === i.today && snapshot ? { ...snapshot, thresholdsVersion: THRESHOLDS_VERSION } : null,
      planLimits: day === i.today ? planLimits : null,
      thresholdsVersion: THRESHOLDS_VERSION,
    });
  }
  return out;
}

export function statsDayRecord(d: ClaudeStatsDay): DayRecord {
  return {
    schemaVersion: 1, day: d.date, closed: true, origin: 'claude-stats',
    claudeStats: { messages: d.messages, sessions: d.sessions, toolCalls: d.toolCalls },
    byProject: [], sessionsStarted: 0, startingWeightMedian: null, sessionsByMode: {}, overlappingPublishes: 0,
    snapshot: null, planLimits: null, thresholdsVersion: THRESHOLDS_VERSION,
  };
}

/**
 * Joins what was written with what was measured now. A closed day is never replaced; a measured day replaces
 * an open one; a Claude day only goes where there is nothing. On today, an empty limit reading does not erase the previous one.
 */
export function mergeDays(stored: readonly DayRecord[], measured: readonly DayRecord[], stats: readonly DayRecord[]): DayRecord[] {
  const m = new Map<string, DayRecord>();
  for (const d of stored) m.set(d.day, d);
  for (const d of measured) {
    const old = m.get(d.day);
    if (old?.closed) continue;
    const keep = old?.origin === 'measured' ? old : null;
    m.set(d.day, { ...d, planLimits: d.planLimits ?? keep?.planLimits ?? null, snapshot: d.snapshot ?? keep?.snapshot ?? null });
  }
  for (const d of stats) if (!m.has(d.day)) m.set(d.day, d);
  return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-MAX_DAYS);
}

/** Record read from disk: shape checked on the surface; whatever does not match is discarded. */
export function parseDayRecord(raw: unknown): DayRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<DayRecord>;
  if (r.schemaVersion !== 1 || typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}(?![\s\S])/.test(r.day) || !Array.isArray(r.byProject)) return null;
  if (r.origin !== 'measured' && r.origin !== 'claude-stats') return null;
  return r as DayRecord;
}

// ---------- Before and after (docs/05, section 6) ----------

export type Comparison =
  | { state: 'early'; daysLeft: number }
  | { state: 'compared'; before: number | null; after: number | null; direction: 'better' | 'worse' | 'same' | 'unknown'; thresholdsChanged: boolean };

/** Indicators where more is better; in the others, less is better. */
const HIGHER_IS_BETTER = new Set<IndicatorId>(['guards']);

function indicatorOf(id: IndicatorId, days: readonly DayRecord[]): number | null {
  const measured = days.filter((d) => d.origin === 'measured');
  const active = measured.filter((d) => d.byProject.some((p) => p.calls > 0)).length;
  const sum = (f: (p: DayProject) => number | null): number | null => {
    let t = 0;
    for (const d of measured) for (const p of d.byProject) { const v = f(p); if (v === null) return null; t += v; }
    return t;
  };
  const ratio = (a: number | null, b: number | null) => (a === null || b === null || b <= 0 ? null : Math.round((1000 * a) / b) / 10);
  const lastSnap = <K extends keyof DaySnapshot>(k: K): number | null => {
    const s = [...measured].reverse().find((d) => d.snapshot !== null)?.snapshot;
    return s ? (s[k] as number) : null;
  };
  switch (id) {
    case 'long-context-cost-pct': return ratio(sum((p) => p.longContextCostUsd), sum((p) => p.costUsd));
    case 'reread-extra-cost-pct': return ratio(sum((p) => p.rereadExtraCostUsd), sum((p) => p.costUsd));
    case 'helper-cost-pct': return ratio(sum((p) => p.helperCostUsd), sum((p) => p.costUsd));
    case 'publishes-without-check-pct': return ratio(sum((p) => p.publishesWithoutCheck), sum((p) => p.publishes));
    case 'cost-per-active-day': { const c = sum((p) => p.costUsd); return c === null || active === 0 ? null : round2(c / active); }
    case 'waiting-minutes-per-active-day': { const c = sum((p) => p.waitingMinutes); return c === null || active === 0 ? null : Math.round((10 * c) / active) / 10; }
    case 'starting-weight': { const v = measured.map((d) => d.startingWeightMedian).filter((x): x is number => x !== null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] ?? null : null; }
    case 'overlapping-publishes': return measured.reduce((a, d) => a + d.overlappingPublishes, 0);
    case 'bypass-sessions': return measured.reduce((a, d) => a + (d.sessionsByMode['bypassPermissions'] ?? 0), 0);
    case 'guards': return lastSnap('guards');
    case 'broad-rules': return lastSnap('broadRules');
    case 'third-party-extensions': return lastSnap('thirdPartyExtensions');
    case 'env-files-tracked': return lastSnap('envFilesTracked');
    case 'secrets-likely': return lastSnap('secretsLikely');
  }
}

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Compares the 7 days before the mark with the 7 days after. Never says the action caused it. */
export function compareAround(days: readonly DayRecord[], indicator: IndicatorId, markedOn: string, today: string): Comparison {
  const elapsed = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${markedOn}T00:00:00Z`)) / 86_400_000);
  const before = days.filter((d) => d.day >= shift(markedOn, -7) && d.day < markedOn);
  const after = days.filter((d) => d.day > markedOn && d.day <= shift(markedOn, 7));
  const activeIn = (list: readonly DayRecord[]) => list.filter((d) => d.origin === 'measured' && d.byProject.some((p) => p.calls > 0)).length;
  if (elapsed < 5 || activeIn(before) < 2 || activeIn(after) < 2) return { state: 'early', daysLeft: Math.max(1, 7 - Math.max(0, elapsed)) };
  const b = indicatorOf(indicator, before);
  const a = indicatorOf(indicator, after);
  let direction: 'better' | 'worse' | 'same' | 'unknown' = 'unknown';
  if (a !== null && b !== null) {
    const base = Math.max(Math.abs(b), 1e-9);
    if (Math.abs(a - b) / base < 0.1) direction = 'same';
    else direction = (a < b) !== HIGHER_IS_BETTER.has(indicator) ? 'better' : 'worse';
  }
  const versions = new Set([...before, ...after].map((d) => d.thresholdsVersion));
  return { state: 'compared', before: b, after: a, direction, thresholdsChanged: versions.size > 1 };
}

/** For the tests and the Evolution section: today's snapshot from the safety metrics and the projects. */
export function snapshotOf(safety: SafetyMetrics, envFilesTracked: number, secretsLikely: number): Omit<DaySnapshot, 'thresholdsVersion'> {
  return { guards: safety.guards, broadRules: safety.rules.broadRules, thirdPartyExtensions: safety.thirdPartyExtensions.total, envFilesTracked, secretsLikely };
}
