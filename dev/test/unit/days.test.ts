// Registro diário de ponta a ponta com o histórico `ninety-days` (docs/07, seção 2; docs/05, seção 6).
import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';

describe('90 dias: dias fechados, Evolução e antes e depois', async () => {
  const home = fixtureHome('ninety-days');
  const daysDir = join(home, '.claudin', 'days');
  const snapshot = () => Object.fromEntries(readdirSync(daysDir).map((n) => [n, readFileSync(join(daysDir, n), 'utf8')]));
  const before = snapshot();
  const first = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
  const afterFirst = snapshot();

  test('os 60 dias antigos, fechados, ficam como estavam', () => {
    const old = Object.keys(before);
    expect(old.length).toBe(60);
    for (const n of old) expect(afterFirst[n]).toBe(before[n]);
  });
  test('os 30 dias com conversa viram registros; fecham os de 2 dias ou mais; hoje fica aberto com o retrato', () => {
    const recent = Object.keys(afterFirst).filter((n) => !(n in before));
    expect(recent.length).toBe(30);
    const rec = (n: string) => JSON.parse(afterFirst[n] as string) as { closed: boolean; origin: string; snapshot: unknown; byProject: { costUsd: number }[] };
    expect(rec('2026-12-14.json').closed).toBe(false);
    expect(rec('2026-12-13.json').closed).toBe(false);
    expect(rec('2026-12-12.json').closed).toBe(true);
    expect(rec('2026-12-14.json').snapshot).not.toBeNull();
    expect(rec('2026-12-12.json').snapshot).toBeNull();
    expect(recent.every((n) => rec(n).origin === 'measured' && rec(n).byProject.length === 1)).toBe(true);
  });
  test('Evolução: 90 dias no pacote, em ordem', () => {
    const days = first.bundle?.days ?? [];
    expect(days.length).toBe(90);
    expect(days[0]?.day).toBe('2026-09-16');
    expect(days.at(-1)?.day).toBe('2026-12-14');
  });
  test('antes e depois: a parte em conversas longas caiu depois da marca; nunca diz que foi a ação', () => {
    expect(first.bundle?.actionsLog).toEqual([{ id: 'one-task-per-conversation', markedDoneOn: '2026-12-04', comparison: { state: 'compared', before: 100, after: 0, direction: 'better', thresholdsChanged: false } }]);
  });
  test('segunda execução: dia fechado não é regravado', async () => {
    const mtimes = Object.fromEntries(readdirSync(daysDir).map((n) => [n, statSync(join(daysDir, n)).mtimeMs]));
    await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    for (const n of Object.keys(mtimes).filter((x) => x < '2026-12-13.json')) expect(statSync(join(daysDir, n)).mtimeMs).toBe(mtimes[n]);
    // Um dia depois: o 13/12 fecha; o 12/12 continua igual.
    const next = await runNode({ home, now: NOW + 86_400_000, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    expect(next.bundle?.days.find((d) => d.day === '2026-12-13')?.closed).toBe(true);
    expect(readFileSync(join(daysDir, '2026-12-12.json'), 'utf8')).toBe(afterFirst['2026-12-12.json']);
  });
});
