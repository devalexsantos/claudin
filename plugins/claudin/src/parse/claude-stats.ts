// `stats-cache.json` (docs/03, section 2.1): A5 and the days with origin `claude-stats`. Pure.
// Shape checked on the Mac on 14/12/2026 (version 2). A field without the expected type counts as null.
import type { AllTime, ClaudeStatsDay } from '../model/claude-own';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

export function parseStatsCache(raw: unknown): { allTime: AllTime; days: ClaudeStatsDay[] } | null {
  if (!isObj(raw)) return null;
  const hours = isObj(raw['hourCounts']) ? raw['hourCounts'] : {};
  const busiestHours = Object.entries(hours)
    .map(([h, n]) => ({ h: Number(h), n: num(n) ?? 0 }))
    .filter((x) => Number.isInteger(x.h) && x.h >= 0 && x.h <= 23 && x.n > 0)
    .sort((a, b) => b.n - a.n || a.h - b.h)
    .slice(0, 3)
    .map((x) => x.h);
  const days: ClaudeStatsDay[] = [];
  if (Array.isArray(raw['dailyActivity'])) {
    for (const d of raw['dailyActivity']) {
      if (!isObj(d)) continue;
      const date = day(d['date']);
      if (!date) continue;
      days.push({ date, sessions: num(d['sessionCount']) ?? 0, messages: num(d['messageCount']) ?? 0, toolCalls: num(d['toolCallCount']) ?? 0 });
    }
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    allTime: {
      firstSessionDate: day(raw['firstSessionDate']),
      totalSessions: num(raw['totalSessions']),
      totalMessages: num(raw['totalMessages']),
      busiestHours,
      computedUntil: day(raw['lastComputedDate']),
    },
    days,
  };
}
