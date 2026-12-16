// Pace (docs/04, section 2): P1 to P6, and the pace insights N6, N9, N10, N13 and N17 (section 5.3).
// All experimental: the pillar only gets a rating in M7, with the scale. Below the minimum sample, null.
import type { Activity, ModelCall, Session, TimelineEvent, ToolUse } from '../model/types';
import type { TimeWindow } from '../model/window';
import { localDayOf } from '../model/window';
import { callCost } from '../pricing/cost';
import type { Interval } from '../util/intervals';
import { coveredMs, coveredMsByDay, intersectWith, minutesOf, unionOf } from '../util/intervals';
import { bandOf, pct } from './spend';
import { median } from './spend-details';
import { projectIdOf } from './insights';

const MINUTE = 60_000;
/** Gap between events that still counts as continuous work (P1, P2, N6). */
const ACTIVE_GAP_MS = 5 * MINUTE;
/** Cap on the model time of one call (P2, P3). */
const MODEL_CAP_MS = 10 * MINUTE;
/**
 * Cap for one tool (P2, P4, N10): the foreground terminal stops at 10 minutes. A longer gap is
 * waiting for permission or a conversation left open (on the Mac, 24 tools over 2 hours in 30 days).
 */
const TOOL_CAP_MS = 10 * MINUTE;
const LONG_PAUSE_MS = 60 * MINUTE;
export const PUBLISH_MERGE_MS = 30 * MINUTE;
const CHECK_LOOKBACK_MS = 60 * MINUTE;
const RETRY_WINDOW_MS = 10 * MINUTE;
const PARALLEL_BUCKET_MS = 5 * MINUTE;
const OVERLAP_PUBLISH_MS = 10 * MINUTE;
const BAND_ORDER = ['0-50k', '50-100k', '100-150k', '150-200k', '200-300k', '300k+'];
const WAITING_ACTIVITIES: readonly Activity[] = ['test-build', 'wait', 'publish', 'remote'];

export const MIN_PERF = {
  splitCoverage: 0.8,
  bandCalls: 10,
  publishesWithoutCheck: 5,
  unattendedStretches: 5,
  toolResults: 50,
  waitingActiveMinutes: 30,
  parallelSessions: 2,
  costPerHourActiveMinutes: 60,
  retryStreak: 3,
} as const;

export interface PerformanceMetrics {
  activeMinutes: number | null;
  activeMinutesByDay: { day: string; minutes: number }[];
  split: { modelMinutes: number; toolMinutes: number; userMinutes: number } | null;
  /** Tool time per activity; the scale uses 'wait' + 'test-build'. */
  toolMinutesByActivity: { activity: Activity; minutes: number }[];
  modelSecondsByBand: { band: string; calls: number; medianSeconds: number }[];
  slowestPrograms: { program: string; activity: Activity; runs: number; totalMinutes: number }[];
  multiDaySessions: number;
  longPauses: number;
  compactions: number;
  maxContextTokens: number;
  checksPerActiveDay: number | null;
  publishesPerActiveDay: number | null;
  publishesWithoutCheckPct: number | null;
  /** Until M5 (git), deliveries are the P6 publish events. */
  deliveries: number;
  reworkPct: number | null;
}

export interface PerformanceInsights {
  unattended: { longestMinutes: number; longestDay: string; stretchesOver20min: number; minutesPerActiveDay: number } | null; // N6
  toolFailures: { failed: number; total: number; pct: number; retryStreaks: number } | null; // N9
  waiting: { minutes: number; pctOfActive: number; byActivity: { activity: Activity; minutes: number }[] } | null; // N10
  parallel: { maxSimultaneous: number; costInParallelPct: number | null; helperCalls: number; overlappingPublishes: number } | null; // N13
  costPerActiveHour: number | null; // N17
  /** N17 in tokens, for people on a plan (D34). */
  tokensPerActiveHour: number | null;
  /** P6 publish events (M7: pace scale and daily record). */
  /** `overlapping`: publishes with another conversation publishing to the same project less than 10 minutes apart (N13), no minimum sample. */
  publishes: { events: number; withoutCheck: number; overlapping: number };
}

export interface PerformanceResult {
  metrics: PerformanceMetrics;
  insights: PerformanceInsights;
  /** Active minutes of each conversation (N2). */
  activeMinutesBySession: Map<string, number>;
}

interface Mark { at: number; prompt: boolean }

function finishedTools(calls: readonly ModelCall[]): ToolUse[] {
  const out: ToolUse[] = [];
  for (const c of calls) for (const t of c.toolUses) if (!t.background && t.endedAt !== null && t.endedAt >= t.startedAt) out.push(t);
  return out;
}

/** Activity instants of a conversation: main-conversation events, calls (including helper agents) and tool ends. */
function marksOf(s: Session, w: TimeWindow): Mark[] {
  const marks: Mark[] = s.timeline.map((e: TimelineEvent) => ({ at: e.at, prompt: e.kind === 'user-prompt' }));
  for (const c of s.calls) {
    marks.push({ at: c.at, prompt: false });
    for (const t of c.toolUses) if (!t.background && t.endedAt !== null && t.endedAt < w.to) marks.push({ at: t.endedAt, prompt: false });
  }
  return marks.filter((m) => m.at >= w.from && m.at < w.to).sort((a, b) => a.at - b.at || Number(b.prompt) - Number(a.prompt));
}

/** P1 for one conversation: gaps between consecutive instants shorter than 5 minutes. */
function activeIntervals(marks: readonly Mark[]): Interval[] {
  const out: Interval[] = [];
  for (let i = 1; i < marks.length; i++) {
    const a = (marks[i - 1] as Mark).at;
    const b = (marks[i] as Mark).at;
    if (b > a && b - a < ACTIVE_GAP_MS) out.push([a, b]);
  }
  return out;
}

/** N6: stretches between two of the person's requests, with no gap of 5 minutes or more. */
function stretchesOf(marks: readonly Mark[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start: number | null = null;
  let last = 0;
  for (const m of marks) {
    if (start !== null && (m.prompt || m.at - last >= ACTIVE_GAP_MS)) {
      if (last > start) out.push({ start, end: last });
      start = null;
    }
    if (start === null) start = m.at;
    last = m.at;
  }
  if (start !== null && last > start) out.push({ start, end: last });
  return out;
}

/** P2, user time: from the last event before a request to the request, if under 5 minutes. */
function userIntervals(timeline: readonly TimelineEvent[]): Interval[] {
  const out: Interval[] = [];
  for (let i = 1; i < timeline.length; i++) {
    const e = timeline[i] as TimelineEvent;
    const prev = timeline[i - 1] as TimelineEvent;
    if (e.kind !== 'user-prompt' || prev.kind === 'user-prompt') continue;
    if (e.at > prev.at && e.at - prev.at < ACTIVE_GAP_MS) out.push([prev.at, e.at]);
  }
  return out;
}

function modelMs(c: ModelCall): number | null {
  if (c.requestedAt === null || c.at < c.requestedAt) return null;
  return Math.min(c.at - c.requestedAt, MODEL_CAP_MS);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

interface PublishEvent { at: number; sessionId: string; project: string }

export function performanceOf(sessions: readonly Session[], w: TimeWindow, offsetAt: (at: number) => number, priced: boolean): PerformanceResult {
  const calls = sessions.flatMap((s) => s.calls);
  const activeDays = new Set(calls.map((c) => localDayOf(c.at, offsetAt))).size;

  // P1
  const allActive: Interval[] = [];
  const activeMinutesBySession = new Map<string, number>();
  const stretches: { start: number; end: number }[] = [];
  for (const s of sessions) {
    const marks = marksOf(s, w);
    const iv = activeIntervals(marks);
    allActive.push(...iv);
    activeMinutesBySession.set(s.id, minutesOf(coveredMs(iv)));
    stretches.push(...stretchesOf(marks));
  }
  const activeMs = coveredMs(allActive);
  const activeMinutes = calls.length > 0 ? minutesOf(activeMs) : null;
  const byDay = coveredMsByDay(allActive, offsetAt);
  const activeMinutesByDay = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, ms]) => ({ day, minutes: minutesOf(ms) }));

  // P2
  const tools = finishedTools(calls);
  // The split parts and N10 stay within active time: none goes over the total.
  const toolIv = (list: readonly ToolUse[]) => intersectWith(list.map((t) => [t.startedAt, Math.min(t.endedAt as number, t.startedAt + TOOL_CAP_MS)] as const), allActive);
  const withRequest = calls.filter((c) => modelMs(c) !== null);
  let split: PerformanceMetrics['split'] = null;
  if (calls.length > 0 && withRequest.length / calls.length >= MIN_PERF.splitCoverage) {
    const modelIv = intersectWith(withRequest.map((c) => [c.at - (modelMs(c) as number), c.at] as const), allActive);
    const userIv = intersectWith(sessions.flatMap((s) => userIntervals(s.timeline)), allActive);
    split = { modelMinutes: minutesOf(coveredMs(modelIv)), toolMinutes: minutesOf(coveredMs(toolIv(tools))), userMinutes: minutesOf(coveredMs(userIv)) };
  }
  const activities = [...new Set(tools.map((t) => t.activity))];
  const toolMinutesByActivity = activities
    .map((activity) => ({ activity, minutes: minutesOf(coveredMs(toolIv(tools.filter((t) => t.activity === activity)))) }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || (a.activity < b.activity ? -1 : 1));

  // P3
  const bands = new Map<string, number[]>();
  for (const c of withRequest) {
    const b = bandOf(c.contextTokens);
    const list = bands.get(b) ?? [];
    list.push((modelMs(c) as number) / 1000);
    bands.set(b, list);
  }
  const modelSecondsByBand = BAND_ORDER.flatMap((band) => {
    const list = bands.get(band) ?? [];
    return list.length >= MIN_PERF.bandCalls ? [{ band, calls: list.length, medianSeconds: round1(median(list) ?? 0) }] : [];
  });

  // P4: the duration of a line with several commands is split equally among them.
  const programs = new Map<string, { activity: Activity; runs: number; ms: number }>();
  for (const t of tools) {
    if (!t.shell || t.shell.length === 0) continue;
    const share = Math.min((t.endedAt as number) - t.startedAt, TOOL_CAP_MS) / t.shell.length;
    for (const cmd of t.shell) {
      const p = programs.get(cmd.program) ?? { activity: cmd.activity, runs: 0, ms: 0 };
      p.runs += 1;
      p.ms += share;
      programs.set(cmd.program, p);
    }
  }
  const slowestPrograms = [...programs.entries()]
    .sort(([a, x], [b, y]) => y.ms - x.ms || (a < b ? -1 : 1))
    .slice(0, 5)
    .map(([program, p]) => ({ program, activity: p.activity, runs: p.runs, totalMinutes: minutesOf(p.ms) }));

  // P5
  let multiDaySessions = 0;
  let longPauses = 0;
  let compactions = 0;
  let maxContextTokens = 0;
  for (const s of sessions) {
    if (new Set(s.calls.map((c) => localDayOf(c.at, offsetAt))).size > 1) multiDaySessions += 1;
    const sorted = [...s.calls].sort((a, b) => a.at - b.at);
    for (let i = 1; i < sorted.length; i++) if ((sorted[i] as ModelCall).at - (sorted[i - 1] as ModelCall).at > LONG_PAUSE_MS) longPauses += 1;
    compactions += s.compactions;
    for (const c of s.calls) if (c.contextTokens > maxContextTokens) maxContextTokens = c.contextTokens;
  }

  // P6
  const checks: { at: number; sessionId: string }[] = [];
  const rawPublishes: PublishEvent[] = [];
  for (const s of sessions) {
    const project = projectIdOf(s.projectPath);
    for (const c of s.calls) for (const t of c.toolUses) {
      if (t.startedAt < w.from || t.startedAt >= w.to) continue;
      if (t.activity === 'test-build') checks.push({ at: t.startedAt, sessionId: s.id });
      if (t.activity === 'publish') rawPublishes.push({ at: t.startedAt, sessionId: s.id, project });
    }
  }
  rawPublishes.sort((a, b) => a.at - b.at || (a.sessionId < b.sessionId ? -1 : 1));
  const publishEvents: PublishEvent[] = [];
  const lastByProject = new Map<string, number>();
  for (const p of rawPublishes) {
    const last = lastByProject.get(p.project);
    if (last === undefined || p.at - last >= PUBLISH_MERGE_MS) publishEvents.push(p);
    lastByProject.set(p.project, p.at);
  }
  const withoutCheck = publishEvents.filter((e) => !checks.some((c) => c.sessionId === e.sessionId && c.at < e.at && e.at - c.at <= CHECK_LOOKBACK_MS)).length;

  const metrics: PerformanceMetrics = {
    activeMinutes,
    activeMinutesByDay,
    split,
    toolMinutesByActivity,
    modelSecondsByBand,
    slowestPrograms,
    multiDaySessions,
    longPauses,
    compactions,
    maxContextTokens,
    checksPerActiveDay: activeDays > 0 ? round1(checks.length / activeDays) : null,
    publishesPerActiveDay: activeDays > 0 ? round1(publishEvents.length / activeDays) : null,
    publishesWithoutCheckPct: publishEvents.length >= MIN_PERF.publishesWithoutCheck ? pct(withoutCheck, publishEvents.length) : null,
    deliveries: publishEvents.length,
    reworkPct: null,
  };

  // N6
  let unattended: PerformanceInsights['unattended'] = null;
  if (stretches.length >= MIN_PERF.unattendedStretches && activeDays > 0) {
    const longest = [...stretches].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)[0] as { start: number; end: number };
    const total = stretches.reduce((s, x) => s + (x.end - x.start), 0);
    unattended = {
      longestMinutes: minutesOf(longest.end - longest.start),
      longestDay: localDayOf(longest.start, offsetAt),
      stretchesOver20min: stretches.filter((x) => x.end - x.start > 20 * MINUTE).length,
      minutesPerActiveDay: minutesOf(total / activeDays),
    };
  }

  // N9
  let toolFailures: PerformanceInsights['toolFailures'] = null;
  const judged = calls.flatMap((c) => c.toolUses).filter((t) => t.failed !== null && t.startedAt >= w.from && t.startedAt < w.to);
  if (judged.length >= MIN_PERF.toolResults) {
    const failed = judged.filter((t) => t.failed === true).length;
    let retryStreaks = 0;
    for (const s of sessions) {
      const byKey = new Map<string, ToolUse[]>();
      for (const c of s.calls) for (const t of c.toolUses) {
        if (t.failed === null) continue;
        const key = t.shell && t.shell[0] ? `shell:${t.shell[0].program}` : `tool:${t.name}`;
        const list = byKey.get(key) ?? [];
        list.push(t);
        byKey.set(key, list);
      }
      for (const list of byKey.values()) {
        list.sort((a, b) => a.startedAt - b.startedAt);
        let start = 0;
        let run = 0;
        for (const t of list) {
          if (t.failed !== true) {
            run = 0;
            continue;
          }
          if (run > 0 && t.startedAt - start <= RETRY_WINDOW_MS) run += 1;
          else {
            run = 1;
            start = t.startedAt;
          }
          if (run === MIN_PERF.retryStreak) retryStreaks += 1;
        }
      }
    }
    toolFailures = { failed, total: judged.length, pct: pct(failed, judged.length), retryStreaks };
  }

  // N10
  let waiting: PerformanceInsights['waiting'] = null;
  if (activeMinutes !== null && activeMinutes >= MIN_PERF.waitingActiveMinutes) {
    const waitTools = tools.filter((t) => WAITING_ACTIVITIES.includes(t.activity));
    const ms = coveredMs(toolIv(waitTools));
    waiting = {
      minutes: minutesOf(ms),
      pctOfActive: pct(ms, activeMs),
      byActivity: WAITING_ACTIVITIES
        .map((activity) => ({ activity, minutes: minutesOf(coveredMs(toolIv(waitTools.filter((t) => t.activity === activity)))) }))
        .filter((x) => x.minutes > 0),
    };
  }

  // N13
  let parallel: PerformanceInsights['parallel'] = null;
  const mainSessions = new Set(calls.filter((c) => !c.isSubagent).map((c) => c.sessionId));
  if (mainSessions.size >= MIN_PERF.parallelSessions) {
    const buckets = new Map<number, Set<string>>();
    for (const c of calls) {
      if (c.isSubagent) continue;
      const b = Math.floor(c.at / PARALLEL_BUCKET_MS);
      const set = buckets.get(b) ?? new Set<string>();
      set.add(c.sessionId);
      buckets.set(b, set);
    }
    const maxSimultaneous = Math.max(...[...buckets.values()].map((x) => x.size));
    let costInParallelPct: number | null = null;
    if (priced) {
      let all = 0;
      let inParallel = 0;
      for (const c of calls) {
        const v = callCost(c)?.total ?? 0;
        all += v;
        if ((buckets.get(Math.floor(c.at / PARALLEL_BUCKET_MS))?.size ?? 0) >= 2) inParallel += v;
      }
      costInParallelPct = all > 0 ? pct(inParallel, all) : null;
    }
    const overlappingPublishes = rawPublishes.filter((p) => rawPublishes.some((q) => q.project === p.project && q.sessionId !== p.sessionId && Math.abs(q.at - p.at) < OVERLAP_PUBLISH_MS)).length;
    parallel = { maxSimultaneous, costInParallelPct, helperCalls: calls.filter((c) => c.isSubagent).length, overlappingPublishes };
  }

  // N17
  let costPerActiveHour: number | null = null;
  let tokensPerActiveHour: number | null = null;
  if (activeMinutes !== null && activeMinutes >= MIN_PERF.costPerHourActiveMinutes) {
    const hours = activeMs / (60 * MINUTE);
    if (priced) costPerActiveHour = calls.reduce((s, c) => s + (callCost(c)?.total ?? 0), 0) / hours;
    tokensPerActiveHour = Math.round(calls.reduce((s, c) => s + c.tokens.input + c.tokens.cacheWrite5m + c.tokens.cacheWrite1h + c.tokens.cacheRead + c.tokens.output, 0) / hours);
  }

  const overlapping = rawPublishes.filter((p) => rawPublishes.some((q) => q.project === p.project && q.sessionId !== p.sessionId && Math.abs(q.at - p.at) < OVERLAP_PUBLISH_MS)).length;
  return { metrics, insights: { unattended, toolFailures, waiting, parallel, costPerActiveHour, tokensPerActiveHour, publishes: { events: publishEvents.length, withoutCheck, overlapping } }, activeMinutesBySession };
}

/** For the tests: the union of the active intervals of all conversations. */
export function activeUnion(sessions: readonly Session[], w: TimeWindow): Interval[] {
  return unionOf(sessions.flatMap((s) => activeIntervals(marksOf(s, w))));
}
