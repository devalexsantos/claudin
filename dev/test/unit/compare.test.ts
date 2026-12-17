// Compare (D40; docs/09, section 4.13): the same scope in two periods, from made-up daily records.
import { describe, expect, test } from 'vitest';
import { comparePeriods, compareRanges, readyRanges } from '../../../plugins/claudin/src/report/compare';
import type { DayRange } from '../../../plugins/claudin/src/report/compare';
import type { DayProject, DayRecord } from '../../../plugins/claudin/src/store/days';
import { parseArgs } from '../../../plugins/claudin/src/app/args';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';
import { rmSync } from 'node:fs';

const TODAY = '2026-12-14';

function part(projectId: string, o: Partial<DayProject> = {}): DayProject {
  return {
    projectId, calls: 10, sessions: 1, costUsd: 10,
    tokens: { input: 1000, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 9000, output: 0 },
    byModel: [], longContextCostUsd: 5, rereadExtraCostUsd: 1, helperCostUsd: 0,
    activeMinutes: 60, waitingMinutes: 10, userPrompts: 4, deliveries: 1, reworks: 0, publishes: 1, publishesWithoutCheck: 0,
    highImpact: [], sensitiveFileEdits: 0, toolResults: 20, toolFailures: 2, ...o,
  };
}
function day(d: string, parts: DayProject[]): DayRecord {
  return { schemaVersion: 1, day: d, closed: true, origin: 'measured', claudeStats: null, byProject: parts, sessionsStarted: 1, startingWeightMedian: null, sessionsByMode: {}, overlappingPublishes: 0, snapshot: null, planLimits: null, thresholdsVersion: 1 };
}
const run = (days: DayRecord[], a: DayRange, b: DayRange, projectId: string | null = null, marks: { id: string; markedDoneOn: string }[] = []) =>
  comparePeriods({ id: 'custom', days, a, b, projectId, today: TODAY, marks });
const row = (c: ReturnType<typeof run>, id: string) => c.rows.find((r) => r.id === id)!;

describe('ready comparisons', () => {
  test('today × yesterday, 7 × the 7 before and 30 × the 30 before, ending today', () => {
    expect(readyRanges(TODAY)).toEqual([
      { id: '1d', a: { from: '2026-12-13', to: '2026-12-13' }, b: { from: TODAY, to: TODAY } },
      { id: '7d', a: { from: '2026-12-01', to: '2026-12-07' }, b: { from: '2026-12-08', to: TODAY } },
      { id: '30d', a: { from: '2026-10-16', to: '2026-11-14' }, b: { from: '2026-11-15', to: TODAY } },
    ]);
  });
  test('across the start of a month and of a year', () => {
    expect(readyRanges('2027-01-01')[0]).toEqual({ id: '1d', a: { from: '2026-12-31', to: '2026-12-31' }, b: { from: '2027-01-01', to: '2027-01-01' } });
  });
});

describe('numbers per work day', () => {
  // Before: 2 work days with 10 000 tokens each. After: 1 work day with 5 000.
  const days = [
    day('2026-12-01', [part('p1')]),
    day('2026-12-02', [part('p1')]),
    day('2026-12-08', [part('p1', { tokens: { input: 500, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 4500, output: 0 }, longContextCostUsd: 1, publishesWithoutCheck: 2 })]),
  ];
  const c = run(days, { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' });
  test('tokens per work day and the change in percent', () => {
    expect(row(c, 'tokens-per-day')).toMatchObject({ a: 10_000, b: 5_000, change: -50, direction: 'down' });
    expect(c.headline.id).toBe('tokens-per-day');
  });
  test('shares are of the usage of each side; their change is the difference', () => {
    expect(row(c, 'long-share')).toMatchObject({ a: 50, b: 10, change: -40, direction: 'down' });
  });
  test('counts are for the whole period', () => {
    expect(row(c, 'publishes-unchecked')).toMatchObject({ a: 0, b: 2, change: 2, direction: 'up' });
  });
  test('sides say their days and work days', () => {
    expect(c.a).toMatchObject({ days: 7, workDays: 2, requests: 20, few: true, noUse: false, includesToday: false });
    expect(c.b).toMatchObject({ days: 6, workDays: 1, requests: 10, few: true });
  });
  test('tokens per work day lead; each other group goes from the largest change to the smallest', () => {
    expect(c.rows[0]!.id).toBe('tokens-per-day');
    const savings = c.rows.filter((r) => r.group === 'savings').map((r) => r.id);
    expect(savings.indexOf('long-share')).toBe(1);
    expect(c.rows.map((r) => r.group)).toEqual([...Array(5).fill('savings'), ...Array(4).fill('pace'), ...Array(3).fill('safety')]);
  });
});

describe('no minimum, a warning instead', () => {
  test('one day against another is compared, with the few-use warning', () => {
    const c = run([day('2026-12-13', [part('p1')]), day(TODAY, [part('p1', { calls: 30 })])], { from: '2026-12-13', to: '2026-12-13' }, { from: TODAY, to: TODAY });
    expect(row(c, 'tokens-per-day').direction).toBe('same');
    expect(c.a.few).toBe(true);
    expect(c.b.few).toBe(true);
    expect(c.b.includesToday).toBe(true);
  });
  test('the warning edges: 2 and 3 work days, 19 and 20 requests', () => {
    const three = [day('2026-12-01', [part('p1', { calls: 7 })]), day('2026-12-02', [part('p1', { calls: 7 })]), day('2026-12-03', [part('p1', { calls: 6 })])];
    const r = (ds: DayRecord[]) => run(ds, { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' }).a.few;
    expect(r(three)).toBe(false);
    expect(r(three.slice(0, 2).map((d) => ({ ...d, byProject: [part('p1', { calls: 10 })] })))).toBe(true);
    expect(r([...three.slice(0, 2), day('2026-12-03', [part('p1', { calls: 5 })])])).toBe(true);
  });
  test('a side with no use shows no number and no change', () => {
    const c = run([day('2026-12-08', [part('p1')])], { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' });
    expect(c.a.noUse).toBe(true);
    expect(c.a.few).toBe(false);
    expect(c.rows.every((r) => r.a === null && r.direction === null && r.change === null)).toBe(true);
  });
  test('a share with a zero base on one side has no change', () => {
    const c = run([day('2026-12-01', [part('p1', { costUsd: 0, longContextCostUsd: 0, rereadExtraCostUsd: 0 })]), day('2026-12-08', [part('p1')])], { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' });
    expect(row(c, 'long-share')).toMatchObject({ a: null, b: 50, direction: null });
  });
  test('unpriced days leave the shares out and keep tokens', () => {
    const c = run([day('2026-12-01', [part('p1', { costUsd: null })]), day('2026-12-08', [part('p1')])], { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' });
    expect(row(c, 'long-share').a).toBeNull();
    expect(row(c, 'tokens-per-day').a).toBe(10_000);
  });
  test('days before the first measured day are not known; a range never counts days after today', () => {
    const c = run([day('2026-12-05', [part('p1')])], { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-31' });
    expect(c.a.unknownDays).toBe(4);
    expect(c.b).toMatchObject({ to: TODAY, days: 7, unknownDays: 0, includesToday: true });
  });
});

describe('the same scope on both sides, never two projects', () => {
  const days = [day('2026-12-01', [part('p1'), part('p2', { tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 90_000 } })]), day('2026-12-08', [part('p1')])];
  test('one project: only its part, on both sides', () => {
    const c = run(days, { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' }, 'p1');
    expect(row(c, 'tokens-per-day')).toMatchObject({ a: 10_000, b: 10_000, direction: 'same' });
  });
  test('all projects: the total, on both sides', () => {
    const c = run(days, { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' });
    expect(row(c, 'tokens-per-day')).toMatchObject({ a: 100_000, b: 10_000, change: -90 });
  });
});

describe('actions marked done in between', () => {
  test('stated as a fact with its day, only between the start of the first and the end of the second', () => {
    const c = run([day('2026-12-01', [part('p1')])], { from: '2026-12-01', to: '2026-12-07' }, { from: '2026-12-08', to: '2026-12-13' }, null, [
      { id: 'one-task-per-conversation', markedDoneOn: '2026-12-05' },
      { id: 'clear-between-tasks', markedDoneOn: '2026-11-20' },
      { id: 'one-task-per-conversation', markedDoneOn: '2026-12-06' },
    ]);
    expect(c.actionsDone).toEqual([{ id: 'one-task-per-conversation', markedDoneOn: '2026-12-06' }]);
  });
});

describe('/claudin compare', () => {
  test('two months, two days, four dates; the earlier range comes first', () => {
    expect(compareRanges(['2026-10', '2026-11'])).toEqual({ a: { from: '2026-10-01', to: '2026-10-31' }, b: { from: '2026-11-01', to: '2026-11-30' } });
    expect(compareRanges(['2026-12-17', '2026-12-16'])).toEqual({ a: { from: '2026-12-16', to: '2026-12-16' }, b: { from: '2026-12-17', to: '2026-12-17' } });
    expect(compareRanges(['2026-11-01', '2026-11-15', '2026-11-16', '2026-11-30'])).toEqual({ a: { from: '2026-11-01', to: '2026-11-15' }, b: { from: '2026-11-16', to: '2026-11-30' } });
    expect(compareRanges(['2024-02', '2024-03'])?.a.to).toBe('2024-02-29');
  });
  test('not understood, overlapping, the same day, or ending before it starts', () => {
    for (const w of [['2026-10'], ['2026-10', '2026-11-01'], ['2026-13', '2026-11'], ['2026-02-30', '2026-03-01'], ['2026-11-01', '2026-11-20', '2026-11-15', '2026-11-30'], ['2026-12-16', '2026-12-16'], ['2026-11-10', '2026-11-01', '2026-11-20', '2026-11-30'], ['ontem', 'hoje']]) {
      expect(compareRanges(w), w.join(' ')).toBeNull();
    }
  });
  test('arguments: with and without global; anything else gets the usage line', () => {
    expect(parseArgs('compare 2026-10 2026-11')).toEqual({ kind: 'compare', scope: 'default', a: { from: '2026-10-01', to: '2026-10-31' }, b: { from: '2026-11-01', to: '2026-11-30' } });
    expect(parseArgs('global compare 2026-12-13 2026-12-14')).toMatchObject({ kind: 'compare', scope: 'global' });
    expect(parseArgs('compare 2026-10')).toEqual({ kind: 'bad-compare' });
  });
  test('end to end: the report carries the two periods and the summary has the comparison line', async () => {
    const home = fixtureHome('ninety-days');
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global compare 2026-10 2026-11' });
    expect(r.bundle?.compare).toEqual({ custom: { a: { from: '2026-10-01', to: '2026-10-31' }, b: { from: '2026-11-01', to: '2026-11-30' } } });
    expect(r.text).toMatch(/01\/10 a 31\/10 × 01\/11 a 30\/11: tokens por dia de trabalho /);
    const later = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global compare 2026-12 2027-01' });
    expect(later.bundle).toBeNull();
    expect(later.text).toMatch(/^Não entendi os períodos/);
    const plain = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    expect(plain.bundle?.compare).toBeUndefined();
    rmSync(home, { recursive: true, force: true });
  });
});

describe('the change in words', async () => {
  const { tokensChangeText } = await import('../../../plugins/claudin/src/report/compare-text');
  const { PT_BR } = await import('../../../plugins/claudin/src/report/messages/pt-BR');
  const r = (change: number | null, direction: 'up' | 'down' | 'same' | null) => ({ id: 'tokens-per-day' as const, group: 'savings' as const, unit: 'tokens' as const, a: 1, b: 2, change, direction });
  test('percent up to 10 times; above it, words; never a bare arrow', () => {
    expect(tokensChangeText(PT_BR, r(-27, 'down'), 'pt-BR')).toBe('caíram 27%');
    expect(tokensChangeText(PT_BR, r(900, 'up'), 'pt-BR')).toBe('subiram 900%');
    expect(tokensChangeText(PT_BR, r(9_781_300, 'up'), 'pt-BR')).toBe('subiram mais de 10 vezes');
    expect(tokensChangeText(PT_BR, r(null, 'up'), 'pt-BR')).toBe('subiram');
    expect(tokensChangeText(PT_BR, r(0, 'same'), 'pt-BR')).toBe('ficaram iguais');
    expect(tokensChangeText(PT_BR, r(null, null), 'pt-BR')).toBe('sem uso para comparar');
  });
});
