// Cap for each run (docs/12, section 7; D18 and D38): calls, time, tokens and the plan limit.

export const AI_TIME_LIMIT_MS = 90_000;
/** Margin over the high end of the estimate, after a "yes" (D38): the run never spends much more than was shown. */
export const ESTIMATE_MARGIN = 1.5;

export interface Budget {
  maxCalls: number;
  calls: number;
  startedAt: number;
  /** Infinity after a "yes" with the estimate on screen: the reading runs in steps and Claude Code stays free. */
  timeLimitMs: number;
  /** Tokens (input and output) the run may spend; Infinity when only the calls and the time count. */
  maxTokens: number;
}

/** Per-run limits of D18: 12 calls (from settings) and 90 seconds. */
export function newBudget(maxCalls: number, now: number): Budget {
  return { maxCalls: Math.max(0, Math.floor(maxCalls)), calls: 0, startedAt: now, timeLimitMs: AI_TIME_LIMIT_MS, maxTokens: Number.POSITIVE_INFINITY };
}

/** After a "yes" with the estimate on screen (D38): the ceiling is the estimate plus a margin; no time limit. */
export function estimateBudget(estimate: { calls: number; tokens: { high: number } }, now: number): Budget {
  return {
    maxCalls: Math.ceil(estimate.calls * ESTIMATE_MARGIN) + 2,
    calls: 0,
    startedAt: now,
    timeLimitMs: Number.POSITIVE_INFINITY,
    maxTokens: Math.ceil(estimate.tokens.high * ESTIMATE_MARGIN),
  };
}

export function canCall(b: Budget, now: number, spentTokens = 0): boolean {
  return b.calls < b.maxCalls && now - b.startedAt < b.timeLimitMs && spentTokens < b.maxTokens;
}

/** Plan limit above the cap in any window Claude reported. With no reading: does not block. */
export function planTooHigh(limits: readonly { kind: string; percentUsed: number }[], skipAbovePct: number): boolean {
  return limits.some((l) => (l.kind === 'five_hour' || l.kind === 'seven_day') && l.percentUsed >= skipAbovePct);
}
