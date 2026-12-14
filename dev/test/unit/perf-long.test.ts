import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import expected from '../fixtures/expected/long-session.json';
import { runFixture } from './helpers';

// Conta à mão (período de 7 dias, fuso de Brasília). Instantes em UTC.
// P1, conversa longa: 12:59:50 a 13:05:10 (320 s, o agente auxiliar e o fim das ferramentas ligam os eventos),
// 13:29:50 a 13:30:00 (10 s), 13:40:00 a 13:43:00 (180 s, a compactação conta como evento), 10/12 11:59 a 12:00 (60 s).
// Conversa other: 40 s (22:00 de 10/12 no horário local). Conversa n: 10 s. Total 620 s = 10,3 min.
// P2: 8 de 11 chamadas com pedido (72,7%) → split null.
// P4: git push 40 s, npm test 30 s; o sleep em segundo plano não conta.
// P5: um intervalo de mais de 1 hora entre chamadas (13:43 de 09/12 até 12:00 de 10/12).
// P6: 3 dias ativos; 1 verificação e 1 publicação → 0,3 por dia; menos de 5 publicações → sem parcela.
// N6: seis trechos (320, 10, 180, 60, 40 e 10 s); maior 5,3 min em 09/12; 620 s ÷ 3 dias = 3,4 min.
// N13: três conversas, nunca no mesmo intervalo de 5 minutos; 1 chamada de agente auxiliar.
describe('ritmo no histórico long-session (valores calculados à mão)', async () => {
  const r = await runFixture('long-session');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');

  test('P1 a P6', () => {
    expect(p.performance).toEqual(expected.performance);
  });

  test('N6, N9, N10, N13 e N17', () => {
    const { unattended, toolFailures, waiting, parallel, costPerActiveHour } = p.insights;
    expect({ unattended, toolFailures, waiting, parallel, costPerActiveHour }).toEqual(expected.performanceInsights);
  });

  test('pedido de cada chamada: só depois de pedido da pessoa ou resultado de ferramenta', () => {
    const files = r.writes.filter((w) => w.includes('/cache/files/'));
    const calls = files.flatMap((f) => (JSON.parse(readFileSync(f, 'utf8')) as { calls: { requestedAt: number | null; trigger: string }[] }).calls);
    expect(calls).toHaveLength(expected.requestedAt.calls);
    expect(calls.filter((c) => c.requestedAt !== null)).toHaveLength(expected.requestedAt.withRequest);
    expect(calls.filter((c) => c.requestedAt === null).every((c) => c.trigger === 'unknown')).toBe(true);
    expect(new Set(calls.map((c) => c.trigger))).toEqual(new Set(['user', 'tool', 'unknown']));
  });
});
