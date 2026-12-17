// D39: nothing the AI found is cut from the report, and the per-conversation limit (3, 5 or 10) is the person's.
// Made-up conversations only.
import { describe, expect, test } from 'vitest';
import { buildAnalyses } from '../../../plugins/claudin/src/ai/catalog';
import type { CatalogInput } from '../../../plugins/claudin/src/ai/catalog';
import { needsLabel, parseLabelsFile } from '../../../plugins/claudin/src/ai/labels';
import type { SessionFacts } from '../../../plugins/claudin/src/ai/labels';
import { checkLabels } from '../../../plugins/claudin/src/ai/validate';
import { labelsStatic, labelsTokensPerConversation } from '../../../plugins/claudin/src/ai/prompts/labels';
import { estimateAnalyses } from '../../../plugins/claudin/src/ai/estimate';
import { COPY_TEXT_MAX } from '../../../plugins/claudin/src/privacy/output-guard';
import type { ConversationLabel, PerConversation, WorkType } from '../../../plugins/claudin/src/ai/types';
import { LABEL_VERSION } from '../../../plugins/claudin/src/ai/prompts/version';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 14, 12);

const facts = (id: string, daysAgo: number, cost: number): SessionFacts => ({
  sessionId: id, projectId: 'p', startedAt: NOW - daysAgo * DAY, lastAt: NOW - daysAgo * DAY + 3_600_000, prompts: 6,
  costByPeriod: { '30d': cost, '7d': cost }, costByDay: {},
});

function label(id: string, daysAgo: number, over: Partial<ConversationLabel> = {}): ConversationLabel {
  return {
    sessionId: id, projectId: 'p', startedAt: NOW - daysAgo * DAY, labelVersion: LABEL_VERSION, modelId: 'm', labeledAt: NOW,
    promptsSeen: 6, topic: 'tela de login', workType: 'fix', repeated: [], corrections: 0, vague: 0, standingRules: [],
    unfinished: null, riskyAsks: [], example: null, perConversation: 3, ...over,
  };
}

const WORK = { new: 'novo', fix: 'correção', visual: 'visual', question: 'dúvida', setup: 'config', data: 'dados', publish: 'publicar', other: 'outro' } satisfies Record<WorkType, string>;

function input(sessions: SessionFacts[], labels: ConversationLabel[], perConversation = 3, ruleGroups: CatalogInput['ruleGroups'] = null): CatalogInput {
  return {
    now: NOW, periods: [{ id: '30d', from: NOW - 30 * DAY, to: NOW, calls: 100 }], sessions,
    labels: new Map(labels.map((l) => [l.sessionId, l])), pendingLabels: 0, disabled: new Set(), hidden: [], week: null,
    ruleGroups, translations: null, translateOn: false, perConversation,
    text: { work: WORK, risky: { 'publish-unchecked': 'a', delete: 'b', 'paste-secret': 'c', 'skip-confirmation': 'd' }, rulesCopy: 'Lembre sempre:' },
  };
}

const ana = (all: ReturnType<typeof buildAnalyses>, id: string) => all.find((a) => a.id === id && (a.period === '30d' || a.period === '14d'));

describe('every finding, in a clear order (D39)', () => {
  test('repeated requests: all of them, the most repeated first, not the most expensive conversation first', () => {
    const sessions = Array.from({ length: 8 }, (_, k) => facts(`s${k}`, k + 1, 10 - k));
    const labels = sessions.map((s, k) => label(s.sessionId, k + 1, { repeated: [{ gist: `pedido ${k}`, times: k === 7 ? 6 : 2 }] }));
    const items = ana(buildAnalyses(input(sessions, labels)), 'i4')!.items;
    expect(items).toHaveLength(8);
    expect(items[0]!.label).toBe('pedido 7');
    expect(items.slice(1).map((i) => i.label)).toEqual(['pedido 0', 'pedido 1', 'pedido 2', 'pedido 3', 'pedido 4', 'pedido 5', 'pedido 6']);
  });

  test('left half-done: all of the last 14 days, the most recent first', () => {
    const sessions = [facts('velha', 12, 9), facts('nova', 1, 1), facts('meio', 6, 5), facts('fora', 20, 9)];
    const labels = sessions.map((s, k) => label(s.sessionId, [12, 1, 6, 20][k]!, { unfinished: `pendente ${s.sessionId}` }));
    expect(ana(buildAnalyses(input(sessions, labels)), 'i6')!.items.map((i) => i.label)).toEqual(['pendente nova', 'pendente meio', 'pendente velha']);
  });

  test('ways of asking and topics: no cut at 3 or 8', () => {
    const sessions = Array.from({ length: 12 }, (_, k) => facts(`s${k}`, k + 1, 12 - k));
    const labels = sessions.map((s, k) => label(s.sessionId, k + 1, { topic: `assunto ${k}`, vague: 1, example: { original: 'faz aí', better: `diga onde ${k}`, why: 'para não adivinhar' } }));
    const all = buildAnalyses(input(sessions, labels));
    expect(ana(all, 'i7')!.items).toHaveLength(12);
    expect(ana(all, 'i2')!.items).toHaveLength(12);
  });
});

describe('the per-conversation limit (D39)', () => {
  test('the default instruction is the one before D39; 5 and 10 change only the two limits', () => {
    for (const l of ['pt-BR', 'en'] as const) {
      expect(labelsStatic(l, 3)).toBe(labelsStatic(l));
      const five = labelsStatic(l, 5);
      expect(five).toContain('"repetidos": até 5 itens');
      expect(five).toContain('"regras": até 5 instruções');
      expect(five.replace(/até 5 (itens|instruções)/g, 'até 3 $1')).toBe(labelsStatic(l));
    }
    expect([3, 5, 10].map((n) => labelsTokensPerConversation(n as PerConversation))).toEqual([350, 450, 700]);
  });

  test('the reply check keeps up to the chosen limit', () => {
    const reply = JSON.stringify([{ n: 1, assunto: 'login', tipo: 'correcao', repetidos: Array.from({ length: 12 }, (_, k) => ({ pedido: `p${k}`, vezes: 2 })), correcoes: 0, vagos: 0, regras: Array.from({ length: 12 }, (_, k) => `regra ${k}`), pendente: null, arriscados: [], exemplo: null }]);
    for (const n of [3, 5, 10]) {
      const l = checkLabels(reply, [4], n).labels.get(1)!;
      expect(l.repeated).toHaveLength(n);
      expect(l.standingRules).toHaveLength(n);
    }
    expect(checkLabels(reply, [4]).labels.get(1)!.repeated).toHaveLength(3);
  });

  test('a raised limit reads the conversation again; a lowered one does not', () => {
    const f = facts('a', 2, 1);
    expect(needsLabel(f, label('a', 2), NOW, 3)).toBe(false);
    expect(needsLabel(f, label('a', 2), NOW, 5)).toBe(true);
    expect(needsLabel(f, label('a', 2, { perConversation: 10 }), NOW, 5)).toBe(false);
  });

  test('labels from before D39 were made with 3; a stored limit keeps its items', () => {
    const base = { sessionId: 'a', projectId: 'p', topic: 'login', workType: 'fix', startedAt: 1, labelVersion: LABEL_VERSION, labeledAt: 2, promptsSeen: 4, corrections: 0, vague: 0 };
    const many = { repeated: Array.from({ length: 12 }, (_, k) => ({ gist: `p${k}`, times: 2 })), standingRules: Array.from({ length: 12 }, (_, k) => `regra ${k}`) };
    const [old] = parseLabelsFile({ labels: [{ ...base, ...many }] });
    expect(old!.perConversation).toBe(3);
    expect(old!.repeated).toHaveLength(3);
    const [ten] = parseLabelsFile({ labels: [{ ...base, ...many, perConversation: 10 }] });
    expect(ten!.perConversation).toBe(10);
    expect(ten!.repeated).toHaveLength(10);
    expect(ten!.standingRules).toHaveLength(10);
    expect(parseLabelsFile({ labels: [{ ...base, perConversation: 7 }] })[0]!.perConversation).toBe(3);
  });

  test('labels made with 10, shown under 3: each conversation gives 3', () => {
    const labels = [label('a', 1, { perConversation: 10, repeated: Array.from({ length: 10 }, (_, k) => ({ gist: `p${k}`, times: 2 })) })];
    expect(ana(buildAnalyses(input([facts('a', 1, 1)], labels, 3)), 'i4')!.items).toHaveLength(3);
    expect(ana(buildAnalyses(input([facts('a', 1, 1)], labels, 10)), 'i4')!.items).toHaveLength(10);
  });

  test('the estimate grows with the limit', () => {
    const queue = Array.from({ length: 10 }, (_, k) => facts(`s${k}`, k + 1, 1));
    const at = (n: PerConversation) => estimateAnalyses({ queue, locale: 'pt-BR', tier: 'fast', disabled: [], perConversation: n }).tokens.high;
    expect(at(3)).toBe(estimateAnalyses({ queue, locale: 'pt-BR', tier: 'fast', disabled: [] }).tokens.high);
    expect(at(5)).toBeGreaterThan(at(3));
    expect(at(10)).toBeGreaterThan(at(5));
  });

  test('the rules sentence to paste stays under the output limit, however many rules', () => {
    const groups = Array.from({ length: 60 }, (_, k) => ({ text: `regra número ${k} `.padEnd(90, 'x'), sessionIds: ['a', 'b'], lastStartedAt: NOW - DAY }));
    const i8 = buildAnalyses(input([], [], 10, groups)).find((a) => a.id === 'i8')!;
    expect(i8.items).toHaveLength(60);
    expect(i8.copyText!.length).toBeLessThanOrEqual(COPY_TEXT_MAX);
    expect(i8.copyText!.startsWith('Lembre sempre: regra número 0')).toBe(true);
  });
});
