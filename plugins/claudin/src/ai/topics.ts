// Stable topics per project (docs/12, section 5.5): up to 30 per project; whatever has not appeared in 90 days goes.
// Comparison ignores case and accents; the first spelling is the one that stays.

export const MAX_TOPICS = 30;
export const TOPIC_TTL_DAYS = 90;

export interface TopicEntry { topic: string; lastSeenAt: number }
export interface TopicsFile { schemaVersion: 1; byProject: Record<string, TopicEntry[]> }

export function emptyTopics(): TopicsFile {
  return { schemaVersion: 1, byProject: {} };
}

export function topicKey(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function parseTopics(raw: unknown): TopicsFile {
  const out = emptyTopics();
  if (typeof raw !== 'object' || raw === null) return out;
  const by = (raw as Record<string, unknown>)['byProject'];
  if (typeof by !== 'object' || by === null) return out;
  for (const [pid, list] of Object.entries(by as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_-]{1,64}(?![\s\S])/.test(pid) || !Array.isArray(list)) continue;
    const ok: TopicEntry[] = [];
    for (const e of list) {
      const o = e as Record<string, unknown>;
      if (typeof o?.['topic'] === 'string' && o['topic'].length <= 40 && typeof o['lastSeenAt'] === 'number') ok.push({ topic: o['topic'], lastSeenAt: o['lastSeenAt'] });
    }
    out.byProject[pid] = ok.slice(0, MAX_TOPICS);
  }
  return out;
}

/** The topics in use in a project, to send in the call. */
export function topicsOf(f: TopicsFile, projectId: string, now: number): string[] {
  return (f.byProject[projectId] ?? []).filter((e) => now - e.lastSeenAt <= TOPIC_TTL_DAYS * 86_400_000).map((e) => e.topic);
}

/**
 * Records the topic returned for a conversation. Returns the spelling that applies (the existing one, if any).
 * Changes `f` in place.
 */
export function useTopic(f: TopicsFile, projectId: string, topic: string, at: number, now: number): string {
  const fresh = (f.byProject[projectId] ?? []).filter((e) => now - e.lastSeenAt <= TOPIC_TTL_DAYS * 86_400_000);
  const k = topicKey(topic);
  const found = fresh.find((e) => topicKey(e.topic) === k);
  if (found) {
    found.lastSeenAt = Math.max(found.lastSeenAt, at);
  } else {
    fresh.push({ topic, lastSeenAt: at });
  }
  fresh.sort((a, b) => b.lastSeenAt - a.lastSeenAt || a.topic.localeCompare(b.topic));
  f.byProject[projectId] = fresh.slice(0, MAX_TOPICS);
  return found ? found.topic : topic;
}
