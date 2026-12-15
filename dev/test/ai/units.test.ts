// Peças puras das análises com IA (docs/12, seções 4 a 8).
import { describe, expect, test } from 'vitest';
import { typedPromptText } from '../../../plugins/claudin/src/ai/typed';
import { redact } from '../../../plugins/claudin/src/ai/redact';
import { CUT_MARK, EXCERPT_LIMITS, batches, cutText, excerptChars, excerptOf, pickPrompts, projectLetter } from '../../../plugins/claudin/src/ai/excerpts';
import { checkLabels, checkRuleGroups, checkTranslations, checkWeek, cleanText, onlyKnownNumbers, parseJsonAnswer } from '../../../plugins/claudin/src/ai/validate';
import { MAX_TOPICS, emptyTopics, topicKey, topicsOf, useTopic } from '../../../plugins/claudin/src/ai/topics';
import { labelQueue, needsLabel, parseLabelsFile } from '../../../plugins/claudin/src/ai/labels';
import type { SessionFacts } from '../../../plugins/claudin/src/ai/labels';
import { hide, parseHidden, rulesGroupKey, visibility } from '../../../plugins/claudin/src/ai/findings';
import { assignCodes } from '../../../plugins/claudin/src/ai/catalog';
import { canCall, newBudget, planTooHigh } from '../../../plugins/claudin/src/ai/budget';
import { addCall, monthUsage, parseUsage } from '../../../plugins/claudin/src/ai/usage';
import { topicTrend, updateTopicDays } from '../../../plugins/claudin/src/ai/topic-days';
import { allowedNumbers } from '../../../plugins/claudin/src/ai/week-input';
import type { ConversationLabel } from '../../../plugins/claudin/src/ai/types';
import { emptyUsage } from '../../../plugins/claudin/src/ai/types';
import { LABEL_VERSION } from '../../../plugins/claudin/src/ai/prompts/version';
import { fakeSecret } from '../../scripts/gen-fixtures';

const LABELS = { secret: '[senha removida]', email: '[e-mail]', number: '[número]' };
const DAY = 86_400_000;

describe('o que conta como digitado (Q30)', () => {
  const base = { type: 'user', sessionId: 's', isSidechain: false, origin: { kind: 'human' }, promptSource: 'typed', message: { role: 'user', content: 'olá' } };
  test('vale: digitado e na fila; texto em blocos', () => {
    expect(typedPromptText(base)).toBe('olá');
    expect(typedPromptText({ ...base, promptSource: 'queued' })).toBe('olá');
    expect(typedPromptText({ ...base, message: { role: 'user', content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } })).toBe('a\nb');
  });
  test('fica de fora: sugestão aceita, sem origem, sistema, resumo, auxiliar, resultado de ferramenta, imagem, vazio', () => {
    expect(typedPromptText({ ...base, promptSource: 'suggestion_accepted' })).toBeNull();
    expect(typedPromptText({ ...base, origin: undefined })).toBeNull();
    expect(typedPromptText({ ...base, origin: { kind: 'tool' } })).toBeNull();
    expect(typedPromptText({ ...base, isMeta: true })).toBeNull();
    expect(typedPromptText({ ...base, isCompactSummary: true })).toBeNull();
    expect(typedPromptText({ ...base, isSidechain: true })).toBeNull();
    expect(typedPromptText({ ...base, message: { role: 'user', content: [{ type: 'tool_result', content: 'x' }] } })).toBeNull();
    expect(typedPromptText({ ...base, message: { role: 'user', content: [{ type: 'text', text: 'a' }, { type: 'image' }] } })).toBeNull();
    expect(typedPromptText({ ...base, message: { role: 'user', content: '   ' } })).toBeNull();
    expect(typedPromptText({ ...base, type: 'assistant' })).toBeNull();
  });
});

describe('limpeza (docs/12, seção 4.3)', () => {
  test('segredo, e-mail, número longo, endereço só com o domínio, caractere de controle', () => {
    const t = `chave ${fakeSecret('stripe')} e ${fakeSecret('github')}; mail ana.b+x@cliente.com.br; cpf 123.456.789-00; tel (11) 98765-4321; cartão 4111 1111 1111 1111; pedido 12345; https://app.exemplo.com:8080/a/b?token=x fim\u0007\u2028.`;
    const r = redact(t, LABELS);
    expect(redact(`x${fakeSecret('stripe')}y ${fakeSecret('aws')}`, LABELS)).toBe('x[senha removida] [senha removida]');
    expect(r).toBe('chave [senha removida] e [senha removida]; mail [e-mail]; cpf [número]; tel (11) [número]; cartão [número]; pedido 12345; https://app.exemplo.com fim.');
  });
  test('quebra de linha e tab ficam; \\r vira \\n', () => {
    expect(redact('a\r\nb\tc', LABELS)).toBe('a\nb\tc');
  });
});

describe('tamanho (docs/12, seção 4.2)', () => {
  test('12 pedidos: os 4 primeiros, os 4 últimos e 4 espaçados no meio', () => {
    expect(pickPrompts(3)).toEqual([0, 1, 2]);
    expect(pickPrompts(12)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const p = pickPrompts(200);
    expect(p.length).toBe(12);
    expect(p.slice(0, 4)).toEqual([0, 1, 2, 3]);
    expect(p.slice(-4)).toEqual([196, 197, 198, 199]);
    expect(p).toEqual([...p].sort((a, b) => a - b));
  });
  test('corte: 350 do começo, a marca, 150 do fim', () => {
    const t = 'a'.repeat(400) + 'b'.repeat(400);
    const c = cutText(t, 500);
    expect(c.length).toBe(500 + CUT_MARK.length);
    expect(c.startsWith('a'.repeat(350) + CUT_MARK)).toBe(true);
    expect(c.endsWith('b'.repeat(150))).toBe(true);
    expect(cutText('curto', 500)).toBe('curto');
  });
  test('e-mail procurado a partir do @: o mesmo resultado da expressão de antes, sem tempo quadrático (M12)', () => {
    const before = (t: string) => t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, LABELS.email);
    for (const c of ['fulana.cliente@empresa-exemplo.com.br', 'a@b@c.com', 'x@y', 'oi joao@ex.com e maria.s@ex.co.uk!', '@ex.com', 'a.b@c.d', 'z@-.co', 'e1@a.bc@d.ef', 'q@@w.com', 'aa@bb.cc dd@ee.f gg@hh.ii', 'x'.repeat(3000) + '@a.com']) {
      expect(redact(c, LABELS), c.slice(0, 40)).toBe(before(c).replace(/\r\n?/g, '\n'));
    }
  });
  test('200 pedidos e uma colagem de 50 mil caracteres: até 12 trechos, 5 mil caracteres', () => {
    const prompts = Array.from({ length: 200 }, (_, k) => (k === 1 ? 'x'.repeat(50_000) : `pedido ${k} ` + 'y'.repeat(600)));
    const e = excerptOf('s', 'A', prompts, LABELS);
    expect(e.items.length).toBe(12);
    expect(e.total).toBe(200);
    for (const it of e.items) expect(it.length).toBeLessThanOrEqual(EXCERPT_LIMITS.promptChars);
    expect(e.items.reduce((s, it) => s + it.length - (it.includes(CUT_MARK) ? CUT_MARK.length : 0), 0)).toBeLessThanOrEqual(EXCERPT_LIMITS.conversationChars);
  });
  test('o segredo é limpo antes do corte: nunca sobra metade de uma chave', () => {
    const key = fakeSecret('stripe');
    const e = excerptOf('s', 'A', ['p'.repeat(340) + key + 'q'.repeat(600), 'b'], LABELS);
    expect(e.items[0]).not.toContain(key.slice(0, 12));
    expect(e.items[0]).toContain('[senha removida]');
  });
  test('lotes de até 8 conversas ou 30 mil caracteres', () => {
    const big = (id: string) => excerptOf(id, 'A', Array.from({ length: 12 }, () => 'z'.repeat(500)), LABELS);
    const small = (id: string) => excerptOf(id, 'A', ['oi', 'tchau'], LABELS);
    expect(batches(Array.from({ length: 20 }, (_, k) => small(`s${k}`))).map((b) => b.length)).toEqual([8, 8, 4]);
    const bs = batches(Array.from({ length: 10 }, (_, k) => big(`b${k}`)));
    for (const b of bs) expect(b.reduce((s, e) => s + excerptChars(e), 0)).toBeLessThanOrEqual(EXCERPT_LIMITS.batchChars);
    expect(bs.flat().length).toBe(10);
  });
  test('nome neutro de projeto', () => {
    expect([0, 1, 25, 26, 27].map(projectLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });
});

describe('conferência da resposta (docs/12, seção 5.4)', () => {
  const ok = { n: 1, assunto: 'login', tipo: 'correcao', repetidos: [{ pedido: 'arrumar botão', vezes: 2 }], correcoes: 1, vagos: 1, regras: ['responda em português'], pendente: null, arriscados: ['apagar'], exemplo: { i: 2, melhor: 'diga onde', porque: 'para não adivinhar' } };
  test('cerca de código e campo a mais', () => {
    const r = checkLabels('```json\n' + JSON.stringify([{ ...ok, extra: 'x' }]) + '\n```', [3]);
    expect(r.usable).toBe(true);
    expect(r.invalidValues).toBe(0);
    expect(r.labels.get(1)).toEqual({ topic: 'login', workType: 'fix', repeated: [{ gist: 'arrumar botão', times: 2 }], corrections: 1, vague: 1, standingRules: ['responda em português'], unfinished: null, riskyAsks: ['delete'], example: { index: 1, better: 'diga onde', why: 'para não adivinhar' } });
  });
  test('valor fora da lista vira o padrão e é contado; objeto faltando fica pendente', () => {
    const r = checkLabels(JSON.stringify([{ ...ok, tipo: 'banana', arriscados: ['voar'], correcoes: -2, exemplo: { i: 9, melhor: 'x', porque: 'y' } }]), [3, 2]);
    expect(r.labels.get(1)).toMatchObject({ workType: 'other', riskyAsks: [], corrections: 0, example: null });
    expect(r.invalidValues).toBe(4);
    expect(r.labels.has(2)).toBe(false);
  });
  test('nada aproveitável: texto solto, objeto em vez de lista', () => {
    expect(checkLabels('Aqui está!', [1]).usable).toBe(false);
    expect(checkLabels(JSON.stringify(ok), [1]).usable).toBe(false);
    expect(parseJsonAnswer('não é json')).toBeNull();
  });
  test('texto da resposta vira texto puro: sem quebra, sem marcação, no tamanho', () => {
    expect(cleanText('<b>login</b>\n\u2028tela', 40)).toBe('blogin/b tela');
    expect(cleanText('x'.repeat(100), 40)?.length).toBe(40);
    expect(cleanText(5, 40)).toBeNull();
  });
  test('número inventado na leitura da semana', () => {
    // D36: a entrada não tem dólar para ninguém; os números são tokens já escritos com a unidade e parcelas.
    const allowed = allowedNumbers({ periodo: '08/12 - 14/12', forma_de_pagar: 'uso', tokens: '41 milhões de tokens', tokens_por_dia: '5,9 milhões de tokens', dias_de_trabalho: 7, notas: { gasto: 'AMARELO', ritmo: '', seguranca: '' }, achados: ['70% do uso'], assuntos: [], pedidos_repetidos: 3, nao_era_isso: 0, periodo_anterior_tokens: null, acoes: [] });
    expect(onlyKnownNumbers('Foram 41 milhões de tokens em 7 dias, 5,9 milhões por dia; 70% em conversas longas; 3 pedidos repetidos. De 08/12 a 14/12.', allowed)).toBe(true);
    expect(onlyKnownNumbers('Foram 12 pedidos.', allowed)).toBe(true);
    expect(onlyKnownNumbers('Foram 43 pedidos.', allowed)).toBe(false);
    expect(onlyKnownNumbers('Cerca de 6,2 milhões por dia.', allowed)).toBe(false);
  });
  test('leitura, grupos e traduções', () => {
    expect(checkWeek('{"leitura":"a","destaque":"b"}')).toEqual({ reading: 'a', highlight: 'b' });
    expect(checkWeek('{"leitura":"a"}')).toBeNull();
    expect(checkRuleGroups('{"grupos":[{"ids":[1,2,99],"texto":"x"},{"ids":[2],"texto":"y"},{"ids":[3],"texto":""}]}', [1, 2, 3])).toEqual([{ ids: [1, 2], text: 'x' }]);
    expect(checkTranslations('[{"n":1,"texto":"a"},{"n":5,"texto":"b"},{"n":1,"texto":"c"}]', 2)).toEqual(new Map([[1, 'a']]));
  });
});

describe('assuntos estáveis (docs/12, seção 5.5)', () => {
  test('sem diferenciar maiúsculas nem acentos; a primeira grafia fica', () => {
    const f = emptyTopics();
    expect(useTopic(f, 'p', 'Cobrança', 1, 10)).toBe('Cobrança');
    expect(useTopic(f, 'p', 'cobranca', 2, 10)).toBe('Cobrança');
    expect(topicKey('Tela de  Relatórios')).toBe('tela de relatorios');
    expect(topicsOf(f, 'p', 10)).toEqual(['Cobrança']);
  });
  test('no máximo 30 por projeto; sai o que não aparece há 90 dias', () => {
    const f = emptyTopics();
    for (let k = 0; k < 40; k++) useTopic(f, 'p', `assunto ${k}`, k, 100);
    expect(f.byProject['p']?.length).toBe(MAX_TOPICS);
    expect(topicsOf(f, 'p', 100)).not.toContain('assunto 0');
    const g = emptyTopics();
    useTopic(g, 'p', 'velho', 0, 0);
    expect(topicsOf(g, 'p', 91 * DAY)).toEqual([]);
  });
});

const facts = (id: string, prompts: number, lastAt: number, cost = 1): SessionFacts => ({ sessionId: id, projectId: 'p', startedAt: lastAt - 1000, lastAt, prompts, costByPeriod: { '30d': cost, '7d': cost }, costByDay: {} });
const label = (id: string, promptsSeen: number, labeledAt: number, version = LABEL_VERSION): ConversationLabel => ({ sessionId: id, projectId: 'p', startedAt: 0, labelVersion: version, modelId: 'm', labeledAt, promptsSeen, topic: 't', workType: 'other', repeated: [], corrections: 0, vague: 0, standingRules: [], unfinished: null, riskyAsks: [], example: null });

describe('quando rotular (docs/12, seção 5.1)', () => {
  const now = 100 * DAY;
  test('2 pedidos ou mais; rótulo de outra versão é refeito', () => {
    expect(needsLabel(facts('a', 1, now), undefined, now)).toBe(false);
    expect(needsLabel(facts('a', 2, now), undefined, now)).toBe(true);
    expect(needsLabel(facts('a', 2, now), label('a', 2, now, LABEL_VERSION + 1), now)).toBe(true);
  });
  test('conversa que cresceu: 5 pedidos novos e 24 horas rotula de novo; menos que isso, não', () => {
    expect(needsLabel(facts('a', 10, now), label('a', 5, now - DAY), now)).toBe(true);
    expect(needsLabel(facts('a', 9, now), label('a', 5, now - DAY), now)).toBe(false);
    expect(needsLabel(facts('a', 10, now), label('a', 5, now - DAY + 1), now)).toBe(false);
  });
  test('ordem: últimos 7 dias pela mais cara, depois o resto do mês; fora do mês não entra', () => {
    const q = labelQueue([facts('velha', 3, now - 40 * DAY, 9), facts('mes', 3, now - 10 * DAY, 9), facts('barata', 3, now - DAY, 1), facts('cara', 3, now - 2 * DAY, 5)], new Map(), now);
    expect(q.first.map((s) => s.sessionId)).toEqual(['cara', 'barata']);
    expect(q.rest.map((s) => s.sessionId)).toEqual(['mes']);
  });
  test('arquivo de rótulos estranho: entrada inválida descartada', () => {
    expect(parseLabelsFile({ labels: [label('a', 2, 1), { ...label('../x', 2, 1) }, { ...label('b', 2, 1), workType: 'nope' }, { ...label('c', 2, 1), topic: 'a\nb' }] }).map((l) => l.sessionId)).toEqual(['a']);
  });
});

describe('esconder e voltar (docs/12, seção 8)', () => {
  const now = 1000 * DAY;
  test('escondido some; I8 e I9 voltam com conversa iniciada mais de 30 dias depois', () => {
    const h = hide(parseHidden(null), 'i8:abcdef0123456789', now).hidden;
    expect(visibility('i8:abcdef0123456789', now + 10 * DAY, h)).toBe('hidden');
    expect(visibility('i8:abcdef0123456789', now + 31 * DAY, h)).toBe('returned');
    const h4 = hide(parseHidden(null), 'i4:s1:0', now).hidden;
    expect(visibility('i4:s1:0', now + 99 * DAY, h4)).toBe('hidden');
    expect(visibility('i4:s2:0', now, h4)).toBe('show');
  });
  test('chave de I8 sai das palavras, sem acento, em ordem: outras palavras curtas não mudam', () => {
    expect(rulesGroupKey('Responda em português')).toBe(rulesGroupKey('português, responda!'));
    expect(rulesGroupKey('rode os testes antes')).not.toBe(rulesGroupKey('responda em português'));
  });
  test('hidden.json estranho: só chaves válidas', () => {
    expect(parseHidden({ hidden: [{ key: 'i4:s:0', hiddenAt: 1 }, { key: 'x', hiddenAt: 1 }, { key: 'i8:a', hiddenAt: 'ontem' }] }).hidden).toEqual([{ key: 'i4:s:0', hiddenAt: 1 }]);
  });
  test('códigos H1, H2… na ordem; a mesma chave tem o mesmo código', () => {
    const it = (code: string | null) => ({ code, label: 'x', detail: null, values: {}, returned: false });
    const analyses = [{ id: 'i4' as const, period: '7d' as const, state: 'ready' as const, generatedAt: null, headline: null, body: null, copyText: null, values: {}, items: [it('i4:s:0'), it(null), it('i4:s:1')] },
      { id: 'i4' as const, period: '30d' as const, state: 'ready' as const, generatedAt: null, headline: null, body: null, copyText: null, values: {}, items: [it('i4:s:0')] }];
    expect(assignCodes(analyses)).toEqual({ H1: 'i4:s:0', H2: 'i4:s:1' });
    expect(analyses.flatMap((a) => a.items.map((i) => i.code))).toEqual(['H1', null, 'H2', 'H1']);
  });
});

describe('teto e medidor (docs/12, seção 7)', () => {
  test('chamadas e 90 segundos', () => {
    const b = newBudget(2, 0);
    expect(canCall(b, 0)).toBe(true);
    b.calls = 2;
    expect(canCall(b, 0)).toBe(false);
    expect(canCall(newBudget(5, 0), 90_000)).toBe(false);
  });
  test('limite do plano: 85% em qualquer janela', () => {
    expect(planTooHigh([{ kind: 'five_hour', percentUsed: 84 }], 85)).toBe(false);
    expect(planTooHigh([{ kind: 'seven_day', percentUsed: 85 }], 85)).toBe(true);
    expect(planTooHigh([{ kind: 'spend_limit', percentUsed: 99 }], 85)).toBe(false);
    expect(planTooHigh([], 85)).toBe(false);
  });
  test('custo equivalente pela tabela de preços; mês somado', () => {
    const run = emptyUsage();
    const f = parseUsage(null);
    addCall(run, f, '2026-12-14', 'claude-haiku-5-5', { input: 50_000, output: 10_000, cacheRead: 0, cacheWrite: 0 });
    addCall(run, f, '2026-11-30', 'claude-haiku-5-5', { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
    expect(run.calls).toBe(2);
    expect(run.costUsd).toBeCloseTo(0.01, 6);
    expect(monthUsage(f, '2026-12')).toMatchObject({ calls: 1 });
    expect(monthUsage(f, '2026-12').costUsd).toBeCloseTo(0.01, 6);
  });
});

describe('Evolução por assunto', () => {
  test('dia com histórico é recalculado; o mais antigo fica como estava', () => {
    const stored = { '2026-11-01': [{ projectId: 'p', topic: 'antigo', costUsd: 9 }], '2026-12-10': [{ projectId: 'p', topic: 'velho', costUsd: 1 }] };
    const s: SessionFacts = { ...facts('a', 3, 0), costByDay: { '2026-12-10': 2, '2026-12-11': 3 } };
    const td = updateTopicDays(stored, [s], new Map([['a', { ...label('a', 3, 0), topic: 'login' }]]), '2026-12-01');
    expect(td).toEqual({ '2026-11-01': [{ projectId: 'p', topic: 'antigo', costUsd: 9 }], '2026-12-10': [{ projectId: 'p', topic: 'login', costUsd: 2 }], '2026-12-11': [{ projectId: 'p', topic: 'login', costUsd: 3 }] });
    expect(topicTrend(td, null)).toEqual([{ month: '2026-11', projectId: 'p', topic: 'antigo', costUsd: 9 }, { month: '2026-12', projectId: 'p', topic: 'login', costUsd: 5 }]);
    expect(topicTrend(td, 'outro')).toEqual([]);
  });
});
