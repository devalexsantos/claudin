// D34 (2026-12-15): plan or pay-as-you-go (docs/04, section 0.1; docs/05, sections 1 and 2.1).
import { describe, expect, test } from 'vitest';
import { billingOf, localHourStamp, weekWindow } from '../../../plugins/claudin/src/metrics/billing';
import type { PlanLimits } from '../../../plugins/claudin/src/model/claude-own';
import { rateSpend } from '../../../plugins/claudin/src/scale/ratings';
import type { RatingInput } from '../../../plugins/claudin/src/scale/ratings';
import { formatTokens, formatWhen } from '../../../plugins/claudin/src/util/format';
import { headlineText } from '../../../plugins/claudin/src/report/text';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';
import { EN } from '../../../plugins/claudin/src/report/messages/en';
import { mentionsMoney } from '../../../plugins/claudin/src/ai/week-input';

const limits = (week: number, projected: number | null, id = 'seven_day'): PlanLimits => ({
  readAt: '2026-12-15T12:00:00.000Z',
  windows: [{ id: 'five_hour', usedPct: 10, resetsAt: '2026-12-15T15:00:00.000Z', projectedPct: null }, { id, usedPct: week, resetsAt: '2026-12-18T17:00:00.000Z', projectedPct: projected }],
});

describe('billing mode', () => {
  test('limit read now, limit stored in the last 35 days, or none', () => {
    expect(billingOf(limits(40, null), [], '2026-12-15')).toEqual({ kind: 'plan', source: 'now' });
    expect(billingOf(null, [{ day: '2026-11-20', planLimits: limits(40, null) }], '2026-12-15')).toEqual({ kind: 'plan', source: 'days' });
    expect(billingOf(null, [{ day: '2026-11-01', planLimits: limits(40, null) }], '2026-12-15')).toEqual({ kind: 'usage', source: 'none' });
    expect(billingOf({ readAt: 'x', windows: [{ id: 'spend_limit', usedPct: 5, resetsAt: null, projectedPct: null }] }, [], '2026-12-15')).toEqual({ kind: 'usage', source: 'none' });
    expect(billingOf(null, [], '2026-12-15').kind).toBe('usage');
  });
  test('week window and local time', () => {
    expect(weekWindow(limits(40, 60))?.usedPct).toBe(40);
    expect(weekWindow(null)).toBeNull();
    expect(localHourStamp('2026-12-18T17:00:00.000Z', -180)).toBe('2026-12-18T14');
    expect(formatWhen('2026-12-18T14', 'pt-BR')).toBe('18/12, 14h');
    expect(formatWhen('2026-12-18T14', 'en')).toBe('12/18, 2 PM');
    // When the limit was read: with the minutes.
    expect(formatWhen('2026-12-18T14:05', 'pt-BR')).toBe('18/12, 14h05');
    expect(formatWhen('2026-12-18T00:32', 'en')).toBe('12/18, 12:32 AM');
    expect(formatWhen('2026-12-18T00', 'en')).toBe('12/18, 12 AM');
  });
});

describe('tokens always with the unit', () => {
  test('pt-BR and English', () => {
    expect(formatTokens(850)).toBe('850 tokens');
    expect(formatTokens(366_400)).toBe('366 mil tokens');
    expect(formatTokens(999_600)).toBe('1 milhão de tokens');
    expect(formatTokens(1_500_000)).toBe('1,5 milhão de tokens');
    expect(formatTokens(3_240_000)).toBe('3,2 milhões de tokens');
    expect(formatTokens(312_000_000)).toBe('312 milhões de tokens');
    expect(formatTokens(1_400_000_000)).toBe('1,4 bilhão de tokens');
    expect(formatTokens(366_400, 'en')).toBe('366K tokens');
    expect(formatTokens(3_240_000, 'en')).toBe('3.2M tokens');
    expect(formatTokens(2_000_000_000, 'en')).toBe('2B tokens');
  });
  test('a sentence with {tokens} comes out with the unit', () => {
    expect(headlineText(PT_BR, 'pt-BR', { id: 'spend.heavy-base', values: { tokens: 61_000 } })).toBe('cada conversa nova já começa pesada: 61 mil tokens de contexto');
    expect(headlineText(EN, 'en', { id: 'performance.multi-day', values: { sessions: 2, tokens: 366_000 } })).toBe('2 conversations used over several days, up to 366K tokens of context');
  });
});

/** Minimal input for the usage scale: 20 calls, US$ 50 per day (red for pay-as-you-go). */
function spendInput(over: Partial<RatingInput> = {}, spend: object = {}): RatingInput {
  return {
    calls: 20,
    spend: {
      tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, total: 41_000_000 },
      byDay: [{ day: '2026-12-10', calls: 10, tokens: 0, costUsd: 50 }, { day: '2026-12-11', calls: 10, tokens: 0, costUsd: 50 }],
      byModel: [], costUsd: { total: 100, perActiveDay: 50, byTokenType: null, unpricedCalls: 0 },
      subagentShare: { tokensPct: 0, costPct: 0 }, contextBands: [], above150k: { calls: 0, tokensPct: 0, costPct: 0 }, above200k: { calls: 0, tokensPct: 0, costPct: 0 },
      maxContextTokens: 0, baseContext: { sessions: 5, medianTokens: 20_000, maxTokens: 30_000 },
      sideCalls: { claudin: { calls: 0, tokens: 0, costUsd: 0 }, compaction: { calls: 0, tokens: 0, costUsd: 0 }, plugin: { calls: 0, tokens: 0, costUsd: 0 } }, extensions: [],
      coldResumes: { count: 0, extraCostUsd: 0, extraCostPct: 0, byCause: { afterPause: 0, afterCompaction: 0, other: 0 } }, byActivity: [], whereItWent: null,
      ...spend,
    } as RatingInput['spend'],
    performance: {} as RatingInput['performance'],
    perfInsights: { publishes: { events: 0, withoutCheck: 0, overlapping: 0 } },
    safety: {} as RatingInput['safety'],
    safetyInsights: {} as RatingInput['safetyInsights'],
    projects: [],
    ...over,
  };
}

describe('usage scale for plan users (docs/05, section 2.1)', () => {
  const plan = { billing: { kind: 'plan' as const, source: 'now' as const }, utcOffsetMinutes: -180 };
  test('pay-as-you-go: scale in dollars per day, sentence in tokens (D36)', () => {
    expect(rateSpend(spendInput()).rating).toBe('red');
    expect(rateSpend(spendInput()).headlines[0]?.id).toBe('spend.period-tokens');
  });
  test('dollars per day are left out: with no limit read, only the findings', () => {
    const r = rateSpend(spendInput({ ...plan, planWeek: null }));
    expect(r.rating).toBe('green');
    expect(r.headlines[0]).toEqual({ id: 'spend.period-tokens', values: { tokens: 41_000_000, days: 2, tokensPerDay: 20_500_000 } });
    expect(headlineText(PT_BR, 'pt-BR', r.headlines[0]!)).toBe('41 milhões de tokens em 2 dias · 20,5 milhões de tokens por dia de trabalho');
    expect(r.findings).not.toContain('high-daily');
    expect(rateSpend(spendInput({ ...plan, planWeek: null }, { above150k: { calls: 1, tokensPct: 0, costPct: 40 } })).rating).toBe('yellow');
  });
  test('week limit: 80% yellow, 100% red, by usage or by projection', () => {
    const week = (used: number, projected: number | null) => weekWindow(limits(used, projected));
    expect(rateSpend(spendInput({ ...plan, planWeek: week(40, 60) })).rating).toBe('green');
    expect(rateSpend(spendInput({ ...plan, planWeek: week(40, 85) })).rating).toBe('yellow');
    expect(rateSpend(spendInput({ ...plan, planWeek: week(82, null) })).rating).toBe('yellow');
    expect(rateSpend(spendInput({ ...plan, planWeek: week(60, 120) })).rating).toBe('red');
    expect(rateSpend(spendInput({ ...plan, planWeek: week(100, null) })).rating).toBe('red');
    const r = rateSpend(spendInput({ ...plan, planWeek: week(60, 120) }));
    expect(r.findings[0]).toBe('plan-pace');
    expect(r.headlines.map((h) => headlineText(PT_BR, 'pt-BR', h))).toEqual([
      '60% do limite da semana já usado, agora · volta a zero 18/12, 14h',
      'nesse ritmo, a semana chega a 120% do limite antes de voltar a zero',
    ]);
    expect(headlineText(EN, 'en', r.headlines[0]!)).toBe('60% of the weekly limit already used, now · resets 12/18, 2 PM');
  });
  test('no sentence for plan users mentions dollars', () => {
    for (const w of [null, weekWindow(limits(60, 120)), weekWindow(limits(10, 20))]) {
      for (const h of rateSpend(spendInput({ ...plan, planWeek: w }, { above150k: { calls: 1, tokensPct: 0, costPct: 40 } })).headlines) {
        expect(mentionsMoney(headlineText(PT_BR, 'pt-BR', h))).toBe(false);
        expect(mentionsMoney(headlineText(EN, 'en', h))).toBe(false);
      }
    }
  });
  test('AI reply with money', () => {
    expect(mentionsMoney('Você gastou US$ 64 na semana.')).toBe(true);
    expect(mentionsMoney('You spent $64 this week.')).toBe(true);
    expect(mentionsMoney('Isso daria 40 dólares.')).toBe(true);
    expect(mentionsMoney('Você usou 62% do limite da semana e 41 milhões de tokens.')).toBe(false);
  });
});

describe('chat summary (docs/05, section 4)', async () => {
  const { readFileSync } = await import('node:fs');
  const { reportSummary } = await import('../../../plugins/claudin/src/report/summary');
  const { runFixture } = await import('./helpers');
  const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../report-ui/fixtures/${name}.json`, import.meta.url), 'utf8'));

  test('plan users: tokens and the week limit, no dollars', () => {
    const b = fixture('full');
    expect(b.billing).toEqual({ kind: 'plan', source: 'now' });
    const text = reportSummary(b, false, '/r.html');
    expect(text).not.toMatch(/US\$|\$\s?\d|dólar|custo/);
    expect(text).toMatch(/Últimos 7 dias: 47 pedidos à IA · .* tokens · 62% do limite da semana/);
    expect(text).toMatch(/Últimos 30 dias: 47 pedidos à IA · .* tokens$/m);
    const en = reportSummary({ ...b, locale: 'en' }, false, '/r.html');
    expect(en).not.toMatch(/\$|equivalent cost/);
    expect(en).toContain('% of the weekly limit');
  });

  test('plan users, limit only from the daily log: tokens without the limit share', () => {
    const b = fixture('full');
    const text = reportSummary({ ...b, billing: { kind: 'plan', source: 'days' } }, false, '/r.html');
    expect(text).not.toMatch(/US\$|limite da semana/);
    expect(text).toContain('tokens');
  });

  test('pay-as-you-go: tokens, no dollars (D36)', async () => {
    const r = await runFixture('single');
    expect(r.bundle?.billing.kind).toBe('usage');
    expect(r.text).toMatch(/Últimos 7 dias: 5 pedidos à IA · .+ tokens/);
    expect(r.text).not.toMatch(/US\$|\$/);
  });
});
