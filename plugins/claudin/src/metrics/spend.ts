// Usage (docs/04, section 1): G1 to G4. G5 to G8 arrive in M2.
import type { ModelCall, SideCallSource, TokenCounts } from '../model/types';
import type { TimeWindow } from '../model/window';
import { daysOf, localDayOf } from '../model/window';
import { callCost, priceRowFor } from '../pricing/cost';

export type ModelTier = 'strongest' | 'balanced' | 'fastest' | 'unknown';

export interface ContextBand { band: string; calls: number; tokens: number; costUsd: number | null }

export interface SpendMetrics {
  tokens: TokenCounts & { total: number };
  byDay: { day: string; calls: number; tokens: number; costUsd: number | null }[];
  byModel: { model: string; tier: ModelTier; calls: number; tokens: number; costUsd: number | null }[];
  costUsd: {
    total: number | null;
    perActiveDay: number | null;
    byTokenType: { input: number; cacheWrite: number; cacheRead: number; output: number } | null;
    unpricedCalls: number;
  };
  subagentShare: { tokensPct: number; costPct: number | null };
  contextBands: ContextBand[];
  above150k: { calls: number; tokensPct: number; costPct: number | null };
  above200k: { calls: number; tokensPct: number; costPct: number | null };
  /** Largest context of one call in the period. */
  maxContextTokens: number;
  /**
   * Of the calls above, the ones made outside the conversation (D35): ClaudIn analyses, Claude compaction and
   * other plugins. They are already in the totals; they do not go into context bands or into the helpers' share.
   */
  sideCalls: Record<SideCallSource, { calls: number; tokens: number; costUsd: number | null }>;
}

/** Upper limits, inclusive: exactly 150,000 falls in 100-150k. */
const BANDS: readonly [string, number][] = [
  ['0-50k', 50_000],
  ['50-100k', 100_000],
  ['100-150k', 150_000],
  ['150-200k', 200_000],
  ['200-300k', 300_000],
  ['300k+', Number.POSITIVE_INFINITY],
];

export function bandOf(contextTokens: number): string {
  for (const [name, upTo] of BANDS) if (contextTokens <= upTo) return name;
  return '300k+';
}

export function totalTokens(t: TokenCounts): number {
  return t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead + t.output;
}

/** One decimal place. */
export function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

/** Above this many calls without a price, the pillar's cost is null (docs/04, G2). */
const MAX_UNPRICED_SHARE = 0.05;

export function spendMetrics(calls: readonly ModelCall[], w: TimeWindow, offsetAt: (at: number) => number): SpendMetrics {
  const tokens = { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, total: 0 };
  const days = new Map<string, { calls: number; tokens: number; cost: number }>();
  for (const d of daysOf(w, offsetAt)) days.set(d, { calls: 0, tokens: 0, cost: 0 });
  const models = new Map<string, { calls: number; tokens: number; cost: number; unpriced: number }>();
  const bands = new Map<string, { calls: number; tokens: number; cost: number }>();
  for (const [name] of BANDS) bands.set(name, { calls: 0, tokens: 0, cost: 0 });
  let costTotal = 0;
  const byType = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
  let unpriced = 0;
  let subTokens = 0;
  let subCost = 0;
  const above = { t150: { calls: 0, tokens: 0, cost: 0 }, t200: { calls: 0, tokens: 0, cost: 0 } };
  let maxContext = 0;
  const side = { claudin: { calls: 0, tokens: 0, cost: 0 }, compaction: { calls: 0, tokens: 0, cost: 0 }, plugin: { calls: 0, tokens: 0, cost: 0 } };

  for (const c of calls) {
    const t = totalTokens(c.tokens);
    const cost = callCost(c);
    const costValue = cost?.total ?? 0;
    if (!cost) unpriced += 1;
    tokens.input += c.tokens.input;
    tokens.cacheWrite5m += c.tokens.cacheWrite5m;
    tokens.cacheWrite1h += c.tokens.cacheWrite1h;
    tokens.cacheRead += c.tokens.cacheRead;
    tokens.output += c.tokens.output;
    tokens.total += t;
    costTotal += costValue;
    if (cost) {
      byType.input += cost.input;
      byType.cacheWrite += cost.cacheWrite;
      byType.cacheRead += cost.cacheRead;
      byType.output += cost.output;
    }
    const day = localDayOf(c.at, offsetAt);
    const d = days.get(day) ?? { calls: 0, tokens: 0, cost: 0 };
    // A call from outside the conversation adds tokens and cost to the day, but does not make it a work day nor count as a request (D35).
    if (c.side === undefined) d.calls += 1;
    d.tokens += t;
    d.cost += costValue;
    days.set(day, d);
    const m = models.get(c.model) ?? { calls: 0, tokens: 0, cost: 0, unpriced: 0 };
    m.calls += 1;
    m.tokens += t;
    m.cost += costValue;
    if (!cost) m.unpriced += 1;
    models.set(c.model, m);
    if (c.side !== undefined) {
      const sd = side[c.side];
      sd.calls += 1;
      sd.tokens += t;
      sd.cost += costValue;
      continue;
    }
    const b = bands.get(bandOf(c.contextTokens));
    if (b) {
      b.calls += 1;
      b.tokens += t;
      b.cost += costValue;
    }
    if (c.isSubagent) {
      subTokens += t;
      subCost += costValue;
    }
    if (c.contextTokens > 150_000) {
      above.t150.calls += 1;
      above.t150.tokens += t;
      above.t150.cost += costValue;
    }
    if (c.contextTokens > 200_000) {
      above.t200.calls += 1;
      above.t200.tokens += t;
      above.t200.cost += costValue;
    }
    if (c.contextTokens > maxContext) maxContext = c.contextTokens;
  }

  const priced = calls.length === 0 || unpriced / calls.length <= MAX_UNPRICED_SHARE;
  const total = priced ? costTotal : null;
  const activeDays = [...days.values()].filter((d) => d.calls > 0).length;
  const costPct = (part: number) => (priced ? pct(part, costTotal) : null);

  return {
    tokens,
    byDay: [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, d]) => ({ day, calls: d.calls, tokens: d.tokens, costUsd: priced ? d.cost : null })),
    byModel: [...models.entries()]
      .sort(([, a], [, b]) => b.tokens - a.tokens)
      .map(([model, m]) => ({ model, tier: (priceRowFor(model)?.tier ?? 'unknown') as ModelTier, calls: m.calls, tokens: m.tokens, costUsd: m.unpriced > 0 ? null : m.cost })),
    costUsd: {
      total,
      perActiveDay: total !== null && activeDays > 0 ? total / activeDays : null,
      byTokenType: priced && costTotal > 0
        ? { input: pct(byType.input, costTotal), cacheWrite: pct(byType.cacheWrite, costTotal), cacheRead: pct(byType.cacheRead, costTotal), output: pct(byType.output, costTotal) }
        : null,
      unpricedCalls: unpriced,
    },
    subagentShare: { tokensPct: pct(subTokens, tokens.total), costPct: costPct(subCost) },
    contextBands: BANDS.map(([band]) => {
      const b = bands.get(band) ?? { calls: 0, tokens: 0, cost: 0 };
      return { band, calls: b.calls, tokens: b.tokens, costUsd: priced ? b.cost : null };
    }),
    above150k: { calls: above.t150.calls, tokensPct: pct(above.t150.tokens, tokens.total), costPct: costPct(above.t150.cost) },
    above200k: { calls: above.t200.calls, tokensPct: pct(above.t200.tokens, tokens.total), costPct: costPct(above.t200.cost) },
    maxContextTokens: maxContext,
    sideCalls: {
      claudin: { calls: side.claudin.calls, tokens: side.claudin.tokens, costUsd: priced ? side.claudin.cost : null },
      compaction: { calls: side.compaction.calls, tokens: side.compaction.tokens, costUsd: priced ? side.compaction.cost : null },
      plugin: { calls: side.plugin.calls, tokens: side.plugin.tokens, costUsd: priced ? side.plugin.cost : null },
    },
  };
}

/** Days with at least one call. */
export function activeDaysOf(m: SpendMetrics): number {
  return m.byDay.filter((d) => d.calls > 0).length;
}
