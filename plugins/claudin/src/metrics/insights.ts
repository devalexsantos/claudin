// Usage insights that do not depend on git (docs/04, section 5.3): N2, N3, N4, N8, N15, N16.
// The active minutes of N2 come from Pace (P1, metrics/performance.ts).
// Below the minimum sample the value is null ("not enough data"), never zero.
import type { Session } from '../model/types';
import type { TimeWindow } from '../model/window';
import { daysOf, localDayOf } from '../model/window';
import { appliedPrices, callCost, priceRowFor } from '../pricing/cost';
import { shortHash } from '../util/hash';
import type { ModelTier } from './spend';
import { pct, totalTokens } from './spend';
import { baseContextOf, median } from './spend-details';

export interface TopSession {
  rank: number;
  day: string;
  /** Project identifier, without a path: short hash of the folder. */
  projectId: string;
  costUsd: number;
  /** Conversation volume in the period, in tokens (for people on a plan, D34). */
  tokens: number;
  activeMinutes: number | null;
  maxContextTokens: number;
  calls: number;
  userPrompts: number;
  days: number;
}

export type DayPart = 'dawn' | 'morning' | 'afternoon' | 'evening';

export interface SpendInsights {
  topSessions: TopSession[] | null;
  newVsReread: { newWorkPct: number; rereadPct: number; rewritePct: number } | null;
  weekMap: { weekday: number; part: DayPart; costUsd: number; tokens: number; calls: number }[] | null;
  modelMix: {
    byTier: { tier: ModelTier; costPct: number; callsPct: number }[];
    byEffort: { effort: string; costPct: number; callsPct: number }[] | null;
    smallOnStrongestPct: number | null;
    repricedOnBalancedUsd: number | null;
  } | null;
  startingWeight: { medianTokens: number | null; estimatedCostPct: number | null; trend: 'up' | 'down' | 'flat' | null };
  consistency: { activeDays: number; days: number; longestStreak: number; busiestDay: string | null; busiestDayCostPct: number | null };
}

export const MIN = { topSessions: 3, newVsReread: 20, weekMapDays: 5, modelMix: 50, consistencyDays: 2 } as const;

export function projectIdOf(path: string): string {
  return path ? shortHash(path).slice(0, 8) : 'unknown';
}

function partOf(hour: number): DayPart {
  if (hour < 6) return 'dawn';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function spendInsights(sessions: readonly Session[], w: TimeWindow, offsetAt: (at: number) => number, priced: boolean, previousBaseMedian: number | null, activeMinutesOf: (sessionId: string) => number | null = () => null): SpendInsights {
  const calls = sessions.flatMap((s) => s.calls);
  const costOf = (c: (typeof calls)[number]) => callCost(c)?.total ?? 0;
  const totalCost = calls.reduce((s, c) => s + costOf(c), 0);

  // N2
  let topSessions: TopSession[] | null = null;
  if (priced && sessions.length >= MIN.topSessions) {
    topSessions = sessions
      .map((s) => {
        const byDay = new Map<string, number>();
        let cost = 0;
        let tokens = 0;
        let maxCtx = 0;
        for (const c of s.calls) {
          const v = costOf(c);
          cost += v;
          tokens += totalTokens(c.tokens);
          const d = localDayOf(c.at, offsetAt);
          byDay.set(d, (byDay.get(d) ?? 0) + v);
          if (c.contextTokens > maxCtx) maxCtx = c.contextTokens;
        }
        const day = [...byDay.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? '';
        return { s, cost, tokens, day, maxCtx };
      })
      .sort((a, b) => b.cost - a.cost || (a.s.id < b.s.id ? -1 : 1))
      .slice(0, 3)
      .map((x, i) => ({
        rank: i + 1,
        day: x.day,
        projectId: projectIdOf(x.s.projectPath),
        costUsd: x.cost,
        tokens: x.tokens,
        activeMinutes: activeMinutesOf(x.s.id),
        maxContextTokens: x.maxCtx,
        calls: x.s.calls.length,
        userPrompts: x.s.timeline.filter((e) => e.kind === 'user-prompt').length,
        days: x.s.daysWithCalls,
      }));
  }

  // N3
  let newVsReread: SpendInsights['newVsReread'] = null;
  if (priced && calls.length >= MIN.newVsReread && totalCost > 0) {
    let fresh = 0;
    let reread = 0;
    let rewrite = 0;
    for (const c of calls) {
      const k = callCost(c);
      if (!k) continue;
      fresh += k.input + k.output;
      reread += k.cacheRead;
      rewrite += k.cacheWrite;
    }
    newVsReread = { newWorkPct: pct(fresh, totalCost), rereadPct: pct(reread, totalCost), rewritePct: pct(rewrite, totalCost) };
  }

  // N4
  const activeDaySet = new Set(calls.map((c) => localDayOf(c.at, offsetAt)));
  let weekMap: SpendInsights['weekMap'] = null;
  if (priced && activeDaySet.size >= MIN.weekMapDays) {
    const cells = new Map<string, { weekday: number; part: DayPart; costUsd: number; tokens: number; calls: number }>();
    for (const c of calls) {
      const local = new Date(c.at + offsetAt(c.at) * 60_000);
      const weekday = local.getUTCDay();
      const part = partOf(local.getUTCHours());
      const key = `${weekday}:${part}`;
      const cell = cells.get(key) ?? { weekday, part, costUsd: 0, tokens: 0, calls: 0 };
      cell.costUsd += costOf(c);
      cell.tokens += totalTokens(c.tokens);
      cell.calls += 1;
      cells.set(key, cell);
    }
    weekMap = [...cells.values()].sort((a, b) => a.weekday - b.weekday || ['dawn', 'morning', 'afternoon', 'evening'].indexOf(a.part) - ['dawn', 'morning', 'afternoon', 'evening'].indexOf(b.part));
  }

  // N8
  let modelMix: SpendInsights['modelMix'] = null;
  if (priced && calls.length >= MIN.modelMix && totalCost > 0) {
    const tiers = new Map<ModelTier, { cost: number; calls: number }>();
    const efforts = new Map<string, { cost: number; calls: number }>();
    let strongest = 0;
    let small = 0;
    for (const c of calls) {
      const tier = (priceRowFor(c.model)?.tier ?? 'unknown') as ModelTier;
      const t = tiers.get(tier) ?? { cost: 0, calls: 0 };
      t.cost += costOf(c);
      t.calls += 1;
      tiers.set(tier, t);
      if (c.effort) {
        const key = /^[a-z]{1,12}$/.test(c.effort) ? c.effort : 'other';
        const e = efforts.get(key) ?? { cost: 0, calls: 0 };
        e.cost += costOf(c);
        e.calls += 1;
        efforts.set(key, e);
      }
      if (tier === 'strongest') {
        strongest += 1;
        if (c.contextTokens < 30_000 && c.tokens.output < 500 && c.toolUses.length === 0) small += 1;
      }
    }
    const withEffort = [...efforts.values()].reduce((s, e) => s + e.calls, 0);
    modelMix = {
      byTier: [...tiers.entries()].map(([tier, t]) => ({ tier, costPct: pct(t.cost, totalCost), callsPct: pct(t.calls, calls.length) })).sort((a, b) => b.costPct - a.costPct),
      byEffort: withEffort > 0
        ? [...efforts.entries()].map(([effort, e]) => ({ effort, costPct: pct(e.cost, totalCost), callsPct: pct(e.calls, calls.length) })).sort((a, b) => b.costPct - a.costPct)
        : null,
      smallOnStrongestPct: strongest > 0 ? pct(small, strongest) : null,
      repricedOnBalancedUsd: null,
    };
  }

  // N15
  const base = baseContextOf(sessions);
  const medianBase = base.summary.medianTokens;
  let estimatedCostPct: number | null = null;
  if (priced && medianBase !== null && totalCost > 0) {
    let weight = 0;
    for (const s of sessions) {
      const b = base.values.get(s.id);
      if (b === undefined) continue;
      for (const c of s.calls) {
        if (c.isSubagent) continue;
        const p = appliedPrices(c);
        if (p) weight += (Math.min(b, c.contextTokens) * p.cacheRead) / 1e6;
      }
    }
    estimatedCostPct = pct(weight, totalCost);
  }
  let trend: 'up' | 'down' | 'flat' | null = null;
  if (medianBase !== null && previousBaseMedian !== null && previousBaseMedian > 0) {
    const change = (medianBase - previousBaseMedian) / previousBaseMedian;
    trend = change > 0.1 ? 'up' : change < -0.1 ? 'down' : 'flat';
  }

  // N16
  const days = daysOf(w, offsetAt);
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = activeDaySet.has(d) ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  let busiestDay: string | null = null;
  let busiestDayCostPct: number | null = null;
  if (priced && activeDaySet.size >= MIN.consistencyDays && totalCost > 0) {
    const byDay = new Map<string, number>();
    for (const c of calls) {
      const d = localDayOf(c.at, offsetAt);
      byDay.set(d, (byDay.get(d) ?? 0) + costOf(c));
    }
    const top = [...byDay.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (top) {
      busiestDay = top[0];
      busiestDayCostPct = pct(top[1], totalCost);
    }
  }

  return {
    topSessions,
    newVsReread,
    weekMap,
    modelMix,
    startingWeight: { medianTokens: medianBase, estimatedCostPct, trend },
    consistency: { activeDays: activeDaySet.size, days: days.length, longestStreak: longest, busiestDay, busiestDayCostPct },
  };
}

/** Period counters that acceptance checks: compactions, conversations over more than one day and tools without a result. */
export function periodCounters(sessions: readonly Session[], offsetAt: (at: number) => number): { compactions: number; multiDaySessions: number; unpairedToolUses: number; toolUses: number } {
  let compactions = 0;
  let multiDay = 0;
  let unpaired = 0;
  let tools = 0;
  for (const s of sessions) {
    compactions += s.compactions;
    const d = new Set(s.calls.map((c) => localDayOf(c.at, offsetAt)));
    if (d.size > 1) multiDay += 1;
    for (const c of s.calls) for (const t of c.toolUses) {
      tools += 1;
      if (t.endedAt === null && !t.background) unpaired += 1;
    }
  }
  return { compactions, multiDaySessions: multiDay, unpairedToolUses: unpaired, toolUses: tools };
}

/** Totals in tokens, for whoever needs the same sum without a price. */
export function tokensOf(sessions: readonly Session[]): number {
  return sessions.reduce((s, x) => s + x.calls.reduce((t, c) => t + totalTokens(c.tokens), 0), 0);
}
