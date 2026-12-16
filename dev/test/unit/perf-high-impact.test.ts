import { describe, expect, test } from 'vitest';
import expected from '../fixtures/expected/high-impact.json';
import { runFixture } from './helpers';

describe('pace in the high-impact history (values computed by hand)', async () => {
  const r = await runFixture('high-impact');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');

  test('calls, conversations and cost', () => {
    expect([p.calls, p.sessions]).toEqual([expected.calls, expected.sessions]);
    expect(p.spend.costUsd.total).toBeCloseTo(expected.costUsd, 10);
  });

  test('P1 to P6', () => {
    expect(p.performance).toEqual(expected.performance);
  });

  test('N6, N9, N10 and N13', () => {
    const { unattended, toolFailures, waiting, parallel } = p.insights;
    expect({ unattended, toolFailures, waiting, parallel }).toEqual(expected.performanceInsights);
  });

  test('N17: cost per active hour', () => {
    expect(p.insights.costPerActiveHour).toBeCloseTo(expected.costUsd / (expected.activeMs / 3_600_000), 10);
  });

  test('N2: with only 2 conversations it is below the minimum of 3 (null)', () => {
    const top = p.insights.topSessions;
    expect(top).toBeNull();
  });

  test('no command, path or text in the output', () => {
    expect(JSON.stringify(r.bundle)).not.toMatch(/SEGREDO|work\/shop|origin main|example\.test|systemctl|dump\.json/);
  });
});
