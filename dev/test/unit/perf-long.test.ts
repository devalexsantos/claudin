import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import expected from '../fixtures/expected/long-session.json';
import { runFixture } from './helpers';

// Hand calculation (7-day period, Brasília time zone). Instants in UTC.
// P1, long conversation: 12:59:50 to 13:05:10 (320 s, the side agent and the end of the tools link the events),
// 13:29:50 to 13:30:00 (10 s), 13:40:00 to 13:43:00 (180 s, the compaction counts as an event), 12/10 11:59 to 12:00 (60 s).
// Conversation other: 40 s (22:00 on 12/10 local time). Conversation n: 10 s. Total 620 s = 10.3 min.
// P2: 8 of 11 calls with a request (72.7%) → split null.
// P4: git push 40 s, npm test 30 s; the background sleep does not count.
// P5: one gap of more than 1 hour between calls (13:43 on 12/09 to 12:00 on 12/10).
// P6: 3 active days; 1 check and 1 publish → 0.3 per day; fewer than 5 publishes → no share.
// N6: six stretches (320, 10, 180, 60, 40 and 10 s); longest 5.3 min on 12/09; 620 s ÷ 3 days = 3.4 min.
// N13: three conversations, never in the same 5-minute interval; 1 side agent call.
describe('pace in the long-session history (values computed by hand)', async () => {
  const r = await runFixture('long-session');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');

  test('P1 to P6', () => {
    expect(p.performance).toEqual(expected.performance);
  });

  test('N6, N9, N10, N13 and N17', () => {
    const { unattended, toolFailures, waiting, parallel, costPerActiveHour } = p.insights;
    expect({ unattended, toolFailures, waiting, parallel, costPerActiveHour }).toEqual(expected.performanceInsights);
  });

  test('request of each call: only after a request from the person or a tool result', () => {
    const files = r.writes.filter((w) => w.includes('/cache/files/'));
    const calls = files.flatMap((f) => (JSON.parse(readFileSync(f, 'utf8')) as { calls: { requestedAt: number | null; trigger: string }[] }).calls);
    expect(calls).toHaveLength(expected.requestedAt.calls);
    expect(calls.filter((c) => c.requestedAt !== null)).toHaveLength(expected.requestedAt.withRequest);
    expect(calls.filter((c) => c.requestedAt === null).every((c) => c.trigger === 'unknown')).toBe(true);
    expect(new Set(calls.map((c) => c.trigger))).toEqual(new Set(['user', 'tool', 'unknown']));
  });
});
