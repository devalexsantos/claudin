// Merging lines with the same message.id (docs/03, section 1.4, rule 1).
import type { ModelCall, TokenCounts, ToolUse } from '../model/types';
import { contextOf } from './session-line';

function maxTokens(a: TokenCounts, b: TokenCounts): TokenCounts {
  return {
    input: Math.max(a.input, b.input),
    cacheWrite5m: Math.max(a.cacheWrite5m, b.cacheWrite5m),
    cacheWrite1h: Math.max(a.cacheWrite1h, b.cacheWrite1h),
    cacheRead: Math.max(a.cacheRead, b.cacheRead),
    output: Math.max(a.output, b.output),
  };
}

function mergeTools(a: ToolUse[], b: ToolUse[]): ToolUse[] {
  const byId = new Map<string, ToolUse>();
  for (const t of a) byId.set(t.id, { ...t });
  for (const t of b) {
    const prev = byId.get(t.id);
    if (!prev) {
      byId.set(t.id, { ...t });
      continue;
    }
    byId.set(t.id, {
      ...prev,
      endedAt: prev.endedAt ?? t.endedAt,
      failed: prev.failed ?? t.failed,
      background: prev.background || t.background,
    });
  }
  return [...byId.values()];
}

/**
 * Merges two occurrences of the same call: tool blocks added up, the largest value of each
 * `usage` field, the latest instant. Conversation and "is helper agent" stay those of the first.
 */
export function mergeCall(first: ModelCall, other: ModelCall): ModelCall {
  const tokens = maxTokens(first.tokens, other.tokens);
  return {
    ...first,
    at: Math.max(first.at, other.at),
    tokens,
    contextTokens: contextOf(tokens),
    effort: first.effort ?? other.effort,
    attributedTo: first.attributedTo ?? other.attributedTo,
    speed: first.speed !== 'unknown' ? first.speed : other.speed,
    toolUses: mergeTools(first.toolUses, other.toolUses),
  };
}
