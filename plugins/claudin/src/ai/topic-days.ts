// Cost per topic and per day, for Evolution (docs/12, section 6). A day that still has history is
// recomputed; older ones stay as they were; at most 400 days.
import type { ConversationLabel } from './types';
import type { SessionFacts } from './labels';

export const TOPIC_DAYS_MAX = 400;

export interface TopicDayEntry { projectId: string; topic: string; costUsd: number }
export type TopicDays = Record<string, TopicDayEntry[]>;

const DAY = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;

export function parseTopicDays(raw: unknown): TopicDays {
  const out: TopicDays = {};
  const days = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['days'] : null;
  if (typeof days !== 'object' || days === null) return out;
  for (const [d, list] of Object.entries(days as Record<string, unknown>)) {
    if (!DAY.test(d) || !Array.isArray(list)) continue;
    out[d] = list.flatMap((x) => {
      const o = x as Record<string, unknown>;
      return typeof o?.['projectId'] === 'string' && typeof o['topic'] === 'string' && o['topic'].length <= 40 && typeof o['costUsd'] === 'number'
        ? [{ projectId: o['projectId'], topic: o['topic'], costUsd: o['costUsd'] }] : [];
    });
  }
  return out;
}

/** Recomputes the days from `firstHistoryDay` with the conversations and labels; earlier ones stay. */
export function updateTopicDays(stored: TopicDays, sessions: readonly SessionFacts[], labels: ReadonlyMap<string, ConversationLabel>, firstHistoryDay: string | null): TopicDays {
  const out: TopicDays = {};
  for (const [d, list] of Object.entries(stored)) if (firstHistoryDay !== null && d < firstHistoryDay) out[d] = list;
  const acc = new Map<string, Map<string, TopicDayEntry>>();
  for (const s of sessions) {
    const l = labels.get(s.sessionId);
    if (!l) continue;
    for (const [d, cost] of Object.entries(s.costByDay)) {
      if (firstHistoryDay !== null && d < firstHistoryDay) continue;
      const day = acc.get(d) ?? new Map<string, TopicDayEntry>();
      const k = `${s.projectId}\u0000${l.topic}`;
      const e = day.get(k) ?? { projectId: s.projectId, topic: l.topic, costUsd: 0 };
      e.costUsd += cost;
      day.set(k, e);
      acc.set(d, day);
    }
  }
  for (const [d, m] of acc) out[d] = [...m.values()].map((e) => ({ ...e, costUsd: Math.round(e.costUsd * 1e6) / 1e6 })).sort((a, b) => b.costUsd - a.costUsd || a.topic.localeCompare(b.topic));
  const keep = Object.keys(out).sort().slice(-TOPIC_DAYS_MAX);
  return Object.fromEntries(keep.map((d) => [d, out[d] as TopicDayEntry[]]));
}

/** Month by month, by topic (and project in the global scope). */
export function topicTrend(td: TopicDays, projectId: string | null): { month: string; projectId: string | null; topic: string; costUsd: number }[] {
  const acc = new Map<string, { month: string; projectId: string | null; topic: string; costUsd: number }>();
  for (const [d, list] of Object.entries(td)) {
    for (const e of list) {
      if (projectId !== null && e.projectId !== projectId) continue;
      const month = d.slice(0, 7);
      const k = `${month}\u0000${e.projectId}\u0000${e.topic}`;
      const x = acc.get(k) ?? { month, projectId: projectId === null ? e.projectId : null, topic: e.topic, costUsd: 0 };
      x.costUsd += e.costUsd;
      acc.set(k, x);
    }
  }
  return [...acc.values()].map((x) => ({ ...x, costUsd: Math.round(x.costUsd * 100) / 100 }))
    .sort((a, b) => a.month.localeCompare(b.month) || b.costUsd - a.costUsd || a.topic.localeCompare(b.topic));
}
