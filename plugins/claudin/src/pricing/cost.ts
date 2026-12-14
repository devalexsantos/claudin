// Custo equivalente a preço de tabela (docs/04, G2). Nunca estimar: modelo sem linha fica sem preço.
import type { ModelCall } from '../model/types';
import { PRICES } from './prices.generated';
import type { PriceRow, PriceSet, PriceTable } from './types';

export interface CallCost {
  total: number;
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
  /** Qual regra especial entrou, para `diagnostics.notes`. */
  rule: 'normal' | 'long-context' | 'fast';
}

const compiled = new Map<string, RegExp | null>();

function regexOf(pattern: string): RegExp | null {
  if (compiled.has(pattern)) return compiled.get(pattern) ?? null;
  let re: RegExp | null = null;
  try {
    re = new RegExp(pattern);
  } catch {
    re = null;
  }
  compiled.set(pattern, re);
  return re;
}

export function priceRowFor(model: string, table: PriceTable = PRICES): PriceRow | null {
  for (const row of table.models) {
    const re = regexOf(row.match);
    if (re && re.test(model)) return row;
  }
  return null;
}

/** Preços que valem para a chamada (regras de modo rápido e de contexto longo); null sem preço. */
export function appliedPrices(call: Pick<ModelCall, 'model' | 'contextTokens' | 'speed'>, table: PriceTable = PRICES): PriceSet | null {
  const row = priceRowFor(call.model, table);
  if (!row) return null;
  if (call.speed === 'fast') return row.fast ? { ...row, input: row.fast.input, output: row.fast.output } : null;
  if (row.longContext && call.contextTokens > row.longContext.aboveContextTokens) return row.longContext;
  return row;
}

/** Custo de uma chamada, em dólares; null quando não há preço. */
export function callCost(call: Pick<ModelCall, 'model' | 'tokens' | 'contextTokens' | 'speed'>, table: PriceTable = PRICES): CallCost | null {
  const row = priceRowFor(call.model, table);
  if (!row) return null;
  let p: PriceSet = row;
  let rule: CallCost['rule'] = 'normal';
  if (call.speed === 'fast') {
    if (!row.fast) return null;
    p = { ...row, input: row.fast.input, output: row.fast.output };
    rule = 'fast';
  } else if (row.longContext && call.contextTokens > row.longContext.aboveContextTokens) {
    p = row.longContext;
    rule = 'long-context';
  }
  const t = call.tokens;
  const input = (t.input * p.input) / 1e6;
  const cacheWrite = (t.cacheWrite5m * p.cacheWrite5m + t.cacheWrite1h * p.cacheWrite1h) / 1e6;
  const cacheRead = (t.cacheRead * p.cacheRead) / 1e6;
  const output = (t.output * p.output) / 1e6;
  return { total: input + cacheWrite + cacheRead + output, input, cacheWrite, cacheRead, output, rule };
}

export const PRICES_VERIFIED_AT = PRICES.verifiedAt;
