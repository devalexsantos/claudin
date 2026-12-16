// M7: scale, actions, daily log and before and after (docs/05, sections 2, 5 and 6).
import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW, BRT, reportDataOf } from './helpers';
import { runNode } from '../../node-host/run';
import { ratePerformance, rateSafety, rateSpend } from '../../../plugins/claudin/src/scale/ratings';
import type { RatingInput } from '../../../plugins/claudin/src/scale/ratings';
import { CATALOG } from '../../../plugins/claudin/src/scale/actions/catalog';
import type { ActionContext, ActionDefinition } from '../../../plugins/claudin/src/scale/actions/catalog';
import { selectActions } from '../../../plugins/claudin/src/scale/actions/select';
import { compareAround, mergeDays, statsDayRecord } from '../../../plugins/claudin/src/store/days';
import type { DayRecord, DayProject } from '../../../plugins/claudin/src/store/days';
import { lastDoneOn, markDone, parseActionsLog } from '../../../plugins/claudin/src/store/actions-log';
import { checkOutput, OutputGuardError } from '../../../plugins/claudin/src/privacy/output-guard';
import { fakeSecret } from '../../scripts/gen-fixtures';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';
import { EN } from '../../../plugins/claudin/src/report/messages/en';
import { actionText, headlineText } from '../../../plugins/claudin/src/report/text';

/** Minimal scale input: everything zeroed and green; each test changes only what matters. */
function input(over: { spend?: object; performance?: object; safety?: object; calls?: number; publishes?: number; projects?: RatingInput['projects'] } = {}): RatingInput {
  const spend = {
    tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, total: 0 },
    byDay: [{ day: '2026-12-10', calls: 10, tokens: 0, costUsd: 5 }, { day: '2026-12-11', calls: 10, tokens: 0, costUsd: 5 }],
    byModel: [], costUsd: { total: 10, perActiveDay: 5, byTokenType: null, unpricedCalls: 0 },
    subagentShare: { tokensPct: 0, costPct: 0 }, contextBands: [], above150k: { calls: 0, tokensPct: 0, costPct: 0 }, above200k: { calls: 0, tokensPct: 0, costPct: 0 },
    maxContextTokens: 0, baseContext: { sessions: 5, medianTokens: 20_000, maxTokens: 30_000 },
    sideCalls: { claudin: { calls: 0, tokens: 0, costUsd: 0 }, compaction: { calls: 0, tokens: 0, costUsd: 0 }, plugin: { calls: 0, tokens: 0, costUsd: 0 } }, extensions: [],
    coldResumes: { count: 0, extraCostUsd: 0, extraCostPct: 0, byCause: { afterPause: 0, afterCompaction: 0, other: 0 } }, byActivity: [], whereItWent: null,
    ...over.spend,
  };
  const performance = {
    activeMinutes: 100, activeMinutesByDay: [], split: { modelMinutes: 50, toolMinutes: 30, userMinutes: 20 }, toolMinutesByActivity: [], modelSecondsByBand: [], slowestPrograms: [],
    multiDaySessions: 0, longPauses: 0, compactions: 0, maxContextTokens: 0, checksPerActiveDay: 1, publishesPerActiveDay: 1, publishesWithoutCheckPct: 0, deliveries: 10, reworkPct: 0,
    ...over.performance,
  };
  const hi = (kind: string) => ({ kind, count: 0, inUnattendedMode: 0, coveredByAskRule: 0, unattendedUnguarded: 0 });
  const safety = {
    permissionModes: { default: 3 }, unattendedSessionsPct: 0, rules: { allow: 0, ask: 1, deny: 1, broad: [], broadRules: 0, risky: [], riskyRules: 0 }, guards: 2, sandbox: false, defaultMode: null,
    remote: { read: 0, change: 0, unknown: 0 }, dataSendingRequests: 0, webRequests: 0, destructiveCommands: { total: 0, byProgram: {} },
    thirdPartyExtensions: { total: 0, byKind: { 'mcp-server': 0, plugin: 0, skill: 0, hook: 0 }, seeingToolData: 0, names: [] }, selfListed: false, configFiles: 1,
    historySecrets: { likely: 0, dismissed: 0, byType: {} },
    ...over.safety,
  };
  return {
    calls: over.calls ?? 20,
    spend: spend as RatingInput['spend'],
    performance: performance as RatingInput['performance'],
    perfInsights: { publishes: { events: over.publishes ?? 10, withoutCheck: 0, overlapping: 0 } },
    safety: safety as RatingInput['safety'],
    safetyInsights: { highImpact: { total: 0, byKind: ['publish', 'remote-change', 'destructive', 'database-change', 'data-sending'].map(hi) as never }, sensitiveFiles: { total: 0, byKind: [] } },
    projects: over.projects ?? [],
  };
}

describe('usage scale (docs/05, section 2.1)', () => {
  test('limits of US$ 13 and US$ 30 per active day', () => {
    expect(rateSpend(input()).rating).toBe('green');
    expect(rateSpend(input({ spend: { costUsd: { total: 26, perActiveDay: 13, byTokenType: null, unpricedCalls: 0 } } })).rating).toBe('yellow');
    expect(rateSpend(input({ spend: { costUsd: { total: 60, perActiveDay: 30, byTokenType: null, unpricedCalls: 0 } } })).rating).toBe('yellow');
    expect(rateSpend(input({ spend: { costUsd: { total: 61, perActiveDay: 30.5, byTokenType: null, unpricedCalls: 0 } } })).rating).toBe('red');
  });
  test('no grade: fewer than 20 calls or no price', () => {
    expect(rateSpend(input({ calls: 19 }))).toEqual({ rating: 'unrated', headlines: [{ id: 'spend.unrated-few', values: {} }], findings: [] });
    expect(rateSpend(input({ spend: { costUsd: { total: null, perActiveDay: null, byTokenType: null, unpricedCalls: 3 } } })).headlines[0]?.id).toBe('spend.unrated-prices');
  });
  test('findings turn yellow, in table order, after the period cost', () => {
    const r = rateSpend(input({ spend: { above150k: { calls: 1, tokensPct: 40, costPct: 30 }, subagentShare: { tokensPct: 30, costPct: 25 }, baseContext: { sessions: 3, medianTokens: 60_000, maxTokens: 1 } } }));
    expect(r.rating).toBe('yellow');
    expect(r.findings).toEqual(['long-contexts', 'heavy-base', 'subagents']);
    expect(r.headlines).toEqual([{ id: 'spend.period-tokens', values: { tokens: 0, days: 2, tokensPerDay: 0 } }, { id: 'spend.long-contexts', values: { pct: 30 } }]);
    expect(rateSpend(input({ spend: { baseContext: { sessions: 2, medianTokens: 90_000, maxTokens: 1 } } })).rating).toBe('green');
    expect(rateSpend(input()).headlines[1]).toEqual({ id: 'spend.default', values: {} });
  });
});

describe('pace scale (docs/05, section 2.2)', () => {
  test('no grade with few deliveries and few publishes, or no time split', () => {
    expect(ratePerformance(input({ performance: { deliveries: 4 }, publishes: 4 })).rating).toBe('unrated');
    expect(ratePerformance(input({ performance: { deliveries: 4 }, publishes: 5 })).rating).toBe('green');
    expect(ratePerformance(input({ performance: { split: null } })).rating).toBe('unrated');
    expect(ratePerformance(input({ performance: { deliveries: 0, multiDaySessions: 2, maxContextTokens: 290_000 }, publishes: 0 })).headlines).toEqual([
      { id: 'performance.unrated', values: {} }, { id: 'performance.multi-day', values: { sessions: 2, tokens: 290_000 } },
    ]);
  });
  test('rework, waiting and publishing without tests', () => {
    expect(ratePerformance(input({ performance: { reworkPct: 10 } })).rating).toBe('yellow');
    expect(ratePerformance(input({ performance: { reworkPct: 20 } })).rating).toBe('red');
    const wait = (m: number) => input({ performance: { toolMinutesByActivity: [{ activity: 'wait', minutes: m }, { activity: 'test-build', minutes: m }] } });
    // wait(m): m minutes of waiting and m of testing over 2 active days = m minutes per day.
    expect(ratePerformance(wait(29)).rating).toBe('green');
    expect(ratePerformance(wait(30)).rating).toBe('yellow');
    expect(ratePerformance(wait(61)).rating).toBe('red');
    expect(ratePerformance(input({ performance: { publishesWithoutCheckPct: 50 } })).findings).toEqual(['no-check']);
  });
});

describe('safety scale (docs/05, section 2.3)', () => {
  test('worst case; reds first; "nothing found" without findings', () => {
    expect(rateSafety(input())).toEqual({ rating: 'green', headlines: [{ id: 'safety.default', values: {} }], findings: [] });
    expect(rateSafety(input({ safety: { configFiles: 0 } })).rating).toBe('unrated');
    const r = rateSafety(input({ safety: { permissionModes: { bypassPermissions: 1 }, guards: 0, dataSendingRequests: 2 } }));
    expect(r.rating).toBe('red');
    expect(r.findings).toEqual(['bypass-mode', 'no-guards', 'data-sent']);
    expect(r.headlines.map((h) => h.id)).toEqual(['safety.bypass-mode', 'safety.no-guards']);
  });
  test('control files: the sentence changes with the most frequent type', () => {
    const r = rateSafety(input({ safety: {} }));
    expect(r.rating).toBe('green');
    const i = input();
    i.safetyInsights = { ...i.safetyInsights, sensitiveFiles: { total: 3, byKind: [{ kind: 'ci-pipeline', edits: 2, sessions: 1 }, { kind: 'env', edits: 1, sessions: 1 }] } };
    expect(rateSafety(i).headlines[0]).toEqual({ id: 'safety.ai-edits-own-rules.publishing', values: { count: 3 } });
  });
});

/** Action context from the scale input. */
function ctx(i: RatingInput, findings: string[], ratings: ActionContext['ratings']): ActionContext {
  return {
    spend: i.spend, performance: i.performance, perfInsights: i.perfInsights, safety: i.safety, safetyInsights: i.safetyInsights,
    insights: { topSessions: null, newVsReread: null, weekMap: null, modelMix: null, startingWeight: { medianTokens: null, estimatedCostPct: null, trend: null }, consistency: { activeDays: 2, days: 7, longestStreak: 2, busiestDay: null, busiestDayCostPct: null } },
    projects: i.projects, findings: new Set(findings), ratings,
    gains: { longExcessUsd: 0.7, tenKBaseUsd: 0.2, afterPauseExtraUsd: 1.8, helpersOnMainModel: true, strongestCalls: 0, guarded: { git: false, rm: false } },
  };
}

describe('actions (docs/05, section 5)', () => {
  test('17 actions, unique ids, every action has the five blocks in both languages', () => {
    expect(CATALOG.length).toBe(17);
    expect(new Set(CATALOG.map((a) => a.id)).size).toBe(17);
    for (const a of CATALOG) for (const part of ['title', 'found', 'why', 'steps', 'undo', 'check']) {
      expect(`action.${a.id}.${part}` in PT_BR, `${a.id}.${part}`).toBe(true);
      expect(`action.${a.id}.${part}` in EN, `${a.id}.${part}`).toBe(true);
    }
    // Only three actions have a gain formula.
    const i = input({ spend: { above150k: { calls: 1, tokensPct: 40, costPct: 40 }, coldResumes: { count: 3, extraCostUsd: 2, extraCostPct: 20, byCause: { afterPause: 3, afterCompaction: 0, other: 0 } }, baseContext: { sessions: 5, medianTokens: 80_000, maxTokens: 1 } } });
    const c = ctx(i, ['long-contexts', 'cold-resumes', 'heavy-base'], { spend: 'yellow', performance: 'green', safety: 'green' });
    expect(CATALOG.filter((a) => a.gain(c) !== null).map((a) => [a.id, a.gain(c)])).toEqual([
      ['one-task-per-conversation', { kind: 'at-least', pct: 7 }],
      ['trim-base-context', { kind: 'per-10k-base', pct: 2 }],
      ['compact-before-pause', { kind: 'up-to', pct: 18 }],
    ]);
  });
  test('order: red, worse grade, gain, catalog; one per group; one with follow-up; safety guaranteed', () => {
    const i = input({
      spend: { above150k: { calls: 1, tokensPct: 40, costPct: 40 }, above200k: { calls: 1, tokensPct: 30, costPct: 25 }, coldResumes: { count: 3, extraCostUsd: 2, extraCostPct: 20, byCause: { afterPause: 3, afterCompaction: 0, other: 0 } } },
      projects: [{ envFiles: { tracked: ['.env'], gitignoreCoversEnv: false }, secrets: { likely: 1 } } as never],
      safety: { historySecrets: { likely: 1, dismissed: 0, byType: {} } },
    });
    const c = ctx(i, ['long-contexts', 'cold-resumes', 'env-in-git', 'secret-in-repo', 'secret-in-history'], { spend: 'yellow', performance: 'green', safety: 'red' });
    const sel = selectActions(c, new Map(), '2026-12-14');
    // rotate-exposed-key is red (secret-in-repo); env-out-of-git also has follow-up: it stays out of the three,
    // but opens the list of the others (safety has a worse grade than usage).
    expect(sel.map((a) => [a.n, a.id])).toEqual([
      [1, 'rotate-exposed-key'], [2, 'compact-before-pause'], [3, 'one-task-per-conversation'],
      [4, 'env-out-of-git'], [5, 'lower-autocompact'],
    ]);
    expect(selectActions(c, new Map(), '2026-12-14')).toEqual(sel);
  });
  test('at least one safety action among the three when safety is yellow', () => {
    const i = input({ spend: { above150k: { calls: 1, tokensPct: 40, costPct: 40 }, above200k: { calls: 1, tokensPct: 30, costPct: 25 }, coldResumes: { count: 3, extraCostUsd: 2, extraCostPct: 20, byCause: { afterPause: 3, afterCompaction: 0, other: 0 } }, baseContext: { sessions: 5, medianTokens: 80_000, maxTokens: 1 } }, safety: { dataSendingRequests: 1, rules: { allow: 1, ask: 0, deny: 0, broad: ['curl'], broadRules: 1, risky: [], riskyRules: 0 } } });
    const c = ctx(i, ['long-contexts', 'cold-resumes', 'heavy-base', 'broad-rules', 'data-sent'], { spend: 'red', performance: 'green', safety: 'yellow' });
    const top = selectActions(c, new Map(), '2026-12-14').slice(0, 3);
    expect(top.map((a) => a.id)).toEqual(['compact-before-pause', 'one-task-per-conversation', 'ask-before-push-and-delete']);
  });
  test('done less than 14 days ago: leaves the three and stays in follow-up', () => {
    const i = input({ spend: { above150k: { calls: 1, tokensPct: 40, costPct: 40 } } });
    const c = ctx(i, ['long-contexts'], { spend: 'yellow', performance: 'green', safety: 'green' });
    const recent = selectActions(c, new Map([['one-task-per-conversation', '2026-12-01']]), '2026-12-14');
    expect(recent.map((a) => [a.n, a.id, a.following])).toEqual([[0, 'one-task-per-conversation', true]]);
    const old = selectActions(c, new Map([['one-task-per-conversation', '2026-11-30']]), '2026-12-14');
    expect(old.map((a) => [a.n, a.following])).toEqual([[1, false]]);
  });
  test('action text: five blocks, mark command and gain; no key without a value', () => {
    const i = input({ spend: { above150k: { calls: 1, tokensPct: 40, costPct: 70 }, maxContextTokens: 290_000 }, performance: { multiDaySessions: 2 } });
    const c = ctx(i, ['long-contexts'], { spend: 'yellow', performance: 'green', safety: 'green' });
    const [a] = selectActions(c, new Map(), '2026-12-14');
    const pt = actionText(PT_BR, 'pt-BR', a!);
    expect(pt.split('\n').slice(0, 5)).toEqual(['AÇÃO 1 · Uma conversa por tarefa', 'Risco: baixo · Economia estimada: pelo menos 7% do uso', '', 'O QUE ACHAMOS', 'Uso em conversas com mais de 150 mil tokens de contexto: 70%. Conversas abertas por vários dias: 2. Maior contexto: 290 mil tokens.']);
    expect(pt).toContain('/claudin done 1');
    expect(actionText(EN, 'en', a!)).toContain('Estimated savings: at least 7% of usage');
    // Each finding variant also has full text.
    for (const [id, variant] of [['check-before-publish', 'no-check'], ['check-before-publish', 'rework'], ['check-before-publish', 'both'], ['remove-broad-rules', 'no-names'], ['review-extensions', 'no-names']] as const) {
      for (const [M, L] of [[PT_BR, 'pt-BR'], [EN, 'en']] as const) expect(actionText(M, L, { n: 1, id, pillar: 'safety', scope: 'claude-code', risk: 'low', gain: null, values: { variant, count: 1, seeing: 1, noCheckPct: 60, reworkPct: 12 }, following: false })).not.toMatch(/\{\w+\}|undefined/);
    }
    for (const def of CATALOG) {
      const values = Object.fromEntries(['pct', 'sessions', 'tokens', 'count', 'noCheckPct', 'reworkPct', 'min', 'guards', 'programs', 'remote', 'db', 'seeing', 'names', 'projects', 'inFiles', 'inHistory'].map((k) => [k, 1]));
      for (const [M, L] of [[PT_BR, 'pt-BR'], [EN, 'en']] as const) expect(actionText(M, L, { n: 1, id: def.id, pillar: def.pillar, scope: def.scope, risk: def.risk, gain: null, values, following: false })).not.toMatch(/\{\w+\}/);
    }
  });
  test('every pillar sentence has text and a singular form when there is 1', () => {
    expect(headlineText(PT_BR, 'pt-BR', { id: 'safety.env-in-git', values: { count: 1 } })).toBe('1 arquivo de senhas (.env) guardado junto com o código');
    expect(headlineText(PT_BR, 'pt-BR', { id: 'safety.env-in-git', values: { count: 16 } })).toBe('16 arquivos de senhas (.env) guardados junto com o código');
    expect(headlineText(PT_BR, 'pt-BR', { id: 'spend.period-tokens', values: { tokens: 41_000_000, days: 7, tokensPerDay: 5_900_000 } })).toBe('41 milhões de tokens em 7 dias · 5,9 milhões de tokens por dia de trabalho');
  });
});

/** Measured day with one project. */
function day(d: string, p: Partial<DayProject>, extra: Partial<DayRecord> = {}): DayRecord {
  return {
    schemaVersion: 1, day: d, closed: false, origin: 'measured', claudeStats: null,
    byProject: [{ projectId: 'p1', calls: 10, sessions: 1, costUsd: 10, tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 }, byModel: [], longContextCostUsd: 5, rereadExtraCostUsd: 0, helperCostUsd: 0, activeMinutes: 30, waitingMinutes: 0, userPrompts: 3, deliveries: 1, reworks: 0, publishes: 1, publishesWithoutCheck: 0, highImpact: [], sensitiveFileEdits: 0, toolResults: 5, toolFailures: 0, ...p }],
    sessionsStarted: 1, startingWeightMedian: 20_000, sessionsByMode: { default: 1 }, overlappingPublishes: 0, snapshot: null, planLimits: null, thresholdsVersion: 1, ...extra,
  };
}

describe('daily log (docs/02, sections 10 and 11)', () => {
  test('a closed day is never replaced; the open one is; Claude\'s only where there is nothing', () => {
    const stored = [day('2026-12-01', { costUsd: 99 }, { closed: true }), day('2026-12-02', { costUsd: 1 })];
    const measured = [day('2026-12-01', { costUsd: 5 }), day('2026-12-02', { costUsd: 7 })];
    const stats = [statsDayRecord({ date: '2026-12-02', sessions: 1, messages: 1, toolCalls: 1 }), statsDayRecord({ date: '2026-11-01', sessions: 2, messages: 3, toolCalls: 4 })];
    const m = mergeDays(stored, measured, stats);
    expect(m.map((d) => [d.day, d.origin, d.byProject[0]?.costUsd ?? null])).toEqual([['2026-11-01', 'claude-stats', null], ['2026-12-01', 'measured', 99], ['2026-12-02', 'measured', 7]]);
  });
  test('the limit reading and today\'s snapshot do not vanish after a run without them', () => {
    const snap = { guards: 2, broadRules: 1, thirdPartyExtensions: 0, envFilesTracked: 0, secretsLikely: 0, thresholdsVersion: 1 };
    const m = mergeDays([day('2026-12-14', {}, { snapshot: snap })], [day('2026-12-14', {})], []);
    expect(m[0]?.snapshot).toEqual(snap);
  });
  test('400 days at most', () => {
    const many = Array.from({ length: 410 }, (_, k) => statsDayRecord({ date: new Date(Date.UTC(2025, 0, 1) + k * 86_400_000).toISOString().slice(0, 10), sessions: 1, messages: 1, toolCalls: 1 }));
    expect(mergeDays([], [], many).length).toBe(400);
  });
});

describe('before and after (docs/05, section 6)', () => {
  const series = (beforeLong: number, afterLong: number, version = 1) => [
    ...['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => day(d, { longContextCostUsd: beforeLong })),
    ...['2026-12-06', '2026-12-07', '2026-12-08'].map((d) => day(d, { longContextCostUsd: afterLong }, { thresholdsVersion: version })),
  ];
  test('too early: fewer than 5 days or fewer than 2 active days on one side', () => {
    expect(compareAround(series(5, 2), 'long-context-cost-pct', '2026-12-05', '2026-12-08')).toEqual({ state: 'early', daysLeft: 4 });
  });
  test('improved, worsened or stayed the same (less than 10%); never says it was the action', () => {
    expect(compareAround(series(5, 2), 'long-context-cost-pct', '2026-12-05', '2026-12-12')).toEqual({ state: 'compared', before: 50, after: 20, direction: 'better', thresholdsChanged: false });
    expect(compareAround(series(2, 5), 'long-context-cost-pct', '2026-12-05', '2026-12-12')).toMatchObject({ direction: 'worse' });
    expect(compareAround(series(5, 5.2), 'long-context-cost-pct', '2026-12-05', '2026-12-12')).toMatchObject({ direction: 'same' });
    expect(compareAround(series(5, 2, 2), 'long-context-cost-pct', '2026-12-05', '2026-12-12')).toMatchObject({ thresholdsChanged: true });
  });
  test('locks: more is better', () => {
    const snap = (g: number) => ({ snapshot: { guards: g, broadRules: 0, thirdPartyExtensions: 0, envFilesTracked: 0, secretsLikely: 0, thresholdsVersion: 1 } });
    const d = [day('2026-12-01', {}), day('2026-12-02', {}, snap(0)), day('2026-12-06', {}), day('2026-12-07', {}, snap(3))];
    expect(compareAround(d, 'guards', '2026-12-05', '2026-12-12')).toMatchObject({ before: 0, after: 3, direction: 'better' });
  });
});

describe('actions done (actions.json)', () => {
  test('odd file counts as empty; same mark on the same day does not duplicate; last day per action', () => {
    expect(parseActionsLog('x')).toEqual({ schemaVersion: 1, done: [] });
    expect(parseActionsLog({ done: [{ id: 'Bad Id', markedDoneOn: '2026-12-01' }, { id: 'stop-bypass-mode', markedDoneOn: 'ontem' }] }).done).toEqual([]);
    let log = markDone(parseActionsLog(null), 'stop-bypass-mode', '2026-12-01');
    log = markDone(log, 'stop-bypass-mode', '2026-12-01');
    log = markDone(log, 'stop-bypass-mode', '2026-12-09');
    expect(log.done.length).toBe(2);
    expect(lastDoneOn(log).get('stop-bypass-mode')).toBe('2026-12-09');
  });
});

describe('output guard (docs/07, section 5.2)', () => {
  test('rejects secret-like shapes, long text and line breaks in names', () => {
    expect(() => checkOutput({ a: [{ name: 'app' }], b: 'texto normal' })).not.toThrow();
    expect(() => checkOutput({ projects: [{ name: 'app ' + fakeSecret('stripe') }] })).toThrow(OutputGuardError);
    expect(() => checkOutput({ deep: { list: [{ note: fakeSecret('aws') }] } })).toThrow('secret');
    expect(() => checkOutput({ name: 'linha\nquebrada' })).toThrow('newline');
    expect(() => checkOutput({ name: 'x'.repeat(121) })).toThrow('too-long');
    expect(() => checkOutput({ text: 'x'.repeat(601) })).toThrow('too-long');
    expect(() => checkOutput({ byProgram: { [fakeSecret('github')]: 1 } })).toThrow('secret');
  });
});

describe('done and anon commands, end to end', async () => {
  const home = fixtureHome('unsafe');
  const opts = { home, now: NOW, utcOffsetMinutes: BRT, quiet: true } as const;
  const first = await runNode({ ...opts, args: 'global' });
  const p7 = first.bundle?.periods.find((p) => p.id === '7d');

  test('summary with the three grades and the first action; daily logs written', () => {
    const lines = first.text.split('\n');
    expect(lines[1]).toMatch(/^Uso de tokens (VERDE|AMARELO|VERMELHO|SEM NOTA) · Ritmo (VERDE|AMARELO|VERMELHO|SEM NOTA) · Segurança (VERDE|AMARELO|VERMELHO|SEM NOTA)(?![\s\S])/);
    expect(lines[1]).toContain('Segurança VERMELHO');
    // D36: token savings right after the grades, before the first action.
    const firstAt = lines.findIndex((l) => l.startsWith('Faça primeiro: '));
    expect(firstAt).toBeGreaterThanOrEqual(2);
    for (const l of lines.slice(2, firstAt)) expect(l).toMatch(/^(Dá para economizar|Uso por dia de trabalho desde)/);
    expect(first.text.length).toBeLessThanOrEqual(400);
    expect(first.writes.some((w) => /\/days\/\d{4}-\d{2}-\d{2}\.json(?![\s\S])/.test(w))).toBe(true);
  });
  test('done 1 records the action from the last report; on the next run it is in follow-up', async () => {
    const firstAction = p7?.actions[0];
    expect(firstAction?.n).toBe(1);
    const done = await runNode({ ...opts, args: 'done 1' });
    expect(done.text).toMatch(/^Anotado: ação 1 · .+, feita em 14\/12\/2026\./);
    const log = JSON.parse(readFileSync(join(home, '.claudin', 'actions.json'), 'utf8')) as { done: { id: string }[] };
    expect(log.done.map((d) => d.id)).toEqual([firstAction?.id]);
    const again = await runNode({ ...opts, args: 'global' });
    const a7 = again.bundle?.periods.find((p) => p.id === '7d');
    expect(a7?.actions.find((a) => a.id === firstAction?.id)?.following).toBe(true);
    expect(again.bundle?.actionsLog).toEqual([{ id: firstAction?.id, markedDoneOn: '2026-12-14', comparison: { state: 'early', daysLeft: 7 } }]);
    expect((await runNode({ ...opts, args: 'done 99' })).text).toBe('Não achei a ação 99 no último relatório. Rode /claudin e use o número que aparece lá.');
    expect((await runNode({ ...opts, args: 'done' })).text).toBe('Use: /claudin done <número da ação>');
  });
  test('anon: no project name, extension name or path; the regular report stays as it was', async () => {
    const before = readFileSync(join(home, '.claudin', 'report.html'), 'utf8');
    const anon = await runNode({ ...opts, args: 'global anon' });
    expect(anon.bundle?.anonymous).toBe(true);
    const html = readFileSync(join(home, '.claudin', 'report-anonimo.html'), 'utf8');
    for (const p of first.bundle?.periods ?? []) for (const pr of p.projects) expect(html.includes(`"name":"${pr.name}"`)).toBe(false);
    // The page's fixed catalog carries the secret type keys (`ui.secret.github-token`), which are not the person's data:
    // only those are discounted. The extension name must not appear anywhere else, not even in the data block (Safety and A2).
    const outsideCatalog = html.replace(/ui\.secret\.[a-z0-9-]+/g, '');
    const data = reportDataOf(html);
    for (const n of p7?.safety.thirdPartyExtensions.names.filter((x) => !x.inline) ?? []) { expect(outsideCatalog).not.toContain(n.name); expect(data).not.toContain(n.name); }
    for (const per of anon.bundle?.periods ?? []) for (const e of per.spend.extensions) expect(e.name).toMatch(/^extensão \d+$/);
    expect(html).not.toContain(home);
    expect(html).toContain('Versão para compartilhar');
    expect(readFileSync(join(home, '.claudin', 'report.html'), 'utf8')).toBe(before);
    expect(anon.text).toContain('report-anonimo.html');
  });
});

describe('without data from previous days: nothing breaks', () => {
  test('empty history writes no day', async () => {
    const r = await runNode({ home: fixtureHome('empty'), now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    expect(r.bundle).toBeNull();
    void existsSync; void readdirSync; void writeFileSync; void mkdirSync;
    void ({} as ActionDefinition);
  });
});
