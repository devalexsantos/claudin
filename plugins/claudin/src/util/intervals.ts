// Time intervals [start, end] in epoch ms. Union so that what runs in parallel is not counted twice.
import { dayString, nextDay, startOfLocalDayFromString } from './time';

export type Interval = readonly [number, number];

/** Union of intervals: sorted, with no overlap. Empty or inverted intervals are dropped. */
export function unionOf(list: readonly Interval[]): Interval[] {
  const sorted = list.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: [number, number][] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) {
      if (b > last[1]) last[1] = b;
    } else {
      out.push([a, b]);
    }
  }
  return out;
}

/** Sum of the durations, in ms, after the union. */
export function coveredMs(list: readonly Interval[]): number {
  return unionOf(list).reduce((s, [a, b]) => s + (b - a), 0);
}

/** Intersection of each interval with a window [from, to). */
export function clipTo(list: readonly Interval[], from: number, to: number): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of list) {
    const x = Math.max(a, from);
    const y = Math.min(b, to);
    if (y > x) out.push([x, y]);
  }
  return out;
}

/** Part of `list` that falls inside `within` (both may have overlaps). */
export function intersectWith(list: readonly Interval[], within: readonly Interval[]): Interval[] {
  const a = unionOf(list);
  const b = unionOf(within);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const [a0, a1] = a[i] as Interval;
    const [b0, b1] = b[j] as Interval;
    const x = Math.max(a0, b0);
    const y = Math.min(a1, b1);
    if (y > x) out.push([x, y]);
    if (a1 < b1) i++;
    else j++;
  }
  return out;
}

/** Duration covered per local day, in ms. The key is YYYY-MM-DD. */
export function coveredMsByDay(list: readonly Interval[], offsetAt: (at: number) => number): Map<string, number> {
  const out = new Map<string, number>();
  for (const [a, b] of unionOf(list)) {
    let start = a;
    for (let guard = 0; start < b && guard < 400; guard++) {
      const day = dayString(start, offsetAt(start));
      const nextStart = startOfLocalDayFromString(nextDay(day), offsetAt) ?? b;
      const end = Math.min(b, nextStart > start ? nextStart : b);
      out.set(day, (out.get(day) ?? 0) + (end - start));
      start = end;
    }
  }
  return out;
}

/** Minutes with one decimal place. */
export function minutesOf(ms: number): number {
  return Math.round(ms / 6_000) / 10;
}
