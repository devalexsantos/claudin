// Compare (D40; docs/09, section 4.13): the same scope in two periods, from the daily record. Pure function, used by the
// page (like report/evolution.ts) and by the conversation summary. Never two different projects: one `projectId` for both sides.
import type { DayProject, DayRecord } from '../store/days';

export type CompareId = '1d' | '7d' | '30d' | 'custom';
/** Local days, both inclusive (YYYY-MM-DD). */
export interface DayRange { from: string; to: string }

export interface CompareSide {
  from: string;
  /** Last day counted: never after today. */
  to: string;
  days: number;
  workDays: number;
  /** Requests to the AI (calls) in the scope. */
  requests: number;
  /** Days before the first day this machine ever measured: their use is not known. */
  unknownDays: number;
  includesToday: boolean;
  /** Little use: the numbers can swing a lot (no minimum, a warning instead). */
  few: boolean;
  noUse: boolean;
}

export type CompareGroup = 'savings' | 'pace' | 'safety';
export type CompareUnit = 'tokens' | 'share' | 'minutes' | 'number' | 'count';
export type CompareRowId =
  | 'tokens-per-day' | 'long-share' | 'reread-share' | 'helper-share' | 'requests-per-day'
  | 'work-minutes' | 'waiting-minutes' | 'deliveries-per-day' | 'failed-share'
  | 'publishes-unchecked' | 'unattended-high-impact' | 'sensitive-edits';

export interface CompareRow {
  id: CompareRowId;
  group: CompareGroup;
  unit: CompareUnit;
  a: number | null;
  b: number | null;
  /** Percent change for tokens, minutes and numbers; difference for shares and counts. Null when it cannot be said. */
  change: number | null;
  direction: 'up' | 'down' | 'same' | null;
}

export interface PeriodComparison {
  id: CompareId;
  a: CompareSide;
  b: CompareSide;
  rows: CompareRow[];
  /** Tokens per work day: the tab's headline. */
  headline: CompareRow;
  /** Actions marked done between the start of the first period and the end of the second: a fact, never a cause. */
  actionsDone: { id: string; markedDoneOn: string }[];
}

const DAY = 86_400_000;
const FEW_WORK_DAYS = 3;
const FEW_REQUESTS = 20;

export const shiftDay = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;

/** Comparisons ready in every report: today and yesterday, 7 and 30 days against the ones before. */
export function readyRanges(today: string): { id: Exclude<CompareId, 'custom'>; a: DayRange; b: DayRange }[] {
  return ([['1d', 1], ['7d', 7], ['30d', 30]] as const).map(([id, n]) => ({
    id,
    a: { from: shiftDay(today, -2 * n + 1), to: shiftDay(today, -n) },
    b: { from: shiftDay(today, -n + 1), to: today },
  }));
}

const tokensOf = (t: DayProject['tokens']) => t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead + t.output;
const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

interface Totals { side: CompareSide; values: Record<CompareRowId, number | null> }

function totalsOf(days: readonly DayRecord[], range: DayRange, projectId: string | null, today: string, firstMeasured: string | null): Totals {
  const to = range.to > today ? today : range.to;
  const n = to < range.from ? 0 : daysBetween(range.from, to);
  const inside = days.filter((d) => d.origin === 'measured' && d.day >= range.from && d.day <= to);
  const parts = inside.flatMap((d) => d.byProject.filter((p) => projectId === null || p.projectId === projectId).map((p) => ({ day: d.day, p })));
  const workDays = new Set(parts.filter((x) => x.p.calls > 0).map((x) => x.day)).size;
  const requests = parts.reduce((a, x) => a + x.p.calls, 0);
  const unknownDays = firstMeasured === null ? n : n === 0 || firstMeasured <= range.from ? 0 : Math.min(n, daysBetween(range.from, firstMeasured) - 1);
  const ps = parts.map((x) => x.p);
  const sum = (f: (p: DayProject) => number) => ps.reduce((a, p) => a + f(p), 0);
  /** Every part must be priced; otherwise the share is left out (tokens stay). */
  const share = (f: (p: DayProject) => number | null): number | null => {
    if (ps.some((p) => p.costUsd === null || f(p) === null)) return null;
    const base = sum((p) => p.costUsd ?? 0);
    return base > 0 ? round((100 * sum((p) => f(p) ?? 0)) / base, 1) : null;
  };
  const perDay = (f: (p: DayProject) => number | null, d = 0): number | null => {
    const known = ps.filter((p) => f(p) !== null);
    return workDays === 0 || known.length === 0 ? null : round(known.reduce((a, p) => a + (f(p) ?? 0), 0) / workDays, d);
  };
  const judged = ps.filter((p) => p.toolFailures !== null);
  const results = judged.reduce((a, p) => a + p.toolResults, 0);
  const noUse = workDays === 0;
  const values: Record<CompareRowId, number | null> = {
    'tokens-per-day': perDay((p) => tokensOf(p.tokens)),
    'long-share': share((p) => p.longContextCostUsd),
    'reread-share': share((p) => p.rereadExtraCostUsd),
    'helper-share': share((p) => p.helperCostUsd),
    'requests-per-day': perDay((p) => p.userPrompts, 1),
    'work-minutes': perDay((p) => p.activeMinutes),
    'waiting-minutes': perDay((p) => p.waitingMinutes),
    'deliveries-per-day': perDay((p) => p.deliveries, 1),
    'failed-share': results > 0 ? round((100 * judged.reduce((a, p) => a + (p.toolFailures ?? 0), 0)) / results, 1) : null,
    'publishes-unchecked': sum((p) => p.publishesWithoutCheck),
    'unattended-high-impact': sum((p) => p.highImpact.reduce((a, k) => a + k.inUnattendedMode, 0)),
    'sensitive-edits': sum((p) => p.sensitiveFileEdits),
  };
  if (noUse) for (const k of Object.keys(values) as CompareRowId[]) values[k] = null;
  return {
    side: { from: range.from, to, days: n, workDays, requests, unknownDays, includesToday: range.from <= today && range.to >= today, few: !noUse && (workDays < FEW_WORK_DAYS || requests < FEW_REQUESTS), noUse },
    values,
  };
}

const ROWS: { id: CompareRowId; group: CompareGroup; unit: CompareUnit }[] = [
  { id: 'tokens-per-day', group: 'savings', unit: 'tokens' },
  { id: 'long-share', group: 'savings', unit: 'share' },
  { id: 'reread-share', group: 'savings', unit: 'share' },
  { id: 'helper-share', group: 'savings', unit: 'share' },
  { id: 'requests-per-day', group: 'savings', unit: 'number' },
  { id: 'work-minutes', group: 'pace', unit: 'minutes' },
  { id: 'waiting-minutes', group: 'pace', unit: 'minutes' },
  { id: 'deliveries-per-day', group: 'pace', unit: 'number' },
  { id: 'failed-share', group: 'pace', unit: 'share' },
  { id: 'publishes-unchecked', group: 'safety', unit: 'count' },
  { id: 'unattended-high-impact', group: 'safety', unit: 'count' },
  { id: 'sensitive-edits', group: 'safety', unit: 'count' },
];
const GROUPS: CompareGroup[] = ['savings', 'pace', 'safety'];

function rowOf(def: (typeof ROWS)[number], a: number | null, b: number | null): CompareRow {
  if (a === null || b === null) return { ...def, a, b, change: null, direction: null };
  const relative = def.unit === 'tokens' || def.unit === 'minutes' || def.unit === 'number';
  // Shares are shown whole ("62% → 41%"): a difference under half a point reads as the same.
  const change = relative ? (a === 0 ? null : round((100 * (b - a)) / a)) : def.unit === 'share' ? round(b - a) : b - a;
  const direction = b === a || change === 0 ? 'same' : b > a ? 'up' : 'down';
  return { ...def, a, b, change: direction === 'same' ? 0 : change, direction };
}

/** Size of a change, to order the rows of a group: from the largest change to the smallest; rows without one go last. */
const sizeOf = (r: CompareRow) => (r.a === null || r.b === null ? -1 : Math.max(Math.abs(r.a), Math.abs(r.b)) === 0 ? 0 : Math.abs(r.b - r.a) / Math.max(Math.abs(r.a), Math.abs(r.b)));

export function comparePeriods(input: {
  id: CompareId;
  days: readonly DayRecord[];
  a: DayRange;
  b: DayRange;
  projectId: string | null;
  today: string;
  marks: readonly { id: string; markedDoneOn: string }[];
}): PeriodComparison {
  const first = input.days.filter((d) => d.origin === 'measured').map((d) => d.day).sort()[0] ?? null;
  const A = totalsOf(input.days, input.a, input.projectId, input.today, first);
  const B = totalsOf(input.days, input.b, input.projectId, input.today, first);
  const all = ROWS.map((def) => rowOf(def, A.values[def.id], B.values[def.id]));
  // Tokens per work day leads the savings group; every other row goes from the largest change to the smallest.
  const rows = GROUPS.flatMap((g) => {
    const list = all.filter((r) => r.group === g);
    const lead = g === 'savings' ? list.slice(0, 1) : [];
    return [...lead, ...list.slice(lead.length).sort((x, y) => sizeOf(y) - sizeOf(x))];
  });
  const last = new Map<string, string>();
  for (const m of input.marks) if (m.markedDoneOn >= input.a.from && m.markedDoneOn <= B.side.to && (last.get(m.id) ?? '') < m.markedDoneOn) last.set(m.id, m.markedDoneOn);
  return {
    id: input.id,
    a: A.side,
    b: B.side,
    rows,
    headline: all[0] as CompareRow,
    actionsDone: [...last].map(([id, markedDoneOn]) => ({ id, markedDoneOn })).sort((x, y) => (x.markedDoneOn < y.markedDoneOn ? -1 : 1)),
  };
}

// ---------- /claudin compare (docs/09, section 4.13) ----------

const DATE = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;
const MONTH = /^\d{4}-\d{2}(?![\s\S])/;

const realDay = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
function monthRange(s: string): DayRange | null {
  if (!MONTH.test(s)) return null;
  const [y, m] = s.split('-').map(Number) as [number, number];
  if (m < 1 || m > 12) return null;
  return { from: `${s}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

/**
 * Two months, two days, or four dates (two inclusive ranges). The earlier range comes first.
 * Null when not understood, when a range ends before it starts, or when the two overlap.
 */
export function compareRanges(words: readonly string[]): { a: DayRange; b: DayRange } | null {
  let pair: [DayRange, DayRange] | null = null;
  if (words.length === 2) {
    const [x = '', y = ''] = words;
    if (realDay(x) && realDay(y)) pair = [{ from: x, to: x }, { from: y, to: y }];
    else {
      const mx = monthRange(x);
      const my = monthRange(y);
      if (mx && my) pair = [mx, my];
    }
  } else if (words.length === 4 && words.every(realDay)) {
    const [w, x, y, z] = words as [string, string, string, string];
    pair = [{ from: w, to: x }, { from: y, to: z }];
  }
  if (!pair) return null;
  const [p, q] = pair[0].from <= pair[1].from ? pair : [pair[1], pair[0]];
  if (p.to < p.from || q.to < q.from || p.to >= q.from) return null;
  return { a: p, b: q };
}
