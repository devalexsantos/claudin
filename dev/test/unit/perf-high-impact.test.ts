import { describe, expect, test } from 'vitest';
import expected from '../fixtures/expected/high-impact.json';
import { runFixture } from './helpers';

describe('ritmo no histórico high-impact (valores calculados à mão)', async () => {
  const r = await runFixture('high-impact');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');

  test('chamadas, conversas e custo', () => {
    expect([p.calls, p.sessions]).toEqual([expected.calls, expected.sessions]);
    expect(p.spend.costUsd.total).toBeCloseTo(expected.costUsd, 10);
  });

  test('P1 a P6', () => {
    expect(p.performance).toEqual(expected.performance);
  });

  test('N6, N9, N10 e N13', () => {
    const { unattended, toolFailures, waiting, parallel } = p.insights;
    expect({ unattended, toolFailures, waiting, parallel }).toEqual(expected.performanceInsights);
  });

  test('N17: custo por hora ativa', () => {
    expect(p.insights.costPerActiveHour).toBeCloseTo(expected.costUsd / (expected.activeMs / 3_600_000), 10);
  });

  test('N2: com só 2 conversas fica abaixo do mínimo de 3 (null)', () => {
    const top = p.insights.topSessions;
    expect(top).toBeNull();
  });

  test('nada de comando, caminho ou texto na saída', () => {
    expect(JSON.stringify(r.bundle)).not.toMatch(/SEGREDO|work\/shop|origin main|example\.test|systemctl|dump\.json/);
  });
});
