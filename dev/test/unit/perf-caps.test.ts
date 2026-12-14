import { describe, expect, test } from 'vitest';
import type { ModelCall, Session } from '../../../plugins/claudin/src/model/types';
import { performanceOf } from '../../../plugins/claudin/src/metrics/performance';

const T = Date.parse('2026-12-10T12:00:00Z');
const MIN = 60_000;
const tokens = { input: 1, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 1000, output: 10 };

function call(id: string, at: number, requestedAt: number | null, tool?: { start: number; end: number }): ModelCall {
  return {
    sessionId: 's', callId: id, at, requestedAt, trigger: requestedAt === null ? 'unknown' : 'tool', model: 'claude-opus-5-5', effort: null,
    tokens, contextTokens: 1001, isSubagent: false, attributedTo: null, speed: 'standard',
    toolUses: tool ? [{ id: `t-${id}`, name: 'Bash', activity: 'code', startedAt: tool.start, endedAt: tool.end, background: false, failed: false,
      shell: [{ program: 'ls', activity: 'code', risk: { destructive: false, remote: 'none', sendsData: false, databaseChange: false } }], sensitiveFile: null }] : [],
  };
}

describe('tetos do ritmo', () => {
  // Pedido às 12:00, chamada às 12:01 pede uma ferramenta que só volta 3 horas depois (permissão esperando).
  const s: Session = {
    id: 's', projectPath: '/p', startedAt: T, startedInWindow: true,
    calls: [call('a', T + MIN, T, { start: T + MIN, end: T + 181 * MIN }), call('b', T + 182 * MIN, T + 181 * MIN)],
    timeline: [{ at: T, kind: 'user-prompt' }, { at: T + MIN, kind: 'assistant' }, { at: T + 181 * MIN, kind: 'tool-result' }, { at: T + 182 * MIN, kind: 'assistant' }],
    permissionModes: {}, compactions: 0, firstMainCallId: 'a', priorMainCallAt: null, compactionTimes: [], daysWithCalls: 1,  secrets: [],
  };
  const r = performanceOf([s], { from: T - 60 * MIN, to: T + 300 * MIN }, () => -180, false).metrics;

  test('ferramenta parada 3 horas: não vira tempo ativo e nenhuma parte da divisão passa do total', () => {
    expect(r.activeMinutes).toBe(2); // 12:00 a 12:01 e 15:01 a 15:02
    expect(r.split).not.toBeNull();
    const sp = r.split as NonNullable<typeof r.split>;
    for (const part of [sp.modelMinutes, sp.toolMinutes, sp.userMinutes]) expect(part).toBeLessThanOrEqual(r.activeMinutes as number);
    expect(sp.modelMinutes).toBe(2);
    expect(sp.toolMinutes).toBe(0);
  });

  test('programa mais lento conta no máximo 10 minutos por execução', () => {
    expect(r.slowestPrograms).toEqual([{ program: 'ls', activity: 'code', runs: 1, totalMinutes: 10 }]);
  });
});
