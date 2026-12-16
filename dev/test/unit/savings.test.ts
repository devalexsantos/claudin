// Token savings (D36): possible from the largest estimated saving; achieved from usage per day before and after.
import { describe, expect, test } from 'vitest';
import { savingsOf } from '../../../plugins/claudin/src/report/savings';
import type { DayRecord } from '../../../plugins/claudin/src/store/days';
import type { SelectedAction } from '../../../plugins/claudin/src/scale/actions/select';

function act(id: string, gain: SelectedAction['gain'], following = false): SelectedAction {
  return { n: 1, id, pillar: 'spend', scope: 'claude-code', risk: 'low', gain, values: {}, following } as SelectedAction;
}

/** Measured day with `tokens` read tokens in project p1 (and `other` in p2). */
function day(d: string, tokens: number, other = 0): DayRecord {
  const proj = (projectId: string, t: number) => ({ projectId, calls: t > 0 ? 5 : 0, tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: t, output: 0 } });
  return { schemaVersion: 1, day: d, closed: true, origin: 'measured', claudeStats: null, byProject: [proj('p1', tokens), proj('p2', other)], sessionsStarted: 1, startingWeightMedian: null, sessionsByMode: {}, overlappingPublishes: 0, snapshot: null, planLimits: null, thresholdsVersion: 1 } as unknown as DayRecord;
}

describe('token savings (D36)', () => {
  test('possible: the largest saving among open actions; "per 10k" and followed-up ones are left out', () => {
    const s = savingsOf({ actions: [act('compact-before-pause', { kind: 'up-to', pct: 12 }), act('one-task-per-conversation', { kind: 'at-least', pct: 30 }), act('trim-base-context', { kind: 'per-10k-base', pct: 50 }), act('cheaper-subagents', { kind: 'up-to', pct: 40 }, true)], days: [], marks: [], today: '2026-12-15' });
    expect(s).toEqual({ possible: { kind: 'at-least', pct: 30, actionId: 'one-task-per-conversation' }, achieved: null });
    expect(savingsOf({ actions: [act('ask-before-push-and-delete', null)], days: [], marks: [], today: '2026-12-15' }).possible).toBeNull();
    // Below 5% it is not highlighted.
    expect(savingsOf({ actions: [act('compact-before-pause', { kind: 'up-to', pct: 4 })], days: [], marks: [], today: '2026-12-15' }).possible).toBeNull();
  });

  test('achieved: average per work day, 7 days before the first usage action against the last 7 days', () => {
    // Before (01 to 07): 3 days of usage, 1000 each. Marked on 08. After: 09 to 14, with days of 600 and 400.
    const days = [day('2026-12-02', 1000, 500), day('2026-12-04', 1000), day('2026-12-06', 1000), day('2026-12-07', 0), day('2026-12-10', 600), day('2026-12-12', 400), day('2026-12-14', 500)];
    const marks = [{ id: 'remove-broad-rules', markedDoneOn: '2026-12-01' }, { id: 'compact-before-pause', markedDoneOn: '2026-12-08' }];
    const s = savingsOf({ actions: [], days, marks, today: '2026-12-15' });
    // Before: (1500 + 1000 + 1000) / 3 = 1167. After: (600 + 400 + 500) / 3 = 500. Drop: 57%.
    expect(s.achieved).toEqual({ state: 'compared', beforeTokens: 1167, afterTokens: 500, pct: 57 });
    // By project: only p1. Before 1000, after 500.
    expect(savingsOf({ actions: [], days, marks, today: '2026-12-15', projectId: 'p1' }).achieved).toEqual({ state: 'compared', beforeTokens: 1000, afterTokens: 500, pct: 50 });
  });

  test('too early: fewer than 5 days or fewer than 2 days of usage on one side', () => {
    const days = [day('2026-12-08', 1000), day('2026-12-09', 1000), day('2026-12-11', 500), day('2026-12-12', 500)];
    expect(savingsOf({ actions: [], days, marks: [{ id: 'compact-before-pause', markedDoneOn: '2026-12-10' }], today: '2026-12-13' }).achieved).toEqual({ state: 'early' });
    expect(savingsOf({ actions: [], days: days.slice(0, 3), marks: [{ id: 'compact-before-pause', markedDoneOn: '2026-12-10' }], today: '2026-12-16' }).achieved).toEqual({ state: 'early' });
  });

  test('usage that went up: negative percentage, not hidden', () => {
    const days = [day('2026-12-02', 500), day('2026-12-04', 500), day('2026-12-10', 1000), day('2026-12-12', 1000)];
    expect(savingsOf({ actions: [], days, marks: [{ id: 'one-task-per-conversation', markedDoneOn: '2026-12-08' }], today: '2026-12-15' }).achieved).toEqual({ state: 'compared', beforeTokens: 500, afterTokens: 1000, pct: -100 });
  });
});
