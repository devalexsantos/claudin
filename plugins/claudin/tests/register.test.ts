import { expect, mock, test } from 'claude-code/testing';
import { AI_SMALL, FIXTURE_NOW, SINGLE } from './fixtures/single';
import { SINGLE_PARITY } from './fixtures/single-parity';
import { HOME, fakeDisk } from './helpers';

// The M1 to M3 tests check the all-projects view; the per-project scope tests pass args ''.
const run = (args = 'global') => ({ command: 'claudin', args }) as never;
const start = (isInteractive: boolean) => ({ surface: 'terminal', isInteractive, cwd: '/work' }) as never;

test('session.start registers /claudin and passes the event on', async ($, on) => {
  const registered: string[] = [];
  let passed = 0;
  on('command.register', ($2, e) => { registered.push(e.name); return { value: undefined } as never; });
  on('session.start', ($2, e) => { passed += 1; return ({ cwd: e.cwd }) as never; });
  await $.session.start(start(true));
  expect(registered).toEqual(['claudin']);
  expect(passed).toBe(1);
});

test('registration refused: session.start still passes the event on', async ($, on) => {
  let passed = 0;
  on('command.register', () => ({ deny: 'nome ocupado' }) as never);
  on('session.start', ($2, e) => { passed += 1; return ({ cwd: e.cwd }) as never; });
  await $.session.start(start(true));
  expect(passed).toBe(1);
});

test('/claudin with the single history: summary with the numbers, report and bundle written to ~/.claudin', async ($, on) => {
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
  // M7: the three ratings in the summary, the daily records written and the same result as the Node substitute (parity).
  expect(r.text).toMatch(/Uso de tokens (VERDE|AMARELO|VERMELHO|SEM NOTA) · Ritmo (VERDE|AMARELO|VERMELHO|SEM NOTA) · Segurança (VERDE|AMARELO|VERMELHO|SEM NOTA)/);
  expect([...disk.writes.keys()].some((p) => /\/\.claudin\/days\/\d{4}-\d{2}-\d{2}\.json/.test(p))).toBe(true);
  const full = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { periods: { id: string; calls: number; sessions: number; spend: { costUsd: { total: number | null } }; ratings: unknown; actions: unknown }[] };
  expect(full.periods.map((p) => ({ id: p.id, calls: p.calls, sessions: p.sessions, costUsd: p.spend.costUsd.total, ratings: p.ratings, actions: p.actions }))).toEqual(SINGLE_PARITY);
});

test('no conversations: friendly sentence and nothing written', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { '.claude/projects/.keep': '' });
  const r = await $.command.run(run());
  expect(r.text).toMatch(/^Não encontrei conversas do Claude Code/);
  expect(disk.writes.size).toBe(0);
});

test('long read: answers right away, reads in scheduled steps and notifies at the end; the second command only reports progress', async ($, on) => {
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

test('non-interactive mode: reads within the command itself, with no timer and no notification', async ($, on) => {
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

test('refused read becomes the error sentence, with no stray exception and no content in the error log', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { denyRead: true });
  const r = await $.command.run(run());
  expect(r.text).toMatch(/^O ClaudIn encontrou um erro e parou\. Nada foi alterado na sua máquina\. Código: CL-1\d\d\.$/);
  const log = disk.writes.get(`${HOME}/.claudin/errors.log`) ?? '';
  expect(log).toMatch(/CL-1\d\d/);
  expect(log).not.toContain('/casa');
});

test('help and unknown argument show the commands', async ($, on) => {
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

test('/claudin in a project: only the conversations of the session folder, written to projects/<id>/', async ($, on) => {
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

test('/claudin in the home folder: only the notice, nothing read or written', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('session.cwd', () => ({ value: HOME }) as never);
  const r = await $.command.run(run(''));
  expect(r.text).toMatch(/^Esta pasta não é de um projeto/);
  expect(disk.writes.size).toBe(0);
  // Only ClaudIn's own settings are read; nothing from Claude's history.
  expect(disk.reads.filter((p) => !p.startsWith(`${HOME}/.claudin/`))).toHaveLength(0);
});

test('first time, interactive: asks for the language with Claude\'s suggested, before reading the history', async ($, on) => {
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

test('first time in claude -p: does not ask, uses the suggestion and does not write settings', async ($, on) => {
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

test('/claudin config in claude -p: shows the settings and explains where to change them', async ($, on) => {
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

test('/claudin config interactive: changes the language through the panel and the next summary comes out in the new language', async ($, on) => {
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

// Seen in the app on 15/12/2026: `Select` becomes a closed menu that hides the settings. In the app, each option is a button.
test('/claudin config in the app: each setting is a button, the hint talks about clicking and the setting is saved', async ($, on) => {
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

// M8: AI analyses. The model is the test's own fake (on('model.complete')).
const aiSettings = (consent: string | null, askedTimes = 0) => JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'project', defaultPeriod: '7d', ai: { consent, askedTimes } });
const LABEL_ANSWER = JSON.stringify([{ n: 1, assunto: 'tela inicial', tipo: 'novo', repetidos: [], correcoes: 0, vagos: 0, regras: [], pendente: null, arriscados: [], exemplo: null }]);

test('no consent, in claude -p: no model call and the summary says how to turn it on', async ($, on) => {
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

test('interactive, no consent: the report comes out and the panel asks; "yes" saves and runs the analyses in steps', async ($, on) => {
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
  expect(toasts).toContain('ClaudIn: as análises com IA terminaram. Atualize a página do relatório para ver.');
});

test('failure at the end of the analyses: the report goes from "analyzing" to "did not work", with the reason in errors.log', async ($, on) => {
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

test('with consent, in claude -p: the analyses run within the command itself, in the fast tier', async ($, on) => {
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

test('model blocked by the organization: one attempt, normal report and the summary warns', async ($, on) => {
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

// Open version (docs/15): no license and no network. The old license commands now show the help.
test('no license: the report comes out directly, and activate, deactivate and license show the help', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  expect((await $.command.run(run())).text).toContain('Últimos 7 dias: 5 pedidos à IA');
  for (const args of ['activate', 'activate CLAUDIN-TESTE-0000', 'deactivate', 'license']) expect((await $.command.run(run(args))).text).toMatch(/^Comandos do ClaudIn:/);
  expect([...disk.writes.keys()].some((k) => k.endsWith('license.json'))).toBe(false);
});

// Found in M13: the desktop app and the extension run through the SDK and reach session.start as a `-p`
// (no surface, isInteractive false). What matters is the list of surfaces at the time of the command.
// Measured in the app on 15/12/2026 with a test mod: start with no surface (isInteractive false, surface null), command with
// origin `composer`, `ui.open` answers "no-surface" and, in under 0.3 s, the app connects and draws the open panel.
test('desktop app, first use: command typed, no surface yet; the language panel stays open for the app to draw', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE, { settings: null });
  let opened = 0;
  let closed = 0;
  on('settings.read', () => ({ value: { language: 'portuguese' } }) as never);
  on('session.surfaces', () => ({ value: [] }) as never);
  on('ui.open', () => { opened += 1; return { value: { isPlaced: false, reason: 'no-surface: no surface is attached' } } as never; });
  on('ui.close', () => { closed += 1; return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start({ surface: null, isInteractive: false, cwd: '/work' } as never);
  const typed = (args: string) => ({ command: 'claudin', args, origin: { kind: 'composer' } }) as never;
  const sdk = (args: string) => ({ command: 'claudin', args, origin: { kind: 'sdk' } }) as never;
  expect((await $.command.run(typed(''))).text).toBe('Escolha o idioma do ClaudIn no painel. O relatório sai logo depois.');
  expect(closed).toBe(0);
  expect(disk.reads.some((p) => p.includes('/.claude/projects/'))).toBe(false);
  // The same request coming from a claude -p (origin sdk): tries, closes and builds the report in the suggested language.
  expect((await $.command.run(sdk('global'))).text).toMatch(/Últimos 7 dias: \d+ pedidos à IA/);
  expect(closed).toBe(1);
  expect(opened).toBe(2);
});
