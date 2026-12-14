import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import expected from '../fixtures/expected/long-session.json';
import { runFixture } from './helpers';
import { projectIdOf } from '../../../plugins/claudin/src/metrics/insights';

describe('gasto completo no histórico long-session (valores calculados à mão)', async () => {
  const r = await runFixture('long-session');
  const p = r.bundle?.periods.find((x) => x.id === '7d');
  if (!p) throw new Error('sem período');
  const s = p.spend;

  test('chamadas, conversas e custo', () => {
    expect(p.calls).toBe(expected.calls);
    expect(p.sessions).toBe(expected.sessions);
    expect(s.costUsd.total).toBeCloseTo(expected.costUsd, 10);
  });

  test('G5 peso de partida', () => {
    expect(s.baseContext).toEqual(expected.baseContext);
  });

  test('G6 releitura depois de pausa, com causa', () => {
    expect(s.coldResumes.count).toBe(expected.coldResumes.count);
    expect(s.coldResumes.extraCostUsd).toBeCloseTo(expected.coldResumes.extraCostUsd, 10);
    expect(s.coldResumes.extraCostPct).toBe(expected.coldResumes.extraCostPct);
    expect(s.coldResumes.byCause).toEqual(expected.coldResumes.byCause);
  });

  test('G7 custo por atividade', () => {
    expect(s.byActivity.map((a) => ({ activity: a.activity, calls: a.calls, costPct: a.costPct }))).toEqual(expected.byActivity);
  });

  test('A1: quatro fatias que somam 100', () => {
    expect(s.whereItWent).toEqual(expected.whereItWent);
    const w = s.whereItWent;
    if (!w) throw new Error('sem A1');
    expect(Math.round((w.rereadAfterPausePct + w.helpersPct + w.longConversationsPct + w.restPct) * 10) / 10).toBe(100);
  });

  test('N15 peso de partida', () => {
    expect(p.insights.startingWeight).toEqual(expected.startingWeight);
  });

  test('N2 conversas mais caras: sem caminho, com identificador do projeto', () => {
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

  test('N16 constância', () => {
    expect(p.insights.consistency).toEqual(expected.consistency);
  });

  test('abaixo da amostra mínima: null, nunca zero', () => {
    for (const k of expected.nullBelowMinimum) expect(p.insights[k as 'newVsReread']).toBeNull();
  });

  test('contadores: compactações, conversas em vários dias, ferramentas sem resultado', () => {
    expect(p.counters).toEqual(expected.counters);
  });

  test('arquivo sensível e falha de ferramenta ficam só como tipo e marca', () => {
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
