// Dates without Intl: everything in epoch ms and shifted UTC components.

const DAY_MS = 86_400_000;

function pad(n: number, width: number): string {
  let s = String(n);
  while (s.length < width) s = '0' + s;
  return s;
}

/** YYYY-MM-DD of the instant, already shifted to local time. */
export function dayString(at: number, offsetMinutes: number): string {
  const d = new Date(at + offsetMinutes * 60_000);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}

/** 'YYYY-MM-DD' → epoch ms of UTC midnight on that day, or null. */
export function parseDay(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t;
}

/** ISO 8601 instant with offset ('2026-12-07T00:00:00-03:00' or '...Z') → epoch ms, or null. */
export function parseInstant(text: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const t = Date.parse(text);
  return Number.isFinite(t) ? t : null;
}

/** Local midnight (in epoch ms) of the local day 'YYYY-MM-DD'. */
export function startOfLocalDayFromString(day: string, offsetAt: (at: number) => number): number | null {
  const utcMidnight = parseDay(day);
  if (utcMidnight === null) return null;
  // First guess with the noon offset; then correct with the offset of the instant itself.
  let guess = utcMidnight - offsetAt(utcMidnight + DAY_MS / 2) * 60_000;
  guess = utcMidnight - offsetAt(guess) * 60_000;
  return guess;
}

/** Local midnight of the day the instant falls on. */
export function startOfLocalDay(at: number, offsetAt: (at: number) => number): number {
  const day = dayString(at, offsetAt(at));
  return startOfLocalDayFromString(day, offsetAt) ?? at;
}

/** Next day, as text. */
export function nextDay(day: string): string {
  const t = parseDay(day);
  return t === null ? day : dayString(t + DAY_MS, 0);
}

/** 'YYYY-MM-DD' → 'DD/MM'. */
export function shortBrDate(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export { DAY_MS };
