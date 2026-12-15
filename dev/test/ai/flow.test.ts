// Análises com IA de ponta a ponta, com o modelo de mentira (docs/12, seção 13).
import { describe, expect, test } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { aiHome, fake, runAi, writeAiSettings } from './helpers';
import { AI_MARKS, fakeSecret } from '../../scripts/gen-fixtures';
import { NOW } from '../unit/helpers';
import { LABELS_SYSTEM } from '../../../plugins/claudin/src/ai/prompts/labels';
import { WEEK_SYSTEM } from '../../../plugins/claudin/src/ai/prompts/week';
import { EXCERPT_LIMITS } from '../../../plugins/claudin/src/ai/excerpts';
import type { AiBundle } from '../../../plugins/claudin/src/ai/types';

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? filesUnder(p) : [p]; });
}
const ana = (ai: AiBundle | undefined, id: string, period?: string) => ai?.analyses.find((a) => a.id === id && (period === undefined || a.period === period));

describe('sem consentimento, nenhuma chamada em nenhum comando', () => {
  for (const consent of [null, 'declined'] as const) {
    test(`consentimento ${consent ?? 'vazio'}`, async () => {
      const home = aiHome(consent);
      const m = fake();
      for (const args of ['global', '', 'period 2026-12-08 2026-12-14', 'anon', 'done 1', 'hide H1', 'ai off I4', 'config', 'help']) await runAi(home, m, { args });
      expect(m.calls).toEqual([]);
      const last = JSON.parse(readFileSync(join(home, '.claudin', 'last.json'), 'utf8')) as { ai: AiBundle };
      expect(last.ai.state).toBe('off');
      expect(last.ai.analyses).toEqual([]);
    });
  }
  test('três perguntas sem resposta valem "agora não"', async () => {
    const home = aiHome(null, { askedTimes: 3 });
    const r = await runAi(home, fake());
    expect(r.bundle?.ai.consent).toBe('declined');
    expect(r.text).not.toContain('/claudin ai on');
  });
});

describe('com consentimento', async () => {
  const home = aiHome();
  const m = fake();
  const first = await runAi(home, m);
  const ai = first.bundle?.ai;
  const sent = m.calls.map((c) => c.prompt).join('\n');

  test('rótulos, leitura, regras e tradução; estado pronto; resumo só com texto do catálogo', () => {
    expect(m.calls.map((c) => c.system)).toEqual([LABELS_SYSTEM, LABELS_SYSTEM, WEEK_SYSTEM, expect.any(String), expect.any(String)]);
    expect(ai?.state).toBe('ready');
    expect(ai?.coverage).toEqual({ labeled: 5, pending: 0 });
    expect(first.text).toContain('Análises com IA: prontas.');
    expect(first.text).not.toContain('RESPOSTA-SEMANA-MENTIRA');
    expect(first.text).not.toMatch(/login|cobrança|relatórios/);
  });
  test('faixa rápida; nunca a mais forte', () => {
    expect(new Set(m.calls.map((c) => c.model))).toEqual(new Set(['haiku']));
  });
  test('o que é enviado: o que a pessoa digitou, limpo; nada de resposta, ferramenta, sugestão, sistema, auxiliar ou primeiro pedido', () => {
    expect(sent).toContain(AI_MARKS.user);
    for (const never of [AI_MARKS.answer, AI_MARKS.toolOutput, AI_MARKS.suggestion, AI_MARKS.meta, AI_MARKS.subagent, AI_MARKS.firstPrompt, fakeSecret('stripe'), fakeSecret('aws'), AI_MARKS.email, AI_MARKS.number, '123?token=abc']) {
      expect(sent.includes(never) ? never : null).toBeNull();
    }
    expect(sent).toContain('[senha removida]');
    expect(sent).toContain('[e-mail]');
    expect(sent).toContain('[número]');
    expect(sent).toContain('https://painel.exemplo.com');
    expect(sent).toContain('e depois rode os testes');
    expect(sent).toContain(AI_MARKS.insights);
  });
  test('tamanho: colagem de 50 mil caracteres cortada; até 12 pedidos e 5 mil caracteres por conversa', () => {
    const labels = m.calls.filter((c) => c.system === LABELS_SYSTEM).at(-1)?.dynamic ?? '';
    expect(labels).not.toContain('FIM-DA-COLAGEM'.repeat(2));
    const conv = labels.split(/\nCONVERSA \d+ /).find((b) => b.includes('importe a planilha')) ?? '';
    const items = conv.split('\n').filter((l) => /^\[\d+\] /.test(l));
    expect(items.length).toBe(12);
    expect(items.reduce((s, l) => s + l.replace(/^\[\d+\] /, '').length, 0)).toBeLessThanOrEqual(EXCERPT_LIMITS.conversationChars);
    expect(conv).toContain('(projeto A, 30 pedidos, 12 mostrados)');
    expect(conv).toContain('[…]');
  });
  test('exemplo: "como você pediu" é o trecho cortado pelo programa', () => {
    const i7 = ana(ai, 'i7', '7d');
    expect(i7?.items.map((i) => i.label)).toEqual(['VAGO melhora isso aí']);
    expect(i7?.values['vaguePct']).toBeGreaterThan(0);
  });
  test('assuntos: "Login" reaproveita "login"; I2 e I3 somam pelo programa', () => {
    const i2 = ana(ai, 'i2', '7d');
    expect(i2?.items.map((i) => i.label)).toEqual(['dados', 'login', 'tela de relatórios', 'cobrança']);
    expect(i2?.items.find((i) => i.label === 'login')?.values['sessions']).toBe(2);
    const total = i2?.items.reduce((s, i) => s + (i.values['pct'] as number), 0) ?? 0;
    expect(Math.round(total)).toBe(100);
  });
  test('regras repetidas em 2 conversas, com frase pronta; pedidos arriscados; pendências; tradução', () => {
    const i8 = ana(ai, 'i8');
    expect(i8?.items.map((i) => [i.label, i.values['sessions']])).toEqual([['responda em português', 3]]);
    expect(i8?.copyText).toMatch(/^Acrescente estas regras às instruções do projeto/);
    expect(ana(ai, 'i9', '7d')?.items.map((i) => [i.label, i.values['count']])).toEqual([['pedir para publicar sem conferir', 1]]);
    expect(ana(ai, 'i6')?.items.map((i) => i.label)).toEqual(['exportar para planilha']);
    expect(ana(ai, 'i10')?.items.length).toBe(4);
  });
  test('períodos: I2 a I5, I7 e I9 para 7 e 30 dias, sem chamada a mais; I1 só para 7', () => {
    for (const id of ['i2', 'i3', 'i4', 'i5', 'i7', 'i9']) for (const p of ['7d', '30d']) expect(ana(ai, id, p), `${id} ${p}`).toBeDefined();
    expect(ai?.analyses.filter((a) => a.id === 'i1').map((a) => a.period)).toEqual(['7d']);
  });
  test('códigos curtos para os achados que podem ser escondidos', () => {
    expect(Object.keys(ai?.codes ?? {})).toEqual(expect.arrayContaining(['H1']));
    for (const key of Object.values(ai?.codes ?? {})) expect(key).toMatch(/^i[46789]:/);
  });
  test('medidor: a soma de usage.json bate com as chamadas feitas', () => {
    const usage = JSON.parse(readFileSync(join(home, '.claudin', 'ai', 'usage.json'), 'utf8')) as { days: Record<string, { calls: number }> };
    expect(Object.values(usage.days).reduce((s, d) => s + d.calls, 0)).toBe(m.calls.length);
    expect(ai?.usage.thisRun.calls).toBe(m.calls.length);
    expect(ai?.usage.thisMonth.calls).toBe(m.calls.length);
    expect(ai?.usage.thisRun.costUsd).toBeGreaterThan(0);
  });
  test('o texto da IA fica em ai/, last.json e report.html; não em errors.log, registro diário, cache ou settings', () => {
    for (const f of filesUnder(join(home, '.claudin'))) {
      const rel = f.slice(home.length);
      const t = readFileSync(f, 'utf8');
      if (rel.startsWith('/.claudin/ai/') || rel.endsWith('/last.json') || rel.endsWith('/report.html')) continue;
      for (const m2 of ['RESPOSTA-SEMANA-MENTIRA', 'arrumar o botão de entrar', 'exportar para planilha', AI_MARKS.user]) expect(t.includes(m2) ? `${rel}: ${m2}` : null).toBeNull();
    }
    expect(readFileSync(join(home, '.claudin', 'report.html'), 'utf8')).toContain('escrito por IA');
  });
  test('reaproveitamento: segunda execução com o mesmo histórico, zero chamadas', async () => {
    const m2 = fake();
    const again = await runAi(home, m2);
    expect(m2.calls).toEqual([]);
    expect(again.bundle?.ai.state).toBe('ready');
    expect(ana(again.bundle?.ai, 'i1')?.body).toBe(ana(ai, 'i1')?.body);
  });
  test('esconder: o achado some; com /claudin hide de um código que não existe, nada muda', async () => {
    const code = Object.keys(ai?.codes ?? {})[0] as string;
    const r = await runAi(home, fake(), { args: `hide ${code}` });
    expect(r.text).toMatch(/^Pronto: esse achado não aparece mais/);
    expect((await runAi(home, fake(), { args: 'hide H99' })).text).toMatch(/^Não achei o achado H99/);
    const after = await runAi(home, fake());
    const key = ai?.codes[code];
    const keys = Object.values(after.bundle?.ai.codes ?? {});
    expect(keys).not.toContain(key);
  });
  test('anônimo: nenhum texto vindo da IA', async () => {
    await runAi(home, fake(), { args: 'anon' });
    const html = readFileSync(join(home, '.claudin', 'report-anonimo.html'), 'utf8');
    for (const t of ['RESPOSTA-SEMANA-MENTIRA', 'arrumar o botão de entrar', 'exportar para planilha', 'tela de relatórios', 'Em português:']) expect(html.includes(t) ? t : null).toBeNull();
  });
});

describe('orçamento, limite, bloqueio e falhas', () => {
  test('limite de 2 chamadas: para em 2, parcial, e continua na seguinte', async () => {
    const home = aiHome('granted', { maxCallsPerRun: 2 });
    const m = fake();
    const r = await runAi(home, m);
    expect(m.calls.length).toBe(2);
    expect(r.bundle?.ai.state).toBe('partial');
    const m2 = fake();
    const r2 = await runAi(home, m2);
    expect(m2.calls.length).toBeGreaterThan(0);
    expect(m2.calls.length).toBeLessThanOrEqual(2);
    expect(r2.bundle?.ai.coverage.labeled).toBe(5);
  });
  test('limite do plano a 90%: nenhuma chamada, estado limit', async () => {
    const home = aiHome();
    const m = fake();
    const r = await runAi(home, m, { rateLimits: [{ kind: 'five_hour', percentUsed: 90 }] });
    expect(m.calls).toEqual([]);
    expect(r.bundle?.ai.state).toBe('limit');
    expect(r.text).toContain('limite quase no fim');
  });
  test('modelo bloqueado: estado blocked, uma tentativa só, relatório íntegro', async () => {
    const home = aiHome();
    const m = fake({ fail: 'blocked' });
    const r = await runAi(home, m);
    const plain = await runAi(aiHome('declined'), fake());
    expect(m.calls.length).toBe(1);
    expect(r.bundle?.ai.state).toBe('blocked');
    expect(r.bundle?.periods.map((p) => [p.calls, p.ratings])).toEqual(plain.bundle?.periods.map((p) => [p.calls, p.ratings]));
  });
  test('chamada sem resposta: estado failed; as conversas ficam pendentes', async () => {
    const r = await runAi(aiHome(), fake({ fail: 'api-error' }));
    expect(r.bundle?.ai.state).toBe('failed');
    expect(r.bundle?.ai.coverage.pending).toBe(5);
  });
  test('número inventado na leitura da semana: nova tentativa; se repetir, a análise não aparece', async () => {
    const once = fake({ inventNumber: 'once' });
    const r1 = await runAi(aiHome(), once);
    expect(once.calls.filter((c) => c.system === WEEK_SYSTEM).length).toBe(2);
    expect(ana(r1.bundle?.ai, 'i1')?.state).toBe('ready');
    expect(ana(r1.bundle?.ai, 'i1')?.body).not.toContain('987');
    const always = fake({ inventNumber: 'always' });
    const r2 = await runAi(aiHome(), always);
    expect(always.calls.filter((c) => c.system === WEEK_SYSTEM).length).toBe(2);
    expect(ana(r2.bundle?.ai, 'i1')?.state).toBe('no-finding');
  });
});

describe('tamanho e última barreira', () => {
  test('leitura da semana entre 600 e 900 caracteres (como sai com muitos projetos): pronta, inteira e sem erro', async () => {
    const home = aiHome();
    const r = await runAi(home, fake({ longWeek: true }));
    const i1 = ana(r.bundle?.ai, 'i1');
    expect(r.bundle?.ai.state).toBe('ready');
    expect(i1?.state).toBe('ready');
    expect(i1?.body?.length ?? 0).toBeGreaterThan(600);
    expect(i1?.body?.length ?? 0).toBeLessThanOrEqual(900);
    expect(existsSync(join(home, '.claudin', 'errors.log'))).toBe(false);
  });

  test('peça que não passa na barreira sai sozinha; as outras ficam; o errors.log leva só o código', async () => {
    const { guardAiBundle } = await import('../../../plugins/claudin/src/privacy/output-guard');
    const r = await runAi(aiHome(), fake());
    const ai = r.bundle!.ai;
    const i1 = ana(ai, 'i1')!;
    const bad = { ...ai, analyses: ai.analyses.map((a) => (a === i1 ? { ...a, body: `${a.body} ${fakeSecret('stripe')}` } : a)) };
    const g = guardAiBundle(bad);
    expect(g.dropped).toEqual(['i1 secret']);
    expect(ana(g.ai, 'i1')).toMatchObject({ state: 'no-finding', body: null, headline: null, items: [] });
    expect(g.ai.analyses.filter((a) => a.id !== 'i1')).toEqual(ai.analyses.filter((a) => a.id !== 'i1'));
    const long = { ...ai, analyses: ai.analyses.map((a) => (a === i1 ? { ...a, body: 'a'.repeat(901) } : a)) };
    expect(guardAiBundle(long).dropped).toEqual(['i1 too-long']);
    const ok = { ...ai, analyses: ai.analyses.map((a) => (a === i1 ? { ...a, body: 'a'.repeat(900) } : a)) };
    expect(guardAiBundle(ok).dropped).toEqual([]);
  });
});

describe('quem tem plano (D34)', () => {
  const plan = [{ kind: 'five_hour', percentUsed: 20, resetsAt: '2026-12-14T18:00:00.000Z' }, { kind: 'seven_day', percentUsed: 40, resetsAt: '2026-12-18T17:00:00.000Z' }];
  test('a leitura da semana recebe limite e tokens, nenhum dólar', async () => {
    const m = fake();
    const r = await runAi(aiHome(), m, { rateLimits: plan });
    expect(r.bundle?.billing).toEqual({ kind: 'plan', source: 'now' });
    const sent = m.calls.find((c) => c.system === WEEK_SYSTEM);
    expect(sent).toBeDefined();
    const dyn = sent!.dynamic;
    expect(dyn).toContain('"forma_de_pagar": "plano"');
    expect(dyn).toContain('"usado_pct": 40');
    expect(dyn).toMatch(/"tokens": "[\d,]+ (mil|milhão|milhões) (de )?tokens"/);
    expect(dyn).not.toMatch(/custo_usd|US\$|dólar/);
    expect(ana(r.bundle?.ai, 'i1')?.state).toBe('ready');
    expect(ana(r.bundle?.ai, 'i1')?.body).not.toContain('US$');
    expect(r.bundle?.periods.find((p) => p.id === '7d')?.ratings.spend.headlines[0]?.id).toBe('spend.plan-week');
  });
  test('resposta que fala em dólar: nova tentativa; se repetir, a análise não aparece', async () => {
    const once = fake({ moneyOnPlan: 'once' });
    const r1 = await runAi(aiHome(), once, { rateLimits: plan });
    expect(once.calls.filter((c) => c.system === WEEK_SYSTEM).length).toBe(2);
    expect(ana(r1.bundle?.ai, 'i1')?.state).toBe('ready');
    const always = fake({ moneyOnPlan: 'always' });
    const r2 = await runAi(aiHome(), always, { rateLimits: plan });
    expect(always.calls.filter((c) => c.system === WEEK_SYSTEM).length).toBe(2);
    expect(ana(r2.bundle?.ai, 'i1')?.state).toBe('no-finding');
  });
  test('sem limite nesta execução (claude -p), o registro diário diz que tem plano', async () => {
    const home = aiHome('declined');
    await runAi(home, fake(), { rateLimits: plan });
    const r = await runAi(home, fake());
    expect(r.bundle?.billing).toEqual({ kind: 'plan', source: 'days' });
    expect(r.bundle?.periods.find((p) => p.id === '7d')?.ratings.spend.headlines[0]?.id).toBe('spend.period-tokens');
  });
});

describe('desligar e apagar', () => {
  test('tipo desligado não gera chamada própria nem aparece; I2 desligada deixa a Evolução por assunto vazia', async () => {
    const home = aiHome('granted', { disabled: ['i1', 'i2', 'i10'] });
    const m = fake();
    const r = await runAi(home, m);
    expect(m.calls.some((c) => c.system === WEEK_SYSTEM)).toBe(false);
    expect(m.calls.some((c) => c.prompt.includes(AI_MARKS.insights))).toBe(false);
    expect(ana(r.bundle?.ai, 'i1')?.state).toBe('off');
    expect(ana(r.bundle?.ai, 'i2', '7d')?.state).toBe('off');
    expect(r.bundle?.ai.topicTrend).toEqual([]);
    const on = await runAi(aiHome(), fake());
    expect(on.bundle?.ai.topicTrend.length).toBeGreaterThan(0);
  });
  test('/claudin ai off I4 e ai on I4 mudam só o tipo', async () => {
    const home = aiHome();
    expect((await runAi(home, fake(), { args: 'ai off I4' })).text).toBe('Análise desligada: Pedidos repetidos. Para ligar de novo: /claudin ai on I4');
    const s = JSON.parse(readFileSync(join(home, '.claudin', 'settings.json'), 'utf8')) as { ai: { disabled: string[]; consent: string } };
    expect(s.ai).toMatchObject({ disabled: ['i4'], consent: 'granted' });
    await runAi(home, fake(), { args: 'ai on I4' });
    expect((JSON.parse(readFileSync(join(home, '.claudin', 'settings.json'), 'utf8')) as { ai: { disabled: string[] } }).ai.disabled).toEqual([]);
  });
  test('/claudin ai on vale como consentimento; ai off desliga e mantém o escrito', async () => {
    const home = aiHome(null);
    expect((await runAi(home, fake(), { args: 'ai on' })).text).toMatch(/^Análises com IA ligadas/);
    const m = fake();
    await runAi(home, m);
    expect(m.calls.length).toBeGreaterThan(0);
    await runAi(home, fake(), { args: 'ai off' });
    const m2 = fake();
    const r = await runAi(home, m2);
    expect(m2.calls).toEqual([]);
    expect(r.bundle?.ai.state).toBe('off');
    expect(existsSync(join(home, '.claudin', 'ai', 'topics.json'))).toBe(true);
  });
  test('/claudin ai delete: esvazia ai/ (menos usage.json), regrava sem texto de IA, desliga e não toca no resto', async () => {
    const home = aiHome();
    await runAi(home, fake());
    const before = filesUnder(join(home, '.claudin')).filter((f) => !f.includes('/ai/') && !/last\.json|report\.html|settings\.json/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
    const r = await runAi(home, fake(), { args: 'ai delete' });
    expect(r.text).toMatch(/^Apaguei \d+ arquivos/);
    expect(filesUnder(join(home, '.claudin', 'ai')).map((f) => f.slice(home.length))).toEqual(['/.claudin/ai/usage.json']);
    for (const f of ['last.json', 'report.html']) {
      const t = readFileSync(join(home, '.claudin', f), 'utf8');
      for (const x of ['RESPOSTA-SEMANA-MENTIRA', 'arrumar o botão de entrar', 'tela de relatórios', 'Em português:']) expect(t.includes(x) ? `${f}: ${x}` : null).toBeNull();
    }
    expect((JSON.parse(readFileSync(join(home, '.claudin', 'settings.json'), 'utf8')) as { ai: { consent: string } }).ai.consent).toBe('declined');
    for (const [f, t] of before) expect(readFileSync(f as string, 'utf8')).toBe(t);
    const m = fake();
    await runAi(home, m);
    expect(m.calls).toEqual([]);
  });
});

describe('inglês', () => {
  test('em inglês as instruções pedem inglês e a I10 não roda', async () => {
    const home = aiHome();
    writeAiSettings(home, {}, { language: 'en' });
    const m = fake();
    const r = await runAi(home, m, { locale: 'en' });
    expect(m.calls.every((c) => !c.prompt.includes(AI_MARKS.insights))).toBe(true);
    expect(m.calls.find((c) => c.system === LABELS_SYSTEM)?.prompt).toContain('em inglês');
    expect(ana(r.bundle?.ai, 'i10')?.state).toBe('off');
    expect(r.text).toContain('AI analyses: ready.');
    void NOW;
  });
});
