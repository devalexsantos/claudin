// Estimate shown before the AI analyses (D38; docs/12, section 3.1.3). Computed by the program from what would be
// sent, never by the AI. A range, never a single number: how much the model thinks is not known in advance.
import type { Locale } from '../model/locale';
import type { AiAnalysisId, AiTier, PerConversation } from './types';
import { DEFAULT_PER_CONVERSATION, THINKING_ROOM_TOKENS } from './types';
import type { SessionFacts } from './labels';
import { EXCERPT_LIMITS } from './excerpts';
import { LABELS_SYSTEM, labelsStatic, labelsTokensPerConversation } from './prompts/labels';
import { WEEK_MAX_TOKENS } from './prompts/week';
import { RULES_MAX_TOKENS } from './prompts/rules';
import { TRANSLATE_MAX_TOKENS } from './prompts/translate';
import { usageCost } from './usage';

/** Characters per token of what people type in Portuguese and English: a fixed, rounded ratio. */
export const CHARS_PER_TOKEN = 3.5;
/** Input of each analysis that is not a label batch (week reading, rules, translation): numbers and short lists. */
const OTHER_INPUT_TOKENS = 3_000;
/** Low end with no history: typed requests can be short, so only this share of the excerpt cap is counted. */
const SHORT_REQUESTS_SHARE = 0.15;

export interface AiEstimate {
  conversations: number;
  calls: number;
  /** Input part of the range (what is sent), already in `tokens`. */
  input: { low: number; high: number };
  tokens: { low: number; high: number };
  /** List-price equivalent, only to turn the tokens into a share of the plan. Never shown (D36). */
  costUsd: { low: number; high: number } | null;
}

/** Same batching as the label step: up to 8 conversations, and up to 30 thousand characters, per call. */
function batchesOf(chars: readonly number[]): number {
  let batches = 0;
  let n = 0;
  let size = 0;
  for (const c of chars) {
    if (n > 0 && (n >= EXCERPT_LIMITS.batchConversations || size + c > EXCERPT_LIMITS.batchChars)) {
      batches += 1;
      n = 0;
      size = 0;
    }
    n += 1;
    size += c;
  }
  return batches + (n > 0 ? 1 : 0);
}

/**
 * `past`: tokens and calls of recent runs (ai/usage.json). With it, the range comes from what each call actually
 * sent and the model actually wrote, kept under the caps; without it, from the caps with a fixed spread.
 */
export function estimateAnalyses(input: { queue: readonly SessionFacts[]; locale: Locale; tier: AiTier; disabled: readonly AiAnalysisId[]; past?: { calls: number; input: number; output: number } | null; perConversation?: PerConversation }): AiEstimate {
  const per = input.perConversation ?? DEFAULT_PER_CONVERSATION;
  const off = new Set(input.disabled);
  const wantsLabels = (['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8', 'i9'] as const).some((id) => !off.has(id));
  const queue = wantsLabels ? input.queue : [];
  // Each conversation sends at most 5 thousand characters of what was typed, at most 500 per request.
  const chars = queue.map((s) => Math.min(EXCERPT_LIMITS.conversationChars, Math.max(1, s.prompts) * EXCERPT_LIMITS.promptChars));
  const labelCalls = batchesOf(chars);
  const fixed = (labelsStatic(input.locale, per).length + LABELS_SYSTEM.length) / CHARS_PER_TOKEN;
  const sent = chars.reduce((a, c) => a + c, 0) / CHARS_PER_TOKEN;
  const others = (off.has('i1') ? 0 : 1) + (off.has('i8') ? 0 : 1) + (off.has('i10') || input.locale !== 'pt-BR' ? 0 : 1);
  const othersOut = (off.has('i1') ? 0 : WEEK_MAX_TOKENS) + (off.has('i8') ? 0 : RULES_MAX_TOKENS) + (off.has('i10') || input.locale !== 'pt-BR' ? 0 : TRANSLATE_MAX_TOKENS);
  // Caps: excerpts whole, full replies, a quarter of the thinking room in each call. Low with no history: short
  // requests, half the replies.
  const calls = labelCalls + others;
  const capIn = labelCalls * fixed + sent + others * OTHER_INPUT_TOKENS;
  const capOut = queue.length * labelsTokensPerConversation(per) + othersOut + calls * THINKING_ROOM_TOKENS * 0.25;
  const past = input.past && input.past.calls > 0 ? input.past : null;
  const inputLow = past ? Math.min(capIn, calls * (past.input / past.calls) * 0.6) : labelCalls * fixed + sent * SHORT_REQUESTS_SHARE + others * OTHER_INPUT_TOKENS;
  const inputHigh = past ? Math.min(capIn, calls * (past.input / past.calls) * 1.6) : capIn;
  const outputLow = past ? Math.min(capOut, calls * (past.output / past.calls) * 0.6) : queue.length * labelsTokensPerConversation(per) * 0.5 + othersOut * 0.5;
  const outputHigh = past ? Math.min(capOut, calls * (past.output / past.calls) * 1.6) : capOut;
  const round = (n: number) => Math.max(0, Math.round(n / 1000) * 1000);
  const low = { input: round(inputLow), output: round(outputLow) };
  const high = { input: round(inputHigh), output: round(outputHigh) };
  const model = input.tier === 'balanced' ? 'claude-sonnet-5-5' : 'claude-haiku-5-5';
  const cost = (t: { input: number; output: number }) => usageCost(model, { input: t.input, output: t.output, cacheRead: 0, cacheWrite: 0 });
  const cLow = cost(low);
  const cHigh = cost(high);
  return {
    conversations: queue.length,
    calls,
    input: { low: low.input, high: Math.max(low.input, high.input) },
    tokens: { low: low.input + low.output, high: Math.max(low.input + low.output, high.input + high.output) },
    costUsd: cLow === null || cHigh === null ? null : { low: cLow, high: cHigh },
  };
}

/**
 * Rough share of a plan window (D38): the window's list-price equivalent so far, divided by the share Claude Code
 * reports as used, gives the equivalent of 1% of the window; the estimate is set against it. The limit does not
 * weigh every model and cached token the same, so the result is a rounded range, shown with "about". Null when the
 * window is too little used to divide by (under 5%), or there is nothing to compare.
 */
export function planShare(estimateUsd: { low: number; high: number } | null, windowUsd: number, usedPct: number): { low: number; high: number } | null {
  if (!estimateUsd || usedPct < 5 || windowUsd <= 0) return null;
  const perPct = windowUsd / usedPct;
  const low = Math.floor(estimateUsd.low / perPct);
  const high = Math.max(low + 1, Math.ceil(estimateUsd.high / perPct));
  return { low, high };
}

/** List-price equivalent of the days from `fromDay` on, all projects; null when some day could not be priced. */
export function windowUsd(days: readonly { day: string; byProject: readonly { costUsd: number | null }[] }[], fromDay: string): number | null {
  let sum = 0;
  for (const d of days) {
    if (d.day < fromDay) continue;
    for (const p of d.byProject) {
      if (p.costUsd === null) return null;
      sum += p.costUsd;
    }
  }
  return sum;
}
