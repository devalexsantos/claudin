// Assuntos estáveis por projeto (docs/12, seção 5.5): até 30 por projeto; sai o que não aparece há 90 dias.
// Comparação sem diferenciar maiúsculas nem acentos; o primeiro jeito de escrever é o que fica.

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

/** Os assuntos em uso de um projeto, para mandar na chamada. */
export function topicsOf(f: TopicsFile, projectId: string, now: number): string[] {
  return (f.byProject[projectId] ?? []).filter((e) => now - e.lastSeenAt <= TOPIC_TTL_DAYS * 86_400_000).map((e) => e.topic);
}

/**
 * Registra o assunto devolvido para uma conversa. Devolve a grafia que vale (a já existente, se houver).
 * Muda `f` no lugar.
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
