// Junção de linhas com o mesmo message.id (docs/03, seção 1.4, regra 1).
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
 * Junta duas ocorrências da mesma chamada: blocos de ferramenta somados, o maior valor de cada
 * campo de `usage`, o maior instante. Conversa e "é agente auxiliar" ficam os da primeira.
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
