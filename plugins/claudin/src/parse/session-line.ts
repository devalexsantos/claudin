// Sinais de uma linha do histórico que não dependem do resto do arquivo.
import type { TokenCounts } from '../model/types';

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Tokens normalizados (docs/03, seção 1.4, regra 10). */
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

