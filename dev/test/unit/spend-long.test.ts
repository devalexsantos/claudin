import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import expected from '../fixtures/expected/long-session.json';
import { runFixture } from './helpers';
import { projectIdOf } from '../../../plugins/claudin/src/metrics/insights';

describe('full usage in the long-session history (values computed by hand)', async () => {
  const r = await runFixture('long-session');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');
  const s = p.spend;

  test('calls, conversations and cost', () => {
    expect(p.calls).toBe(expected.calls);
    expect(p.sessions).toBe(expected.sessions);
    expect(s.costUsd.total).toBeCloseTo(expected.costUsd, 10);
  });

  test('G5 starting weight', () => {
    expect(s.baseContext).toEqual(expected.baseContext);
  });

  test('G6 re-read after a pause, with cause', () => {
    expect(s.coldResumes.count).toBe(expected.coldResumes.count);
    expect(s.coldResumes.extraCostUsd).toBeCloseTo(expected.coldResumes.extraCostUsd, 10);
    expect(s.coldResumes.extraCostPct).toBe(expected.coldResumes.extraCostPct);
    expect(s.coldResumes.byCause).toEqual(expected.coldResumes.byCause);
  });

  test('G7 cost per activity', () => {
    expect(s.byActivity.map((a) => ({ activity: a.activity, calls: a.calls, costPct: a.costPct }))).toEqual(expected.byActivity);
  });

  test('A1: four slices that add up to 100', () => {
    expect(s.whereItWent).toEqual(expected.whereItWent);
    const w = s.whereItWent;
    if (!w) throw new Error('sem A1');
    expect(Math.round((w.rereadAfterPausePct + w.helpersPct + w.longConversationsPct + w.restPct) * 10) / 10).toBe(100);
  });

  test('N15 starting weight', () => {
    expect(p.insights.startingWeight).toEqual(expected.startingWeight);
  });

  test('N2 highest-usage conversations: no path, with project identifier', () => {
    const got = p.insights.topSessions;
    expect(got).toHaveLength(3);
    expected.topSessions.forEach((e, i) => {
      const g = got?.[i];
      expect(g?.rank).toBe(e.rank);
      expect(g?.projectId).toBe(projectIdOf(e.project));
      expect(g?.day).toBe(e.day);
      expect(g?.costUsd).toBeCloseTo(e.costUsd, 10);
      expect([g?.maxContextTokens, g?.calls, g?.userPrompts, g?.days]).toEqual([e.maxContextTokens, e.calls, e.userPrompts, e.days]);
      expect(g?.activeMinutes).toBe(e.activeMinutes);
    });
    expect(JSON.stringify(r.bundle)).not.toContain('/work/');
  });

  test('N16 consistency', () => {
    expect(p.insights.consistency).toEqual(expected.consistency);
  });

  test('below the minimum sample: null, never zero', () => {
    for (const k of expected.nullBelowMinimum) expect(p.insights[k as 'newVsReread']).toBeNull();
  });

  test('counters: compactions, conversations over several days, tools without result', () => {
    expect(p.counters).toEqual(expected.counters);
  });

  test('sensitive file and tool failure stay only as type and mark', () => {
    const files = r.writes.filter((w) => w.includes('/cache/files/'));
    const recs = files.map((f) => JSON.parse(readFileSync(f, 'utf8')) as { calls: { toolUses: { sensitiveFile: string | null; failed: boolean | null; shell: unknown }[] }[] });
    const tools = recs.flatMap((x) => x.calls.flatMap((c) => c.toolUses));
    expect(tools.filter((t) => t.sensitiveFile === 'env')).toHaveLength(expected.sensitiveEdits.env);
    expect(tools.filter((t) => t.failed === true)).toHaveLength(expected.failedTools);
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      expect(text).not.toMatch(/SEGREDO|\.env|README|origin main|npm test|sleep 60|\/work\/long\/[^"]/);
    }
    expect(readFileSync(join(r.home, '.claudin', 'last.json'), 'utf8')).not.toMatch(/SEGREDO|README/);
  });
});
