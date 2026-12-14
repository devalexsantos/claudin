import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { callCost, priceRowFor } from '../../../plugins/claudin/src/pricing/cost';
import { bandOf, spendMetrics } from '../../../plugins/claudin/src/metrics/spend';
import type { ModelCall } from '../../../plugins/claudin/src/model/types';
import { PRICES_SOURCE, PRICES_TARGET, renderPrices } from '../../scripts/gen-prices';

const tok = (input: number, read: number, w5: number, w1: number, output: number) => ({ input, cacheRead: read, cacheWrite5m: w5, cacheWrite1h: w1, output });
function call(model: string, t: ReturnType<typeof tok>, extra: Partial<ModelCall> = {}): ModelCall {
  return { sessionId: 's', callId: Math.random().toString(36), at: 0, requestedAt: null, trigger: 'unknown', model, effort: null, tokens: t, contextTokens: t.input + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h, isSubagent: false, attributedTo: null, speed: 'standard', toolUses: [], ...extra };
}

describe('preço', () => {
  test('cada modelo da tabela casa com a própria linha', () => {
    const src = JSON.parse(readFileSync(PRICES_SOURCE, 'utf8')) as { providers: { anthropic: { models: { name: string; match: string }[] } } };
    const samples: Record<string, string> = {
      '^claude-fable-5(-\\d{8})?$': 'claude-fable-5-20260101', '^claude-mythos-5(-\\d{8})?$': 'claude-mythos-5-20260101', '^claude-opus-5(-\\d{8})?$': 'claude-opus-5',
      '^claude-opus-4(-\\d{8})?$': 'claude-opus-4-20250514', '^claude-sonnet-5(-\\d{8})?$': 'claude-sonnet-5', '^claude-sonnet-4(-\\d{8})?$': 'claude-sonnet-4',
    };
    for (const m of src.providers.anthropic.models) {
      const id = samples[m.match] ?? m.match.replace('^', '') + '-20260101';
      expect(priceRowFor(id)?.name, id).toBe(m.name);
    }
  });

  test('Opus 5.5: conta à mão', () => {
    expect(callCost(call('claude-opus-5-5', tok(100, 0, 10000, 0, 1000)))?.total).toBeCloseTo(0.0704, 10);
    expect(callCost(call('claude-opus-5-5', tok(0, 1_000_000, 0, 1_000_000, 0)))?.total).toBeCloseTo(0.2 + 8, 10);
  });

  test('modelo desconhecido fica sem preço', () => {
    expect(callCost(call('modelo-que-nao-existe', tok(1, 1, 1, 1, 1)))).toBeNull();
  });

  test('faixa de contexto longo vale para a chamada inteira', () => {
    const short = callCost(call('claude-haiku-5-5', tok(0, 100_000, 0, 0, 1000)));
    const long = callCost(call('claude-haiku-5-5', tok(0, 100_001, 0, 0, 1000)));
    expect(short?.rule).toBe('normal');
    expect(short?.total).toBeCloseTo((100_000 * 0.01 + 1000 * 0.5) / 1e6, 12);
    expect(long?.rule).toBe('long-context');
    expect(long?.total).toBeCloseTo((100_001 * 0.05 + 1000 * 2.5) / 1e6, 12);
  });

  test('modo rápido: entrada e saída do bloco fast, cache normal; sem bloco fast, sem preço', () => {
    const c = callCost(call('claude-opus-5-5', tok(1000, 1000, 1000, 0, 1000), { speed: 'fast' }));
    expect(c?.rule).toBe('fast');
    expect(c?.total).toBeCloseTo((1000 * 8 + 1000 * 0.2 + 1000 * 5 + 1000 * 40) / 1e6, 12);
    expect(callCost(call('claude-sonnet-5-5', tok(1, 1, 1, 1, 1), { speed: 'fast' }))).toBeNull();
  });

  test('mais de 5% das chamadas sem preço: custo do período sai null', () => {
    const w = { from: 0, to: 10 };
    const priced = Array.from({ length: 19 }, () => call('claude-opus-5-5', tok(1, 1, 1, 1, 1)));
    expect(spendMetrics([...priced, call('x', tok(1, 1, 1, 1, 1))], w, () => 0).costUsd.total).not.toBeNull(); // 1 de 20 = 5%
    const m = spendMetrics([...priced, call('x', tok(1, 1, 1, 1, 1)), call('y', tok(1, 1, 1, 1, 1))], w, () => 0);
    expect(m.costUsd.total).toBeNull();
    expect(m.costUsd.unpricedCalls).toBe(2);
  });

  test('a tabela embutida está em dia com dev/data/prices.json', () => {
    expect(readFileSync(PRICES_TARGET, 'utf8')).toBe(renderPrices(readFileSync(PRICES_SOURCE, 'utf8')));
  });
});

describe('faixas de contexto', () => {
  test('limites exatos', () => {
    expect(bandOf(50_000)).toBe('0-50k');
    expect(bandOf(150_000)).toBe('100-150k');
    expect(bandOf(150_001)).toBe('150-200k');
    expect(bandOf(200_000)).toBe('150-200k');
    expect(bandOf(300_001)).toBe('300k+');
  });

  test('150.000 exatos não entram em "acima de 150 mil"', () => {
    const w = { from: 0, to: 10 };
    const m = spendMetrics([call('claude-opus-5-5', tok(0, 150_000, 0, 0, 0)), call('claude-opus-5-5', tok(0, 150_001, 0, 0, 0))], w, () => 0);
    expect(m.above150k.calls).toBe(1);
  });
});
