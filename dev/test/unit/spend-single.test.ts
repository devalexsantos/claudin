import { describe, expect, test } from 'vitest';
import expected from '../fixtures/expected/single.json';
import { runFixture } from './helpers';
import { lastDays } from '../../../plugins/claudin/src/model/window';

describe('gasto no histórico single (valores calculados à mão)', async () => {
  const r = await runFixture('single');
  const p7 = r.bundle?.periods.find((p) => p.id === '7d');
  const s = p7?.spend;

  test('chamadas, conversas, dias com uso', () => {
    expect(p7?.calls).toBe(expected.calls);
    expect(p7?.sessions).toBe(expected.sessions);
    expect(p7?.window.activeDays).toBe(expected.activeDays);
  });

  test('tokens por tipo e total', () => {
    expect(s?.tokens).toEqual(expected.tokens);
  });

  test('custo, partes do custo e parcela de agentes auxiliares', () => {
    expect(s?.costUsd.total).toBeCloseTo(expected.costUsd, 10);
    const total = expected.costUsd;
    const ct = expected.costByTokenTypeUsd;
    expect(s?.costUsd.byTokenType).toEqual({
      input: Math.round((ct.input / total) * 1000) / 10,
      cacheWrite: Math.round((ct.cacheWrite / total) * 1000) / 10,
      cacheRead: Math.round((ct.cacheRead / total) * 1000) / 10,
      output: Math.round((ct.output / total) * 1000) / 10,
    });
    expect(s?.subagentShare).toEqual(expected.subagentShare);
  });

  test('faixas e maior contexto', () => {
    expect(s?.above150k.calls).toBe(expected.above150k.calls);
    expect(s?.above150k.tokensPct).toBe(expected.above150k.tokensPct);
    expect(s?.above200k.calls).toBe(expected.above200k.calls);
    expect(s?.maxContextTokens).toBe(expected.maxContextTokens);
    const bands = Object.fromEntries((s?.contextBands ?? []).filter((b) => b.calls > 0).map((b) => [b.band, b.calls]));
    expect(bands).toEqual(expected.contextBands);
  });

  test('dias em hora de Brasília', () => {
    const days = Object.fromEntries((s?.byDay ?? []).filter((d) => d.calls > 0).map((d) => [d.day, d.calls]));
    expect(days).toEqual(expected.byDayLocalBrasilia);
  });

  test('os mesmos dias em UTC mudam de lugar', async () => {
    const u = await runFixture('single', { utcOffsetMinutes: 0 });
    const d = u.bundle?.periods.find((p) => p.id === '7d')?.spend.byDay ?? [];
    expect(Object.fromEntries(d.filter((x) => x.calls > 0).map((x) => [x.day, x.calls]))).toEqual(expected.byDayUtc);
  });

  test('nota de validade do cache desconhecida (chamada sem cache_creation detalhado)', () => {
    expect(r.bundle?.diagnostics.notes).toEqual(expected.notes);
  });

  test('período personalizado sai separado', async () => {
    const w = lastDays(Date.parse('2026-12-14T12:00:00Z'), 7, () => -180);
    const c = await runFixture('single', { customFrom: Date.parse('2026-12-11T03:00:00Z'), customTo: w.to });
    const custom = c.bundle?.periods.find((p) => p.id === 'custom');
    expect(custom?.calls).toBe(2);
  });
});
