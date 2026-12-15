// Marco 6: o que o próprio Claude já calcula (docs/03, seção 2; docs/04, seção 5.2: A4, A5, A6).
import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';
import { OWN_MARKERS } from '../../scripts/gen-fixtures';
import { planLimitsOf } from '../../../plugins/claudin/src/metrics/plan-limits';
import { parseStatsCache } from '../../../plugins/claudin/src/parse/claude-stats';
import { addFacet, emptyInsightsAcc, insightsOf, KNOWN_LABELS, latestReportDate } from '../../../plugins/claudin/src/parse/insights-data';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';
import { EN } from '../../../plugins/claudin/src/report/messages/en';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('limite do plano (A4)', () => {
  const h = 3_600_000;
  test('projeção só com 20% da janela decorrida, limitada a 999', () => {
    const p = planLimitsOf([
      { kind: 'five_hour', percentUsed: 30, resetsAt: new Date(NOW + 2 * h).toISOString() },
      { kind: 'seven_day', percentUsed: 10, resetsAt: new Date(NOW + 156 * h).toISOString() },
      { kind: 'spend_limit', percentUsed: 5 },
    ], NOW);
    expect(p?.windows).toEqual([
      { id: 'five_hour', usedPct: 30, resetsAt: new Date(NOW + 2 * h).toISOString(), projectedPct: 50 },
      { id: 'seven_day', usedPct: 10, resetsAt: new Date(NOW + 156 * h).toISOString(), projectedPct: null },
      { id: 'spend_limit', usedPct: 5, resetsAt: null, projectedPct: null },
    ]);
    expect(planLimitsOf([{ kind: 'five_hour', percentUsed: 100, resetsAt: new Date(NOW + 4.9 * h).toISOString() }], NOW - 0)?.windows[0]?.projectedPct).toBeNull();
    expect(planLimitsOf([{ kind: 'five_hour', percentUsed: 90, resetsAt: new Date(NOW + 3.9 * h).toISOString() }], NOW)?.windows[0]?.projectedPct).toBe(409);
    expect(planLimitsOf([{ kind: 'five_hour', percentUsed: 99, resetsAt: new Date(NOW + 4.05 * h).toISOString() }], NOW)?.windows[0]?.projectedPct).toBeNull();
  });
  test('vazio ou estranho: sem bloco', () => {
    expect(planLimitsOf([], NOW)).toBeNull();
    expect(planLimitsOf([{ kind: 'five_hour', percentUsed: Number.NaN }], NOW)).toBeNull();
    expect(planLimitsOf([{ kind: 'Janela Com Texto', percentUsed: 1 }], NOW)?.windows[0]?.id).toBe('other');
  });
});

describe('stats-cache.json (A5)', () => {
  test('campo com tipo errado vale nulo; arquivo estranho não quebra', () => {
    expect(parseStatsCache(null)).toBeNull();
    expect(parseStatsCache([1, 2])).toBeNull();
    const r = parseStatsCache({ totalSessions: 'muitas', firstSessionDate: 7, hourCounts: [1], dailyActivity: 'x' });
    expect(r).toEqual({ allTime: { firstSessionDate: null, totalSessions: null, totalMessages: null, busiestHours: [], computedUntil: null }, days: [] });
  });
});

describe('rótulos do /insights (A6)', () => {
  test('todo rótulo conhecido tem frase nos dois idiomas', () => {
    for (const [field, ids] of Object.entries(KNOWN_LABELS)) {
      for (const id of [...ids, 'other']) {
        const k = `own.${field}.${id}`;
        expect(k in PT_BR, k).toBe(true);
        expect(k in EN, k).toBe(true);
      }
    }
  });
  test('texto livre e categoria aberta não entram; desconhecido vira "outro"', () => {
    const acc = emptyInsightsAcc();
    addFacet(acc, { outcome: 'fully_achieved', underlying_goal: 'segredo', goal_categories: { livre: 1 }, friction_counts: { 'frase inteira aqui': 2, novo_rotulo: 1 } });
    addFacet(acc, 'lixo');
    const r = insightsOf(acc, null, null);
    expect(r?.sessionsAnalyzed).toBe(1);
    expect(r?.friction).toEqual([{ id: 'other', count: 3 }]);
    expect(r?.unknownValues).toBe(2);
    expect(r?.unknownLabels).toEqual({ 'friction.novo_rotulo': 1 });
    expect(JSON.stringify(r)).not.toMatch(/segredo|livre|frase inteira/);
    expect(insightsOf(emptyInsightsAcc(), null, null)).toBeNull();
  });
  test('data do relatório mais recente pelo nome', () => {
    expect(latestReportDate(['report.html', 'report-2026-12-01-101010.html', 'report-2026-12-09-080000.html', 'report-2027-01-01.html'])).toBe('2026-12-09');
    expect(latestReportDate(['report.html'])).toBeNull();
  });
});

describe('histórico claude-own', async () => {
  const home = fixtureHome('claude-own');
  const h = 3_600_000;
  const glob = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global', rateLimits: [{ kind: 'five_hour', percentUsed: 30, resetsAt: new Date(NOW + 2 * h).toISOString() }], policy: { permissions: { deny: ['x'] } } });
  const own = glob.bundle?.claudeOwn;

  test('totais do próprio Claude e dias de antes do histórico', () => {
    expect(own?.allTime).toEqual({ firstSessionDate: '2025-03-04', totalSessions: 420, totalMessages: 9100, busiestHours: [14, 15, 9], computedUntil: '2026-12-10' });
    expect(own?.statsDays).toEqual([
      { date: '2025-03-04', sessions: 2, messages: 50, toolCalls: 10 },
      { date: '2026-12-11', sessions: 1, messages: 30, toolCalls: 3 },
    ]);
  });
  test('rótulos contados à mão', () => {
    const i = own?.insights;
    expect(i?.sessionsAnalyzed).toBe(3);
    expect(i?.reportDate).toBe('2026-12-09');
    expect(i?.reportPath).toBe(join(home, '.claude', 'usage-data', 'report.html'));
    expect(i?.outcomes).toEqual([{ id: 'fully_achieved', count: 2 }, { id: 'partially_achieved', count: 1 }]);
    expect(i?.helpfulness).toEqual([{ id: 'essential', count: 2 }, { id: 'very_helpful', count: 1 }]);
    expect(i?.sessionTypes).toEqual([{ id: 'single_task', count: 2 }, { id: 'other', count: 1 }]);
    expect(i?.primarySuccess).toEqual([{ id: 'good_debugging', count: 2 }]);
    expect(i?.satisfaction).toEqual([{ id: 'satisfied', count: 2 }, { id: 'dissatisfied', count: 1 }, { id: 'likely_satisfied', count: 1 }]);
    expect(i?.friction).toEqual([{ id: 'other', count: 3 }, { id: 'buggy_code', count: 2 }, { id: 'wrong_approach', count: 1 }]);
    expect(i?.unknownValues).toBe(2);
    expect(i?.unknownLabels).toEqual({ 'sessionType.brand_new_type': 1 });
  });
  test('limite do plano e configuração da organização', () => {
    expect(own?.planLimits?.windows.map((w) => [w.id, w.usedPct, w.projectedPct])).toEqual([['five_hour', 30, 50]]);
    expect(own?.managedSettings).toEqual({ present: true });
    expect(glob.bundle?.notVerified.filter((x) => x === 'plan-limits' || x === 'managed-settings')).toEqual([]);
    expect(glob.bundle?.notVerified).toEqual(expect.arrayContaining(['usage-outside-this-machine', 'backup-and-restore', 'production-separation', 'code-vulnerabilities']));
  });
  test('texto livre, categoria aberta e primeiro pedido não chegam a saída nenhuma', () => {
    const files = filesUnder(join(home, '.claudin'));
    expect(files.length).toBeGreaterThan(2);
    for (const f of [...files]) {
      const t = readFileSync(f, 'utf8');
      for (const m of OWN_MARKERS) expect(t.includes(m) ? `${f.slice(home.length)}: ${m}` : null).toBeNull();
    }
    for (const m of OWN_MARKERS) expect(glob.text.includes(m)).toBe(false);
  });
  test('escopo do projeto: só as conversas do projeto', async () => {
    const proj = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', cwd: join(home, 'work', 'alpha') });
    const i = proj.bundle?.claudeOwn?.insights;
    expect(i?.sessionsAnalyzed).toBe(1);
    expect(i?.outcomes).toEqual([{ id: 'fully_achieved', count: 1 }]);
    expect(proj.bundle?.notVerified.filter((x) => x === 'plan-limits' || x === 'managed-settings')).toEqual(['plan-limits']);
    expect(proj.bundle?.claudeOwn?.managedSettings).toEqual({ present: false });
  });
  test('sem os arquivos do /insights nem stats-cache: nulo, e nada quebra', async () => {
    const r = await runNode({ home: fixtureHome('single'), now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    expect(r.bundle?.claudeOwn).toEqual({ planLimits: null, allTime: null, statsDays: [], insights: null, managedSettings: { present: false } });
    expect(r.bundle?.notVerified.filter((x) => x === 'plan-limits' || x === 'managed-settings')).toEqual(['plan-limits']);
  });
});
