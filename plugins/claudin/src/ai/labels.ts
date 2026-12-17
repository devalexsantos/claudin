// Stage 1: which conversations to label and in what order (docs/12, section 5.1), and where each label lives.
import type { ConversationLabel, PerConversation, RiskyAsk, WorkType } from './types';
import { DEFAULT_PER_CONVERSATION, RISKY_ASKS, WORK_TYPES, isPerConversation } from './types';
import { LABEL_VERSION } from './prompts/version';

/** What the program knows about each main conversation, with no content. */
export interface SessionFacts {
  sessionId: string;
  projectId: string;
  startedAt: number;
  lastAt: number;
  /** Typed requests (from the reader's timeline). */
  prompts: number;
  /** Equivalent cost per period and per local day, to sum by topic. */
  costByPeriod: Record<string, number>;
  costByDay: Record<string, number>;
}

export const RELABEL_MIN_NEW_PROMPTS = 5;
export const RELABEL_MIN_AGE_MS = 24 * 3_600_000;
export const LABEL_TTL_DAYS = 90;

/** `perConversation` (D39): a label made with a smaller limit than the one chosen now is read again. */
export function needsLabel(s: SessionFacts, label: ConversationLabel | undefined, now: number, perConversation: PerConversation = DEFAULT_PER_CONVERSATION): boolean {
  if (s.prompts < 2) return false;
  if (!label || label.labelVersion !== LABEL_VERSION) return true;
  if (label.perConversation < perConversation) return true;
  return s.prompts - label.promptsSeen >= RELABEL_MIN_NEW_PROMPTS && now - label.labeledAt >= RELABEL_MIN_AGE_MS;
}

/** Longest stretch the AI reads (D38): labels are kept 90 days, so older conversations would be read for nothing. */
export const AI_WINDOW_MAX_DAYS = LABEL_TTL_DAYS;

/**
 * The instants the AI reads conversations from (D38). Plain `/claudin`: the last 30 days. A custom period: its last
 * 90 days, and never older than 90 days before now. Null when nothing of the period can be read.
 */
export function aiWindowOf(now: number, custom: { from: number; to: number } | null): { from: number; to: number } | null {
  const oldest = now - AI_WINDOW_MAX_DAYS * 86_400_000;
  if (!custom) return { from: now - 30 * 86_400_000, to: now };
  const to = Math.min(custom.to, now);
  const from = Math.max(custom.from, to - AI_WINDOW_MAX_DAYS * 86_400_000, oldest);
  return from < to ? { from, to } : null;
}

/** Conversations of the window that still need a label (the queue, in no order). */
export function toLabel(sessions: readonly SessionFacts[], labels: ReadonlyMap<string, ConversationLabel>, now: number, window: { from: number; to: number }, perConversation: PerConversation = DEFAULT_PER_CONVERSATION): SessionFacts[] {
  // A label is dropped 90 days after the conversation started (io/ai-files.ts): an older start would be read for nothing.
  const kept = now - LABEL_TTL_DAYS * 86_400_000;
  return sessions.filter((s) => s.lastAt >= window.from && s.startedAt < window.to && s.startedAt > kept && needsLabel(s, labels.get(s.sessionId), now, perConversation));
}

/**
 * Label queue: first the conversations of the last 7 days of the window, from the most to the least expensive; then
 * the rest of the window. Tie: the most recent first, then the id (same order in every run).
 */
export function labelQueue(sessions: readonly SessionFacts[], labels: ReadonlyMap<string, ConversationLabel>, now: number, window: { from: number; to: number } = { from: now - 30 * 86_400_000, to: now }, perConversation: PerConversation = DEFAULT_PER_CONVERSATION): { first: SessionFacts[]; rest: SessionFacts[] } {
  const week = window.to - 7 * 86_400_000;
  const todo = toLabel(sessions, labels, now, window, perConversation);
  const cost = (s: SessionFacts) => s.costByPeriod['30d'] ?? 0;
  const order = (a: SessionFacts, b: SessionFacts) => cost(b) - cost(a) || b.lastAt - a.lastAt || a.sessionId.localeCompare(b.sessionId);
  return {
    first: todo.filter((s) => s.lastAt >= week).sort(order),
    rest: todo.filter((s) => s.lastAt < week).sort(order),
  };
}

/** Month (YYYY-MM, UTC) of the file where a conversation's label lives. */
export function labelMonth(startedAt: number): string {
  return new Date(startedAt).toISOString().slice(0, 7);
}

export interface LabelsFile { schemaVersion: 1; labels: ConversationLabel[] }

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}(?![\s\S])/;
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max && !/[\u0000-\u001F\u2028\u2029]/.test(v) ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** Tolerant reading: an odd entry is discarded (and will be labeled again). */
export function parseLabelsFile(raw: unknown): ConversationLabel[] {
  if (typeof raw !== 'object' || raw === null) return [];
  const list = (raw as Record<string, unknown>)['labels'];
  if (!Array.isArray(list)) return [];
  const out: ConversationLabel[] = [];
  for (const x of list) {
    if (typeof x !== 'object' || x === null) continue;
    const o = x as Record<string, unknown>;
    const sessionId = typeof o['sessionId'] === 'string' && SAFE_ID.test(o['sessionId']) ? o['sessionId'] : null;
    const projectId = typeof o['projectId'] === 'string' && SAFE_ID.test(o['projectId']) ? o['projectId'] : null;
    const topic = str(o['topic'], 40);
    const workType = WORK_TYPES.includes(o['workType'] as WorkType) ? (o['workType'] as WorkType) : null;
    const nums = ['startedAt', 'labelVersion', 'labeledAt', 'promptsSeen', 'corrections', 'vague'].map((k) => int(o[k]));
    if (!sessionId || !projectId || !topic || !workType || nums.some((n) => n === null)) continue;
    const [startedAt, labelVersion, labeledAt, promptsSeen, corrections, vague] = nums as number[];
    // D39: labels from before it carry no limit and were made with 3.
    const perConversation = isPerConversation(o['perConversation']) ? o['perConversation'] : DEFAULT_PER_CONVERSATION;
    const repeated = Array.isArray(o['repeated']) ? o['repeated'].flatMap((r) => {
      const g = str((r as Record<string, unknown>)?.['gist'], 90); const t = int((r as Record<string, unknown>)?.['times']);
      return g && t ? [{ gist: g, times: t }] : [];
    }).slice(0, perConversation) : [];
    const rules = Array.isArray(o['standingRules']) ? o['standingRules'].flatMap((r) => { const t = str(r, 90); return t ? [t] : []; }).slice(0, perConversation) : [];
    const risky = Array.isArray(o['riskyAsks']) ? o['riskyAsks'].filter((r): r is RiskyAsk => RISKY_ASKS.includes(r as RiskyAsk)) : [];
    const ex = o['example'] as Record<string, unknown> | null | undefined;
    const example = ex && typeof ex === 'object' && str(ex['original'], 500) && str(ex['better'], 300) && str(ex['why'], 160)
      ? { original: ex['original'] as string, better: ex['better'] as string, why: ex['why'] as string } : null;
    out.push({
      sessionId, projectId, startedAt: startedAt as number, labelVersion: labelVersion as number,
      modelId: str(o['modelId'], 80) ?? 'unknown', labeledAt: labeledAt as number, promptsSeen: promptsSeen as number,
      topic, workType, repeated, corrections: corrections as number, vague: vague as number, standingRules: rules,
      unfinished: str(o['unfinished'], 120), riskyAsks: risky, example, perConversation,
    });
  }
  return out;
}
