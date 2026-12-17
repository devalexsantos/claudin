// D38 (docs/12, section 3.1): the estimate shown before the AI analyses, the period the AI reads and the ceiling.
// All from the program, never from the AI. Made-up conversations only.
import { describe, expect, test } from 'vitest';
import { CHARS_PER_TOKEN, estimateAnalyses, planShare, windowUsd } from '../../../plugins/claudin/src/ai/estimate';
import { AI_WINDOW_MAX_DAYS, aiWindowOf, labelQueue } from '../../../plugins/claudin/src/ai/labels';
import type { SessionFacts } from '../../../plugins/claudin/src/ai/labels';
import { EXCERPT_LIMITS, excerptChars, excerptOf } from '../../../plugins/claudin/src/ai/excerpts';
import type { Excerpt } from '../../../plugins/claudin/src/ai/excerpts';
import { LABELS_SYSTEM, labelsDynamic, labelsStatic } from '../../../plugins/claudin/src/ai/prompts/labels';
import { ESTIMATE_MARGIN, canCall, estimateBudget, newBudget } from '../../../plugins/claudin/src/ai/budget';
import { NOW } from './helpers';

const DAY = 86_400_000;
const LABELS = { secret: '[segredo]', email: '[email]', number: '[número]' };
const facts = (n: number, prompts: number, at = NOW - DAY): SessionFacts[] => Array.from({ length: n }, (_, i) => ({
  sessionId: `s${i}`, projectId: 'p', startedAt: at - i * 60_000, lastAt: at - i * 60_000 + 1, prompts, costByPeriod: {}, costByDay: {},
}));

/** What the label step really sends for these conversations: same excerpts, same batches, same instructions. */
function sentChars(sessions: readonly SessionFacts[], promptLength: number): { chars: number; batches: number } {
  const excerpts = sessions.map((s) => excerptOf(s.sessionId, 'A', Array.from({ length: s.prompts }, (_, k) => `pedido ${k} `.padEnd(promptLength, 'x')), LABELS));
  const batches: Excerpt[][] = [];
  let cur: Excerpt[] = [];
  let size = 0;
  for (const e of excerpts) {
    const c = excerptChars(e);
    if (cur.length > 0 && (cur.length >= EXCERPT_LIMITS.batchConversations || size + c > EXCERPT_LIMITS.batchChars)) { batches.push(cur); cur = []; size = 0; }
    cur.push(e);
    size += c;
  }
  if (cur.length > 0) batches.push(cur);
  const chars = batches.reduce((a, b) => a + LABELS_SYSTEM.length + labelsStatic('en').length + labelsDynamic(b, new Map()).length, 0);
  return { chars, batches: batches.length };
}

describe('the estimate (docs/12, section 3.1.3)', () => {
  // Only the labels: the week reading, the rules and the translation add a fixed part, tested apart.
  const onlyLabels = ['i1', 'i8', 'i10'] as const;
  for (const [what, prompts, length] of [['long requests', 12, 900], ['short requests', 6, 90], ['a few medium requests', 3, 300]] as const) {
    test(`its input part matches what is sent, within a tolerance: ${what}`, () => {
      const queue = facts(19, prompts);
      const e = estimateAnalyses({ queue, locale: 'en', tier: 'fast', disabled: [...onlyLabels] });
      const real = sentChars(queue, length);
      expect(e.calls).toBe(real.batches);
      const tokens = real.chars / CHARS_PER_TOKEN;
      expect(tokens).toBeGreaterThanOrEqual(e.input.low * 0.9);
      expect(tokens).toBeLessThanOrEqual(e.input.high * 1.1);
    });
  }
  test('a range, never a single number; the output part comes from past runs when there are enough', () => {
    const queue = facts(20, 8);
    const fixed = estimateAnalyses({ queue, locale: 'pt-BR', tier: 'fast', disabled: [] });
    expect(fixed.tokens.high).toBeGreaterThan(fixed.tokens.low);
    expect(fixed.calls).toBe(3 + 3);
    const past = estimateAnalyses({ queue, locale: 'pt-BR', tier: 'fast', disabled: [], past: { calls: 10, input: 40_000, output: 3_000 } });
    expect(past.tokens.low).toBeLessThan(past.tokens.high);
    expect(past.tokens.high).toBeLessThanOrEqual(fixed.tokens.high);
  });
  test('nothing left to read: only the summary analyses count', () => {
    const e = estimateAnalyses({ queue: [], locale: 'en', tier: 'fast', disabled: [] });
    expect(e.conversations).toBe(0);
    expect(e.calls).toBe(2);
    expect(e.tokens.high).toBeGreaterThan(0);
  });
  test('the share of the plan: a rounded range, only when the window was used enough to divide by', () => {
    expect(planShare({ low: 0.5, high: 1.5 }, 20, 40)).toEqual({ low: 1, high: 3 });
    expect(planShare({ low: 0.01, high: 0.02 }, 20, 40)).toEqual({ low: 0, high: 1 });
    expect(planShare({ low: 0.5, high: 1.5 }, 20, 4)).toBeNull();
    expect(planShare(null, 20, 40)).toBeNull();
    expect(windowUsd([{ day: '2026-12-01', byProject: [{ costUsd: 5 }] }, { day: '2026-12-10', byProject: [{ costUsd: 2 }, { costUsd: 1 }] }], '2026-12-08')).toBe(3);
    expect(windowUsd([{ day: '2026-12-10', byProject: [{ costUsd: null }] }], '2026-12-08')).toBeNull();
  });
});

describe('the period the AI reads (docs/12, section 3.1.4)', () => {
  test('plain /claudin: the last 30 days', () => {
    expect(aiWindowOf(NOW, null)).toEqual({ from: NOW - 30 * DAY, to: NOW });
  });
  test('a custom period: up to its last 90 days, never past now, never older than 90 days', () => {
    const year = aiWindowOf(NOW, { from: NOW - 365 * DAY, to: NOW });
    expect(year).toEqual({ from: NOW - AI_WINDOW_MAX_DAYS * DAY, to: NOW });
    expect(aiWindowOf(NOW, { from: NOW - 10 * DAY, to: NOW + 5 * DAY })).toEqual({ from: NOW - 10 * DAY, to: NOW });
    expect(aiWindowOf(NOW, { from: NOW - 200 * DAY, to: NOW - 120 * DAY })).toBeNull();
    const old = aiWindowOf(NOW, { from: NOW - 200 * DAY, to: NOW - 60 * DAY });
    expect(old).toEqual({ from: NOW - 90 * DAY, to: NOW - 60 * DAY });
  });
  test('the queue holds only conversations of the window, and none whose label would be dropped right away', () => {
    const inside = facts(2, 3, NOW - 40 * DAY);
    const recent = facts(1, 3, NOW - DAY).map((f) => ({ ...f, sessionId: 'recent' }));
    const tooOld = facts(1, 3, NOW - 95 * DAY).map((f) => ({ ...f, sessionId: 'old', lastAt: NOW - 40 * DAY }));
    const all = [...inside, ...recent, ...tooOld];
    const q30 = labelQueue(all, new Map(), NOW);
    expect([...q30.first, ...q30.rest].map((f) => f.sessionId)).toEqual(['recent']);
    const q90 = labelQueue(all, new Map(), NOW, { from: NOW - 90 * DAY, to: NOW });
    expect([...q90.first, ...q90.rest].map((f) => f.sessionId).sort()).toEqual(['recent', 's0', 's1']);
  });
});

describe('the ceiling after a "yes" (docs/12, section 3.1.6)', () => {
  test('the estimate plus a margin, in calls and tokens; no time limit', () => {
    const b = estimateBudget({ calls: 4, tokens: { high: 100_000 } }, NOW);
    expect(b.maxTokens).toBe(100_000 * ESTIMATE_MARGIN);
    expect(canCall(b, NOW + 60 * 60_000, 0)).toBe(true);
    expect(canCall(b, NOW, 100_000 * ESTIMATE_MARGIN)).toBe(false);
    b.calls = b.maxCalls;
    expect(canCall(b, NOW, 0)).toBe(false);
  });
  test('without the question, the per-run limits of D18 stay: 12 calls and 90 seconds', () => {
    const b = newBudget(12, NOW);
    expect(canCall(b, NOW + 89_000, 10_000_000)).toBe(true);
    expect(canCall(b, NOW + 90_000, 0)).toBe(false);
  });
});
