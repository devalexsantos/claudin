import { expect, mock, test } from 'claude-code/testing';
import { AI_SMALL, FIXTURE_NOW, SINGLE } from './fixtures/single';
import { SINGLE_PARITY } from './fixtures/single-parity';
import { HOME, STUB_LICENSE, fakeDisk } from './helpers';

// Os testes do M1 ao M3 conferem a visão de tudo; os do escopo por projeto passam args ''.
const run = (args = 'global') => ({ command: 'claudin', args }) as never;
const start = (isInteractive: boolean) => ({ surface: 'terminal', isInteractive, cwd: '/work' }) as never;

test('session.start registra /claudin e passa o evento adiante', async ($, on) => {
  const registered: string[] = [];
  let passed = 0;
  on('command.register', ($2, e) => { registered.push(e.name); return { value: undefined } as never; });
  on('session.start', ($2, e) => { passed += 1; return ({ cwd: e.cwd }) as never; });
  await $.session.start(start(true));
  expect(registered).toEqual(['claudin']);
  expect(passed).toBe(1);
});

test('registro recusado: session.start ainda passa o evento adiante', async ($, on) => {
  let passed = 0;
  on('command.register', () => ({ deny: 'nome ocupado' }) as never);
  on('session.start', ($2, e) => { passed += 1; return ({ cwd: e.cwd }) as never; });
  await $.session.start(start(true));
  expect(passed).toBe(1);
});

test('/claudin com o histórico single: resumo com os números, relatório e pacote gravados em ~/.claudin', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  const r = await $.command.run(run());
  expect(r.isTextDisplayOnly).toBe(true);
  expect(r.text).toContain('Últimos 7 dias: 5 pedidos à IA · 191 mil tokens');
  expect(r.text).toContain('O relatório abriu no seu navegador.');
  expect([...disk.writes.keys()].every((p) => p.startsWith(`${HOME}/.claudin/`))).toBe(true);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { periods: { id: string; calls: number; spend: { tokens: { total: number } } }[] };
  expect(last.periods.find((p) => p.id === '7d')?.spend.tokens.total).toBe(190700);
  expect(disk.calls).toContain(`xdg-open ${HOME}/.claudin/report.html`);
  expect(disk.reads.some((p) => p.includes('tool-results') || p.endsWith('history.jsonl'))).toBe(false);
  // Marco 7: as três notas no resumo, os registros diários gravados e o mesmo resultado do substituto em Node (paridade).
  expect(r.text).toMatch(/Uso de tokens (VERDE|AMARELO|VERMELHO|SEM NOTA) · Ritmo (VERDE|AMARELO|VERMELHO|SEM NOTA) · Segurança (VERDE|AMARELO|VERMELHO|SEM NOTA)/);
  expect([...disk.writes.keys()].some((p) => /\/\.claudin\/days\/\d{4}-\d{2}-\d{2}\.json/.test(p))).toBe(true);
  const full = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { periods: { id: string; calls: number; sessions: number; spend: { costUsd: { total: number | null } }; ratings: unknown; actions: unknown }[] };
  expect(full.periods.map((p) => ({ id: p.id, calls: p.calls, sessions: p.sessions, costUsd: p.spend.costUsd.total, ratings: p.ratings, actions: p.actions }))).toEqual(SINGLE_PARITY);
});

test('sem conversas: frase amigável e nada gravado', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { '.claude/projects/.keep': '' });
  const r = await $.command.run(run());
  expect(r.text).toMatch(/^Não encontrei conversas do Claude Code/);
  expect(disk.writes.size).toBe(0);
});

test('leitura longa: responde na hora, lê em passos agendados e avisa no fim; o segundo comando só informa o andamento', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const big = `${HOME}/.claude/projects/-work-beta/sess-b.jsonl`;
  const disk = fakeDisk(on, SINGLE, { sizeOverride: { [big]: 30 * 1024 * 1024 } });
  const status: string[] = [];
  const toasts: string[] = [];
  on('ui.status', ($2, e) => { status.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(r.text).toMatch(/^Lendo seu histórico pela primeira vez/);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(false);
  const second = await $.command.run(run());
  expect(second.text).toMatch(/^Ainda lendo: \d+%/);
  await clock.advance(1000);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  expect(toasts).toEqual(['ClaudIn: o relatório está pronto.']);
  expect(status.length).toBeGreaterThan(0);
  const after = await $.command.run(run());
  expect(after.text).toContain('pedidos à IA');
});

test('modo não interativo: lê no próprio comando, sem temporizador nem aviso', async ($, on) => {
  on('clock.now', () => ({ value: FIXTURE_NOW }) as never);
  mock.env(on, { HOME });
  const big = `${HOME}/.claude/projects/-work-beta/sess-b.jsonl`;
  const disk = fakeDisk(on, SINGLE, { sizeOverride: { [big]: 30 * 1024 * 1024 } });
  let afters = 0;
  let toasts = 0;
  on('clock.after', () => { afters += 1; return { value: undefined } as never; });
  on('ui.toast', () => { toasts += 1; return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  expect(r.text).toContain('pedidos à IA');
  expect(afters).toBe(0);
  expect(toasts).toBe(0);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
});

test('leitura recusada vira a frase de erro, sem exceção solta e sem conteúdo no registro de erros', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { denyRead: true });
  const r = await $.command.run(run());
  expect(r.text).toMatch(/^O ClaudIn encontrou um erro e parou\. Nada foi alterado na sua máquina\. Código: CL-1\d\d\.$/);
  const log = disk.writes.get(`${HOME}/.claudin/errors.log`) ?? '';
  expect(log).toMatch(/CL-1\d\d/);
  expect(log).not.toContain('/casa');
});

test('ajuda e argumento desconhecido mostram os comandos', async ($, on) => {
  mock.env(on, { HOME });
  fakeDisk(on, SINGLE);
  const r = await $.command.run(run('help'));
  expect(r.text).toContain('/claudin period AAAA-MM-DD AAAA-MM-DD');
  expect(r.text).toContain('/claudin config');
  const u = await $.command.run(run('xyz'));
  expect(u.text).toContain('Comandos do ClaudIn');
  const old = await $.command.run(run('ajuda'));
  expect(old.text).toContain('Comandos do ClaudIn');
});

test('/claudin no projeto: só as conversas da pasta da sessão, gravado em projects/<id>/', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('session.cwd', () => ({ value: '/work/alpha' }) as never);
  const r = await $.command.run(run(''));
  expect((r.text ?? '').split('\n')[0]).toMatch(/^Projeto alpha · /);
  expect(r.text).toContain('Últimos 7 dias: 3 pedidos à IA');
  expect(disk.calls.some((c) => c.startsWith('git --no-pager --no-optional-locks ') && c.endsWith(' rev-parse --show-toplevel'))).toBe(true);
  const written = [...disk.writes.keys()].filter((p) => p.endsWith('report.html'));
  expect(written).toHaveLength(1);
  expect(written[0]).toMatch(new RegExp(`^${HOME}/\\.claudin/projects/[0-9a-f]{8}/report\\.html$`));
  expect(disk.writes.get((written[0] ?? '').replace('report.html', 'last.json')) ?? '').not.toContain('/work/');
});

test('/claudin na pasta pessoal: só o aviso, nada lido nem gravado', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('session.cwd', () => ({ value: HOME }) as never);
  const r = await $.command.run(run(''));
  expect(r.text).toMatch(/^Esta pasta não é de um projeto/);
  expect(disk.writes.size).toBe(0);
  // Só os ajustes do próprio ClaudIn são lidos; nada do histórico do Claude.
  expect(disk.reads.filter((p) => !p.startsWith(`${HOME}/.claudin/`))).toHaveLength(0);
});

test('primeira vez, interativa: pergunta o idioma com o do Claude sugerido, antes de ler o histórico', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { settings: null });
  const opened: string[] = [];
  const toasts: string[] = [];
  on('settings.read', () => ({ value: { language: 'portuguese' } }) as never);
  on('ui.open', ($2, e) => { opened.push((e as { id: string }).id); return { value: { isPlaced: true } } as never; });
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.status', () => ({ value: undefined }) as never);
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(r.text).toBe('Escolha o idioma do ClaudIn no painel. O relatório sai logo depois.');
  expect(opened).toEqual(['claudin-panel']);
  expect(disk.reads.some((p) => p.includes('/.claude/projects/'))).toBe(false);
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  expect(ui).toBeDefined();
  await $.ui.select({ plugin: 'claudin', key: 'language', value: 'en' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ language: 'en' });
  await clock.advance(10);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  expect(toasts).toContain('ClaudIn: the report is ready.');
  const next = await $.command.run(run());
  expect(next.text).toContain('Last 7 days: 5 requests to the AI');
});

test('primeira vez em claude -p: não pergunta, usa a sugestão e não grava ajuste', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { settings: null });
  on('settings.read', () => ({ value: {} }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  expect(r.text).toContain('Last 7 days: 5 requests to the AI · 191K tokens');
  expect(disk.writes.has(`${HOME}/.claudin/settings.json`)).toBe(false);
});

test('/claudin config em claude -p: mostra os ajustes e explica onde mudar', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  fakeDisk(on, SINGLE);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run('config'));
  expect(r.text).toContain('Ajustes do ClaudIn: idioma Português (Brasil) · abrir a página sozinho: sim · o /claudin mostra: este projeto · a página abre em: últimos 7 dias.');
  expect(r.text).toContain('Para mudar, rode /claudin config numa conversa normal do Claude.');
});

test('/claudin config interativo: troca o idioma pelo painel e o próximo resumo sai no idioma novo', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  const toasts: string[] = [];
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run('config'));
  expect(r.text).toBe('Os ajustes do ClaudIn abriram no painel.');
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'setting', value: 'language' });
  await $.ui.select({ plugin: 'claudin', key: 'language', value: 'en' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ language: 'en', defaultScope: 'project' });
  expect(toasts).toContain('ClaudIn: setting saved.');
  await $.ui.select({ plugin: 'claudin', key: 'setting', value: 'openReport' });
  await $.ui.select({ plugin: 'claudin', key: 'openReport', value: 'no' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ language: 'en', openReport: false });
  const next = await $.command.run(run());
  expect(next.text).toContain('Last 7 days: 5 requests to the AI');
  expect(next.text).toContain('Report: ~/.claudin/report.html');
  expect(disk.calls.some((c) => c.startsWith('xdg-open'))).toBe(false);
});

// Visto no app em 15/12/2026: `Select` vira um menu fechado que esconde os ajustes. No app, cada opção é um botão.
test('/claudin config no app: cada ajuste é um botão, a dica fala de clique e o ajuste fica gravado', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  expect((await $.command.run(run('config'))).text).toBe('Os ajustes do ClaudIn abriram no painel.');
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'desktop', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  const drawn = JSON.stringify(await ui.drawn());
  expect(drawn).toContain('Clique no ajuste que quer mudar.');
  expect(drawn).not.toContain('setas');
  await $.ui.press({ plugin: 'claudin', key: 'setting-openReport' });
  await $.ui.press({ plugin: 'claudin', key: 'openReport-no' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ openReport: false });
});

// Marco 8: análises com IA. O modelo é o de mentira do próprio teste (on('model.complete')).
const aiSettings = (consent: string | null, askedTimes = 0) => JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'project', defaultPeriod: '7d', ai: { consent, askedTimes } });
const LABEL_ANSWER = JSON.stringify([{ n: 1, assunto: 'tela inicial', tipo: 'novo', repetidos: [], correcoes: 0, vagos: 0, regras: [], pendente: null, arriscados: [], exemplo: null }]);

test('sem consentimento, em claude -p: nenhuma chamada ao modelo e o resumo diz como ligar', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings(null) });
  let calls = 0;
  on('model.complete', () => { calls += 1; return { value: { isAnswered: false, reason: 'api-error', usage: {} } } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  for (const args of ['', 'config', 'help', 'anon', 'hide H1', 'ai off I4']) await $.command.run(run(args));
  expect(calls).toBe(0);
  expect(r.text).toContain('Para ligar as análises com IA: /claudin ai on');
});

test('interativo, sem consentimento: o relatório sai e o painel pergunta; "sim" grava e roda as análises em passos', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings(null) });
  const opened: string[] = [];
  const toasts: string[] = [];
  const requests: { model: string; system: string }[] = [];
  on('model.complete', ($2, e) => {
    const req = e as { model: string; system?: string };
    requests.push({ model: req.model, system: req.system ?? '' });
    const text = (req.system ?? '').startsWith('Você classifica') ? LABEL_ANSWER : '{"grupos":[]}';
    return { value: { isAnswered: true, text, usage: { input_tokens: 1000, output_tokens: 100 }, model: 'claude-haiku-5-5' } } as never;
  });
  on('ui.open', ($2, e) => { opened.push((e as { id: string }).id); return { value: { isPlaced: true } } as never; });
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.status', () => ({ value: undefined }) as never);
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(r.text).toContain('Últimos 7 dias: 8 pedidos à IA');
  expect(r.text).toContain('Tenho uma pergunta para você no painel que abriu.');
  expect(opened).toEqual(['claudin-panel']);
  expect(requests).toEqual([]);
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ ai: { consent: null, askedTimes: 1 } });
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'consent', value: 'yes' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ ai: { consent: 'granted' } });
  expect(toasts).toContain('ClaudIn: análises com IA ligadas. Começando agora.');
  await clock.advance(10);
  await clock.advance(10);
  await clock.advance(10);
  await clock.advance(10);
  expect(requests.length).toBeGreaterThan(0);
  expect(new Set(requests.map((q) => q.model))).toEqual(new Set(['haiku']));
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { consent: string; state: string } };
  expect(last.ai).toMatchObject({ consent: 'granted', state: 'ready' });
  expect(toasts).toContain('ClaudIn: as análises com IA terminaram. A página já mostra.');
});

test('falha no fim das análises: o relatório sai do "analisando" para "não deu", com o motivo no errors.log', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings('granted'), denyWrite: /\/ai\/topic-days\// });
  const toasts: string[] = [];
  on('model.complete', ($2, e) => {
    const req = e as { system?: string };
    const text = (req.system ?? '').startsWith('Você classifica') ? LABEL_ANSWER : '{"grupos":[]}';
    return { value: { isAnswered: true, text, usage: { input_tokens: 1000, output_tokens: 100 }, model: 'claude-haiku-5-5' } } as never;
  });
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.status', () => ({ value: undefined }) as never);
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  await $.command.run(run());
  const running = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { state: string } };
  expect(running.ai?.state).toBe('running');
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { state: string; analyses: unknown[] } };
  expect(last.ai?.state).toBe('failed');
  expect(last.ai?.analyses).toEqual([]);
  expect(toasts).toContain('ClaudIn: não deu para analisar com a IA desta vez.');
  const errors = disk.writes.get(`${HOME}/.claudin/errors.log`) ?? '';
  expect(errors).toMatch(/CL-AI step \w+/);
  expect(errors).not.toContain('tela inicial');
});

test('com consentimento, em claude -p: as análises rodam no próprio comando, na faixa rápida', async ($, on) => {
  on('clock.now', () => ({ value: FIXTURE_NOW }) as never);
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings('granted') });
  let afters = 0;
  const models: string[] = [];
  on('model.complete', ($2, e) => {
    const req = e as { model: string; system?: string };
    models.push(req.model);
    const text = (req.system ?? '').startsWith('Você classifica') ? LABEL_ANSWER : '{"grupos":[]}';
    return { value: { isAnswered: true, text, usage: { input_tokens: 1000, output_tokens: 100 }, model: 'claude-haiku-5-5' } } as never;
  });
  on('clock.after', () => { afters += 1; return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  expect(afters).toBe(0);
  expect(models.length).toBeGreaterThan(0);
  expect(new Set(models)).toEqual(new Set(['haiku']));
  expect(r.text).toContain('Análises com IA: prontas.');
  expect(r.text).not.toContain('tela inicial');
  expect(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '').toContain('tela inicial');
});

test('modelo bloqueado pela organização: uma tentativa, relatório normal e o resumo avisa', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings('granted') });
  let calls = 0;
  on('model.complete', () => { calls += 1; return { deny: 'modelo bloqueado' } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  expect(calls).toBe(1);
  expect(r.text).toContain('Últimos 7 dias: 8 pedidos à IA');
});

// Marco 11: licença. Não há versão gratuita: sem licença, nada do histórico é lido, nada é gravado, nada vai ao modelo.
test('sem licença: em claude -p só a mensagem; na conversa, o painel da chave; nenhuma leitura do histórico, gravação ou chamada ao modelo', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { license: null, settings: aiSettings('granted') });
  let model = 0;
  let opened = 0;
  let closed = 0;
  // Em claude -p nenhuma tela desenha o painel: o ClaudIn tenta, fecha o que não foi desenhado e responde em texto.
  let placed = false;
  on('model.complete', () => { model += 1; return { value: { isAnswered: false, reason: 'api-error', usage: {} } } as never; });
  on('ui.open', () => { if (placed) opened += 1; return { value: placed ? { isPlaced: true } : { isPlaced: false, reason: 'no-surface' } } as never; });
  on('ui.close', () => { closed += 1; return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  const ARGS = ['', 'global', 'anon', 'done 1', 'ai on', 'config', 'hide H1', 'period 2026-12-01 2026-12-10'];
  await $.session.start(start(false));
  for (const args of ARGS) expect((await $.command.run(run(args))).text).toMatch(/^O ClaudIn precisa de uma licença para gerar o seu relatório\./);
  expect(opened).toBe(0);
  expect(closed).toBeGreaterThan(0);
  placed = true;
  await $.session.start(start(true));
  // O idioma já foi escolhido: o painel abre direto no campo da chave (D37).
  for (const args of ARGS) expect((await $.command.run(run(args))).text).toBe('Cole a chave da licença no painel e aperte Enter.');
  expect(opened).toBe(ARGS.length);
  expect(disk.reads.filter((p) => p.includes('/.claude/'))).toEqual([]);
  expect([...disk.writes.keys()]).toEqual([]);
  expect(model).toBe(0);
});

// Achado no M13: o app de computador e a extensão rodam pelo SDK e chegam ao session.start como um `-p`
// (sem tela, isInteractive falso). O que vale é a lista de telas na hora do comando.
// Medido no app em 15/12/2026 com um mod de teste: início sem tela (isInteractive falso, surface nula), comando com
// origem `composer`, `ui.open` responde "no-surface" e, em menos de 0,3 s, o app se liga e desenha o painel aberto.
test('app de computador: comando digitado, nenhuma tela ainda; o painel fica aberto para o app desenhar', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  fakeDisk(on, SINGLE, { license: null });
  let opened = 0;
  let closed = 0;
  on('session.surfaces', () => ({ value: [] }) as never);
  on('ui.open', () => { opened += 1; return { value: { isPlaced: false, reason: 'no-surface: no surface is attached' } } as never; });
  on('ui.close', () => { closed += 1; return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start({ surface: null, isInteractive: false, cwd: '/work' } as never);
  const typed = (args: string) => ({ command: 'claudin', args, origin: { kind: 'composer' } }) as never;
  const sdk = (args: string) => ({ command: 'claudin', args, origin: { kind: 'sdk' } }) as never;
  expect((await $.command.run(typed(''))).text).toBe('Cole a chave da licença no painel e aperte Enter.');
  expect((await $.command.run(typed('activate'))).text).toBe('Cole a chave da licença no painel e aperte Enter.');
  expect(closed).toBe(0);
  // O mesmo pedido vindo de um claude -p (origem sdk): tenta, fecha e responde em texto.
  expect((await $.command.run(sdk(''))).text).toMatch(/^O ClaudIn precisa de uma licença/);
  expect((await $.command.run(sdk('activate'))).text).toMatch(/^Para ativar aqui, digite/);
  expect(closed).toBe(2);
  expect(opened).toBe(4);
});

test('primeiro uso na conversa (D37): o painel pede o idioma e a chave; chave errada pede de novo; ativou, o relatório sai em seguida', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { license: null, settings: null });
  const toasts: string[] = [];
  on('settings.read', () => ({ value: { language: 'english' } }) as never);
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.status', () => ({ value: undefined }) as never);
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(r.text).toBe('Choose the language and paste the license key in the panel that opened. The report comes right after.');
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  expect(JSON.stringify(await ui.find({ key: 'language' }))).toContain('English');
  await ui.select({ key: 'language', value: 'pt-BR' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ language: 'pt-BR' });
  await ui.input({ key: 'license-key', text: 'CLAUDIN-TESTE-OUTRO' });
  expect(disk.writes.has(`${HOME}/.claudin/license.json`)).toBe(false);
  expect(JSON.stringify(await ui.drawn())).toContain('Essa chave é de outro produto.');
  await ui.input({ key: 'license-key', text: 'CLAUDIN-TESTE-0000' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/license.json`) ?? '{}')).toMatchObject({ key: 'CLAUDIN-TESTE-0000', lastAnswer: 'valid' });
  expect(toasts).toContain('Licença ativa nesta máquina. Rode /claudin para ver o relatório completo.');
  await clock.advance(10);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  expect(toasts).toContain('ClaudIn: o relatório está pronto.');
  expect([r.text, ...toasts].some((t) => (t ?? '').includes('CLAUDIN-TESTE'))).toBe(false);
});

test('com licença cancelada: só a mensagem; nenhuma leitura do histórico, gravação, painel ou chamada ao modelo', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const license: string | null = JSON.stringify({ ...JSON.parse(STUB_LICENSE) as object, lastAnswer: 'revoked' });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { license, settings: aiSettings('granted') });
  let model = 0;
  let opened = 0;
  on('model.complete', () => { model += 1; return { value: { isAnswered: false, reason: 'api-error', usage: {} } } as never; });
  on('ui.open', () => { opened += 1; return { value: { isPlaced: true } } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  for (const interactive of [false, true]) {
    await $.session.start(start(interactive));
    for (const args of ['', 'global', 'anon', 'done 1', 'ai on', 'config', 'hide H1', 'period 2026-12-01 2026-12-10']) {
      const r = await $.command.run(run(args));
      expect(r.text).toMatch(license === null ? /^O ClaudIn precisa de uma licença para gerar o seu relatório\./ : /^Essa licença foi cancelada\./);
    }
  }
  expect(disk.reads.filter((p) => p.includes('/.claude/'))).toEqual([]);
  expect([...disk.writes.keys()]).toEqual([]);
  expect(model).toBe(0);
  expect(opened).toBe(0);
});

test('activate com a chave no comando (claude -p): grava license.json e o /claudin seguinte gera o relatório', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { license: null });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  expect((await $.command.run(run('license'))).text).toMatch(/^O ClaudIn precisa de uma licença/);
  const r = await $.command.run(run('activate CLAUDIN-TESTE-0000'));
  expect(r.text).toBe('Licença ativa nesta máquina. Rode /claudin para ver o relatório completo.');
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/license.json`) ?? '{}')).toMatchObject({ provider: 'stub', key: 'CLAUDIN-TESTE-0000', lastAnswer: 'valid' });
  const report = await $.command.run(run());
  expect(report.text).toContain('Últimos 7 dias: 5 pedidos à IA');
  const st = await $.command.run(run('license'));
  expect(st.text).toMatch(/^Licença ativa nesta máquina · chave XXXX…0000/);
});

test('activate no painel: a chave colada no campo ativa, aparece só como * e não volta em texto nenhum', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { license: null });
  const toasts: string[] = [];
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  const r = await $.command.run(run('activate'));
  expect(r.text).toBe('Cole a chave da licença no painel e aperte Enter.');
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await ui.input({ key: 'license-key', text: 'CLAUDIN-TESTE-0000', kind: 'change' });
  const drawn = JSON.stringify(await ui.find({ key: 'license-key' }));
  expect(drawn).not.toContain('CLAUDIN-TESTE-0000');
  expect(drawn).toContain('*'.repeat(18));
  await ui.input({ key: 'license-key', text: '*'.repeat(18) });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/license.json`) ?? '{}')).toMatchObject({ key: 'CLAUDIN-TESTE-0000', lastAnswer: 'valid' });
  expect(toasts).toEqual(['Licença ativa nesta máquina. Rode /claudin para ver o relatório completo.']);
  expect([r.text, ...toasts].some((t) => (t ?? '').includes('CLAUDIN-TESTE-0000'))).toBe(false);
});
