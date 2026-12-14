import { describe, expect, test } from 'vitest';
import { spendInsights } from '../../../plugins/claudin/src/metrics/insights';
import { coldResumesOf } from '../../../plugins/claudin/src/metrics/spend-details';
import { assemble } from '../../../plugins/claudin/src/parse/assemble';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';
import type { ModelCall, Session } from '../../../plugins/claudin/src/model/types';

const H = 3_600_000;
const BASE = Date.parse('2026-12-07T03:00:00Z'); // segunda-feira, 00:00 em Brasília
const brt = () => -180;
const W = { from: BASE, to: BASE + 7 * 24 * H };

function mk(id: string, at: number, model: string, t: Partial<ModelCall['tokens']>, extra: Partial<ModelCall> = {}): ModelCall {
  const tokens = { input: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, output: 0, ...t };
  return { sessionId: 's', callId: id, at, requestedAt: null, trigger: 'unknown', model, effort: 'high', tokens, contextTokens: tokens.input + tokens.cacheRead + tokens.cacheWrite5m + tokens.cacheWrite1h, isSubagent: false, attributedTo: null, speed: 'standard', toolUses: [], ...extra };
}
function session(id: string, calls: ModelCall[], extra: Partial<Session> = {}): Session {
  return { id, projectPath: '/p/' + id, startedAt: calls[0]?.at ?? 0, startedInWindow: true, calls, timeline: [], permissionModes: {}, compactions: 0, firstMainCallId: calls[0]?.callId ?? null, priorMainCallAt: null, compactionTimes: [], daysWithCalls: 1, secrets: [], ...extra };
}

describe('insights com amostra suficiente', () => {
  // 60 chamadas em 5 dias, cada dia numa parte diferente; 1 milhão de tokens de entrada = US$ 4 no Opus 5.5.
  const calls: ModelCall[] = [];
  for (let i = 0; i < 60; i++) {
    const day = i % 5;
    const hourLocal = [2, 8, 14, 20, 23][day] as number;
    const at = BASE + day * 24 * H + hourLocal * H + i * 1000;
    const model = i < 50 ? 'claude-opus-5-5' : 'claude-sonnet-5-5';
    const small = i < 10; // contexto pequeno, saída pequena, sem ferramenta
    calls.push(mk(`c${i}`, at, model, small ? { input: 1000, output: 100 } : { input: 50_000, cacheRead: 50_000, output: 1000 }, { effort: i % 2 === 0 ? 'high' : 'medium' }));
  }
  const ins = spendInsights([session('a', calls)], W, brt, true, null);

  test('N3: novo, releitura e regravação somam o custo', () => {
    const n = ins.newVsReread;
    expect(n).not.toBeNull();
    expect(n?.rewritePct).toBe(0);
    expect(Math.round(((n?.newWorkPct ?? 0) + (n?.rereadPct ?? 0)) * 10) / 10).toBeCloseTo(100, 0);
  });

  test('N4: mapa por dia da semana e parte do dia (hora local)', () => {
    const cells = ins.weekMap ?? [];
    expect(cells.map((c) => [c.weekday, c.part, c.calls])).toEqual([[1, 'dawn', 12], [2, 'morning', 12], [3, 'afternoon', 12], [4, 'evening', 12], [5, 'evening', 12]]);
  });

  test('N8: por faixa de modelo, por esforço e modelo forte em pedido pequeno', () => {
    const m = ins.modelMix;
    expect(m?.byTier.map((t) => [t.tier, t.callsPct])).toEqual([['strongest', 83.3], ['balanced', 16.7]]);
    expect(m?.byEffort?.map((e) => [e.effort, e.callsPct]).sort()).toEqual([['high', 50], ['medium', 50]]);
    expect(m?.smallOnStrongestPct).toBe(20); // 10 de 50
    expect(m?.repricedOnBalancedUsd).toBeNull();
  });

  test('N15: tendência contra o período anterior (mais de 10% = subiu ou desceu)', () => {
    const three = [1, 2, 3].map((n) => session(`s${n}`, [mk(`f${n}`, BASE + n * H, 'claude-opus-5-5', { cacheWrite5m: 40_000 })]));
    expect(spendInsights(three, W, brt, true, 30_000).startingWeight.trend).toBe('up');
    expect(spendInsights(three, W, brt, true, 50_000).startingWeight.trend).toBe('down');
    expect(spendInsights(three, W, brt, true, 38_000).startingWeight.trend).toBe('flat');
    expect(spendInsights(three.slice(0, 2), W, brt, true, 30_000).startingWeight).toEqual({ medianTokens: null, estimatedCostPct: null, trend: null });
  });

  test('custo sem preço: insights de custo saem null', () => {
    const x = spendInsights([session('a', calls)], W, brt, false, null);
    expect([x.newVsReread, x.weekMap, x.modelMix, x.topSessions]).toEqual([null, null, null, null]);
  });
});

describe('G6: limites', () => {
  test('contexto de 50.000 exatos não conta; escrita de metade exata não conta; agente auxiliar não conta', () => {
    const t0 = BASE;
    const s = session('a', [
      mk('first', t0, 'claude-opus-5-5', { cacheWrite5m: 60_000 }),
      mk('ctx50k', t0 + 10 * 60_000, 'claude-opus-5-5', { cacheWrite5m: 50_000 }),
      mk('half', t0 + 20 * 60_000, 'claude-opus-5-5', { cacheRead: 40_000, cacheWrite5m: 40_000 }),
      mk('sub', t0 + 30 * 60_000, 'claude-opus-5-5', { cacheWrite5m: 90_000 }, { isSubagent: true }),
      mk('yes', t0 + 31 * 60_000, 'claude-opus-5-5', { cacheRead: 40_000, cacheWrite5m: 40_001 }),
    ]);
    const r = coldResumesOf([s]);
    expect(r.map((x) => [x.call.callId, x.cause])).toEqual([['yes', 'afterPause']]);
  });

  test('pausa medida desde a última chamada da conversa antes do período', () => {
    const s = session('a', [mk('c', BASE + 2 * 60_000, 'claude-opus-5-5', { cacheWrite5m: 60_000 })], { firstMainCallId: 'antes', priorMainCallAt: BASE });
    expect(coldResumesOf([s]).map((x) => x.cause)).toEqual(['other']);
  });
});

describe('conversa retomada', () => {
  test('compactação repetida no arquivo da conversa retomada conta uma vez', () => {
    const comp = JSON.stringify({ type: 'system', subtype: 'compact_boundary', timestamp: '2026-12-09T13:40:00Z' });
    const a = recordsFromText({ sessionId: 'a', isSubagentFile: false }, comp + '\n');
    const b = recordsFromText({ sessionId: 'b', isSubagentFile: false }, comp + '\n' + JSON.stringify({ type: 'system', subtype: 'compact_boundary', timestamp: '2026-12-10T10:00:00Z' }) + '\n');
    const all = assemble([a, b]);
    expect(all.sessions.get('a')?.compactions).toBe(1);
    expect(all.sessions.get('b')?.compactions).toBe(1);
  });
});
