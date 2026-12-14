// Datas sem Intl: tudo em epoch ms e componentes UTC deslocados.

const DAY_MS = 86_400_000;

function pad(n: number, width: number): string {
  let s = String(n);
  while (s.length < width) s = '0' + s;
  return s;
}

/** AAAA-MM-DD do instante, já deslocado para a hora local. */
export function dayString(at: number, offsetMinutes: number): string {
  const d = new Date(at + offsetMinutes * 60_000);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}

/** 'AAAA-MM-DD' → epoch ms da meia-noite UTC daquele dia, ou null. */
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

/** Instante ISO 8601 com fuso ('2026-12-07T00:00:00-03:00' ou '...Z') → epoch ms, ou null. */
export function parseInstant(text: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const t = Date.parse(text);
  return Number.isFinite(t) ? t : null;
}

/** Meia-noite local (em epoch ms) do dia local 'AAAA-MM-DD'. */
export function startOfLocalDayFromString(day: string, offsetAt: (at: number) => number): number | null {
  const utcMidnight = parseDay(day);
  if (utcMidnight === null) return null;
  // Primeiro chute com o deslocamento do meio-dia; depois corrige pelo deslocamento do próprio instante.
  let guess = utcMidnight - offsetAt(utcMidnight + DAY_MS / 2) * 60_000;
  guess = utcMidnight - offsetAt(guess) * 60_000;
  return guess;
}

/** Meia-noite local do dia em que o instante cai. */
export function startOfLocalDay(at: number, offsetAt: (at: number) => number): number {
  const day = dayString(at, offsetAt(at));
  return startOfLocalDayFromString(day, offsetAt) ?? at;
}

/** Dia seguinte, em texto. */
export function nextDay(day: string): string {
  const t = parseDay(day);
  return t === null ? day : dayString(t + DAY_MS, 0);
}

/** 'AAAA-MM-DD' → 'DD/MM'. */
export function shortBrDate(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export { DAY_MS };
