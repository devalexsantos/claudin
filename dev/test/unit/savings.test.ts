// Economia de tokens (D36): possível pela maior economia estimada; conquistada pelo uso por dia antes e depois.
import { describe, expect, test } from 'vitest';
import { savingsOf } from '../../../plugins/claudin/src/report/savings';
import type { DayRecord } from '../../../plugins/claudin/src/store/days';
import type { SelectedAction } from '../../../plugins/claudin/src/scale/actions/select';

function act(id: string, gain: SelectedAction['gain'], following = false): SelectedAction {
  return { n: 1, id, pillar: 'spend', scope: 'claude-code', risk: 'low', gain, values: {}, following } as SelectedAction;
}

/** Dia medido com `tokens` tokens de leitura no projeto p1 (e `other` no p2). */
function day(d: string, tokens: number, other = 0): DayRecord {
  const proj = (projectId: string, t: number) => ({ projectId, calls: t > 0 ? 5 : 0, tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: t, output: 0 } });
  return { schemaVersion: 1, day: d, closed: true, origin: 'measured', claudeStats: null, byProject: [proj('p1', tokens), proj('p2', other)], sessionsStarted: 1, startingWeightMedian: null, sessionsByMode: {}, overlappingPublishes: 0, snapshot: null, planLimits: null, thresholdsVersion: 1 } as unknown as DayRecord;
}

describe('economia de tokens (D36)', () => {
  test('possível: a maior economia entre as ações em aberto; "a cada 10 mil" e acompanhadas ficam fora', () => {
    const s = savingsOf({ actions: [act('compact-before-pause', { kind: 'up-to', pct: 12 }), act('one-task-per-conversation', { kind: 'at-least', pct: 30 }), act('trim-base-context', { kind: 'per-10k-base', pct: 50 }), act('cheaper-subagents', { kind: 'up-to', pct: 40 }, true)], days: [], marks: [], today: '2026-12-15' });
    expect(s).toEqual({ possible: { kind: 'at-least', pct: 30, actionId: 'one-task-per-conversation' }, achieved: null });
    expect(savingsOf({ actions: [act('ask-before-push-and-delete', null)], days: [], marks: [], today: '2026-12-15' }).possible).toBeNull();
    // Abaixo de 5% não vira destaque.
    expect(savingsOf({ actions: [act('compact-before-pause', { kind: 'up-to', pct: 4 })], days: [], marks: [], today: '2026-12-15' }).possible).toBeNull();
  });

  test('conquistada: média por dia de trabalho, 7 dias antes da primeira ação de uso contra os últimos 7 dias', () => {
    // Antes (01 a 07): 3 dias de uso, 1000 cada. Marcada em 08. Depois: 09 a 14, com dias de 600 e 400.
    const days = [day('2026-12-02', 1000, 500), day('2026-12-04', 1000), day('2026-12-06', 1000), day('2026-12-07', 0), day('2026-12-10', 600), day('2026-12-12', 400), day('2026-12-14', 500)];
    const marks = [{ id: 'remove-broad-rules', markedDoneOn: '2026-12-01' }, { id: 'compact-before-pause', markedDoneOn: '2026-12-08' }];
    const s = savingsOf({ actions: [], days, marks, today: '2026-12-15' });
    // Antes: (1500 + 1000 + 1000) / 3 = 1167. Depois: (600 + 400 + 500) / 3 = 500. Queda: 57%.
    expect(s.achieved).toEqual({ state: 'compared', beforeTokens: 1167, afterTokens: 500, pct: 57 });
    // Por projeto: só o p1. Antes 1000, depois 500.
    expect(savingsOf({ actions: [], days, marks, today: '2026-12-15', projectId: 'p1' }).achieved).toEqual({ state: 'compared', beforeTokens: 1000, afterTokens: 500, pct: 50 });
  });

  test('cedo demais: menos de 5 dias ou menos de 2 dias de uso de um lado', () => {
    const days = [day('2026-12-08', 1000), day('2026-12-09', 1000), day('2026-12-11', 500), day('2026-12-12', 500)];
    expect(savingsOf({ actions: [], days, marks: [{ id: 'compact-before-pause', markedDoneOn: '2026-12-10' }], today: '2026-12-13' }).achieved).toEqual({ state: 'early' });
    expect(savingsOf({ actions: [], days: days.slice(0, 3), marks: [{ id: 'compact-before-pause', markedDoneOn: '2026-12-10' }], today: '2026-12-16' }).achieved).toEqual({ state: 'early' });
  });

  test('uso que subiu: porcentagem negativa, sem esconder', () => {
    const days = [day('2026-12-02', 500), day('2026-12-04', 500), day('2026-12-10', 1000), day('2026-12-12', 1000)];
    expect(savingsOf({ actions: [], days, marks: [{ id: 'one-task-per-conversation', markedDoneOn: '2026-12-08' }], today: '2026-12-15' }).achieved).toEqual({ state: 'compared', beforeTokens: 500, afterTokens: 1000, pct: -100 });
  });
});
