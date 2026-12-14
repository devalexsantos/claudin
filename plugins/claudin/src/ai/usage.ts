// Medidor (docs/12, seção 7.1): chamadas, tokens e custo equivalente por dia, em ai/usage.json.
import type { AiUsage, ModelUsage } from './types';
import { callCost } from '../pricing/cost';

export interface UsageDay { calls: number; input: number; output: number; cacheRead: number; cacheWrite: number; costUsd: number | null }
export interface UsageFile { schemaVersion: 1; days: Record<string, UsageDay> }

const DAY = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;

export function parseUsage(raw: unknown): UsageFile {
  const out: UsageFile = { schemaVersion: 1, days: {} };
  const days = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['days'] : null;
  if (typeof days !== 'object' || days === null) return out;
  for (const [d, v] of Object.entries(days as Record<string, unknown>)) {
    const o = v as Record<string, unknown>;
    const nums = ['calls', 'input', 'output', 'cacheRead', 'cacheWrite'].map((k) => o?.[k]);
    if (!DAY.test(d) || nums.some((n) => typeof n !== 'number')) continue;
    const [calls, input, output, cacheRead, cacheWrite] = nums as number[];
    out.days[d] = { calls: calls as number, input: input as number, output: output as number, cacheRead: cacheRead as number, cacheWrite: cacheWrite as number, costUsd: typeof o['costUsd'] === 'number' ? o['costUsd'] : null };
  }
  return out;
}

/** Custo equivalente de uma chamada, pela tabela de preços. null: modelo sem preço. */
export function usageCost(modelId: string, u: ModelUsage): number | null {
  const c = callCost({ model: modelId, tokens: { input: u.input, cacheWrite5m: u.cacheWrite, cacheWrite1h: 0, cacheRead: u.cacheRead, output: u.output }, contextTokens: u.input + u.cacheRead + u.cacheWrite, speed: 'standard' });
  return c === null ? null : c.total;
}

export function addCall(run: AiUsage, file: UsageFile, day: string, modelId: string, u: ModelUsage): void {
  const cost = usageCost(modelId, u);
  run.calls += 1;
  run.inputTokens += u.input + u.cacheRead + u.cacheWrite;
  run.outputTokens += u.output;
  run.costUsd = run.costUsd === null || cost === null ? null : run.costUsd + cost;
  const d = file.days[day] ?? { calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 };
  d.calls += 1;
  d.input += u.input;
  d.output += u.output;
  d.cacheRead += u.cacheRead;
  d.cacheWrite += u.cacheWrite;
  d.costUsd = d.costUsd === null || cost === null ? null : d.costUsd + cost;
  file.days[day] = d;
}

export function monthUsage(file: UsageFile, month: string): AiUsage {
  const out: AiUsage = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
  for (const [d, u] of Object.entries(file.days)) {
    if (!d.startsWith(month)) continue;
    out.calls += u.calls;
    out.inputTokens += u.input + u.cacheRead + u.cacheWrite;
    out.outputTokens += u.output;
    out.costUsd = out.costUsd === null || u.costUsd === null ? null : out.costUsd + u.costUsd;
  }
  return out;
}
