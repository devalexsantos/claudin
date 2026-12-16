// Periods in local time (docs/04, section 0): interval [from, to).
import { dayString, nextDay, startOfLocalDay, startOfLocalDayFromString, DAY_MS } from '../util/time';

export interface TimeWindow {
  from: number;
  to: number;
}

export type PeriodId = '7d' | '30d' | 'custom';

export interface Period {
  id: PeriodId;
  window: TimeWindow;
}

export function inWindow(at: number, w: TimeWindow): boolean {
  return at >= w.from && at < w.to;
}

/**
 * Last n days counted up to the measurement instant: from the start of the local day of
 * (today − n + 1) until now. Today counts as one of the n days.
 */
export function lastDays(now: number, n: number, offsetAt: (at: number) => number): TimeWindow {
  const today = startOfLocalDay(now, offsetAt);
  const firstDay = dayString(today - (n - 1) * DAY_MS + DAY_MS / 2, offsetAt(today));
  const from = startOfLocalDayFromString(firstDay, offsetAt) ?? today - (n - 1) * DAY_MS;
  return { from, to: now };
}

/** From the start of the first day to the end of the second, in local time. null if the dates are invalid or inverted. */
export function dayRangeWindow(fromDay: string, toDay: string, offsetAt: (at: number) => number): TimeWindow | null {
  const from = startOfLocalDayFromString(fromDay, offsetAt);
  const to = startOfLocalDayFromString(nextDay(toDay), offsetAt);
  if (from === null || to === null || to <= from) return null;
  return { from, to };
}

/** Local days (YYYY-MM-DD) covered by the window, in order. */
export function daysOf(w: TimeWindow, offsetAt: (at: number) => number): string[] {
  const out: string[] = [];
  if (w.to <= w.from) return out;
  const last = dayString(w.to - 1, offsetAt(w.to - 1));
  let day = dayString(w.from, offsetAt(w.from));
  for (let i = 0; i < 400; i++) {
    out.push(day);
    if (day === last) break;
    day = nextDay(day);
  }
  return out;
}

export function localDayOf(at: number, offsetAt: (at: number) => number): string {
  return dayString(at, offsetAt(at));
}
