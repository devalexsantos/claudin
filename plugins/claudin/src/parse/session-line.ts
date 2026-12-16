// Signals of a history line that do not depend on the rest of the file.
import type { TokenCounts } from '../model/types';

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Normalized tokens (docs/03, section 1.4, rule 10). */
export function normalizeUsage(usage: Obj): { tokens: TokenCounts; splitKnown: boolean } {
  const cc = usage['cache_creation'];
  const input = num(usage['input_tokens']);
  const cacheRead = num(usage['cache_read_input_tokens']);
  const output = num(usage['output_tokens']);
  if (isObj(cc)) {
    return {
      tokens: { input, cacheRead, output, cacheWrite5m: num(cc['ephemeral_5m_input_tokens']), cacheWrite1h: num(cc['ephemeral_1h_input_tokens']) },
      splitKnown: true,
    };
  }
  return { tokens: { input, cacheRead, output, cacheWrite5m: num(usage['cache_creation_input_tokens']), cacheWrite1h: 0 }, splitKnown: false };
}

export function contextOf(t: TokenCounts): number {
  return t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead;
}

