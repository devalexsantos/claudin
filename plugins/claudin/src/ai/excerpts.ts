// Excerpts of what the person typed (docs/12, section 4.2). Clean first, then cut: a secret is never
// left half-way through a cut. The excerpts live only in memory during the call.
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

/** Up to 12 requests: the first 4, the last 4 and 4 spaced out in the middle. Returns the positions, in order. */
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

/** Cuts at `max` characters: 70% from the start, the marker and the rest from the end (500 → 350 + […] + 150). */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.7);
  const tail = max - head;
  return text.slice(0, head) + CUT_MARK + text.slice(text.length - tail);
}

export interface Excerpt {
  sessionId: string;
  /** "A", "B"…: neutral project name, never the real name. */
  projectLabel: string;
  /** How many requests the conversation has. */
  total: number;
  /** Excerpts shown, already cleaned and cut. */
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

/** Batches of up to 8 conversations or 30,000 characters, whichever comes first. Input order is kept. */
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
