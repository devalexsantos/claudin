// Trechos do que a pessoa digitou (docs/12, seção 4.2). Primeiro limpa, depois corta: um segredo nunca
// fica pela metade num corte. Os trechos vivem só em memória durante a chamada.
import type { RedactLabels } from './redact';
import { redact } from './redact';

export const EXCERPT_LIMITS = {
  head: 4, tail: 4, middle: 4,
  promptChars: 500,
  conversationChars: 5000,
  batchConversations: 8,
  batchChars: 30_000,
} as const;

export const CUT_MARK = '[…]';

/** Até 12 pedidos: os 4 primeiros, os 4 últimos e 4 espaçados no meio. Devolve as posições, em ordem. */
export function pickPrompts(count: number): number[] {
  const { head, tail, middle } = EXCERPT_LIMITS;
  if (count <= head + tail + middle) return Array.from({ length: count }, (_, i) => i);
  const out = new Set<number>();
  for (let i = 0; i < head; i++) out.add(i);
  for (let i = count - tail; i < count; i++) out.add(i);
  const from = head;
  const span = count - tail - head;
  for (let k = 0; k < middle; k++) out.add(from + Math.floor(((k + 0.5) * span) / middle));
  return [...out].sort((a, b) => a - b);
}

/** Corta em `max` caracteres: 70% do começo, o marcador e o resto do fim (500 → 350 + […] + 150). */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.7);
  const tail = max - head;
  return text.slice(0, head) + CUT_MARK + text.slice(text.length - tail);
}

export interface Excerpt {
  sessionId: string;
  /** "A", "B"…: nome neutro do projeto, nunca o nome real. */
  projectLabel: string;
  /** Quantos pedidos a conversa tem. */
  total: number;
  /** Trechos mostrados, já limpos e cortados. */
  items: string[];
}

export function excerptOf(sessionId: string, projectLabel: string, prompts: readonly string[], labels: RedactLabels): Excerpt {
  const picked = pickPrompts(prompts.length).map((i) => redact(prompts[i] as string, labels));
  const per = Math.min(EXCERPT_LIMITS.promptChars, Math.floor(EXCERPT_LIMITS.conversationChars / Math.max(1, picked.length)));
  return { sessionId, projectLabel, total: prompts.length, items: picked.map((t) => cutText(t, per)) };
}

export function excerptChars(e: Excerpt): number {
  return e.items.reduce((s, t) => s + t.length, 0);
}

/** Lotes de até 8 conversas ou 30 mil caracteres, o que vier primeiro. A ordem de entrada é mantida. */
export function batches(list: readonly Excerpt[]): Excerpt[][] {
  const out: Excerpt[][] = [];
  let cur: Excerpt[] = [];
  let chars = 0;
  for (const e of list) {
    const c = excerptChars(e);
    if (cur.length > 0 && (cur.length >= EXCERPT_LIMITS.batchConversations || chars + c > EXCERPT_LIMITS.batchChars)) {
      out.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(e);
    chars += c;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/** "A", "B", …, "Z", "AA"… */
export function projectLetter(n: number): string {
  let s = '';
  let k = n;
  do { s = String.fromCharCode(65 + (k % 26)) + s; k = Math.floor(k / 26) - 1; } while (k >= 0);
  return s;
}
