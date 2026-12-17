import { expect, mock, test } from 'claude-code/testing';
import { AI_SMALL, FIXTURE_NOW, SINGLE } from './fixtures/single';
import { SINGLE_PARITY } from './fixtures/single-parity';
import type { On } from 'claude-code';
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

test('/claudin compare (D40): the report carries the two periods and the summary has the comparison line', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  const r = await $.command.run(run('global compare 2026-12-13 2026-12-14'));
  expect(r.text).toContain('13/12 × 14/12: tokens por dia de trabalho');
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { compare?: unknown };
  expect(last.compare).toEqual({ custom: { a: { from: '2026-12-13', to: '2026-12-13' }, b: { from: '2026-12-14', to: '2026-12-14' } } });
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  const bad = await $.command.run(run('global compare 2026-12-15 2026-12-16'));
  expect(bad.text).toContain('Não entendi os períodos');
  const plain = await $.command.run(run());
  expect((JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { compare?: unknown }).compare).toBeUndefined();
  expect(plain.text).not.toContain('tokens por dia de trabalho');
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

// D39: detail per conversation, 3 by default, 5 or 10 through the panel.
test('/claudin config: detail per conversation goes from 3 to 10 and is saved', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('ui.open', () => ({ value: { isPlaced: true } }) as never);
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(true));
  await $.command.run(run('config'));
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'setting', value: 'aiDetail' });
  await $.ui.select({ plugin: 'claudin', key: 'aiDetail', value: '10' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}').ai).toMatchObject({ perConversation: 10 });
  await $.ui.select({ plugin: 'claudin', key: 'setting', value: 'aiDetail' });
  await $.ui.select({ plugin: 'claudin', key: 'aiDetail', value: 'back' });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}').ai).toMatchObject({ perConversation: 10 });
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

// M8 and D38: AI analyses. The model is the test's own fake (on('model.complete')).
// `aiSettings` writes the old format (consent), so these tests also cover the migration to `choice`.
const aiSettings = (consent: string | null, askedTimes = 0) => JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'project', defaultPeriod: '7d', ai: { consent, askedTimes } });
const aiChoice = (choice: 'ask' | 'always' | 'never') => JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'project', defaultPeriod: '7d', ai: { choice } });
const LABEL_ANSWER = JSON.stringify([{ n: 1, assunto: 'tela inicial', tipo: 'novo', repetidos: [], correcoes: 0, vagos: 0, regras: [], pendente: null, arriscados: [], exemplo: null }]);
/** One label for each conversation of the batch (`CONVERSA n`), so batches of any size are answered. */
const labelsFor = (prompt: unknown) => {
  const text = JSON.stringify(prompt ?? '');
  const ns = [...text.matchAll(/CONVERSA (\d+)/g)].map((m) => Number(m[1]));
  return JSON.stringify((ns.length > 0 ? ns : [1]).map((n) => ({ n, assunto: 'tela inicial', tipo: 'novo', repetidos: [], correcoes: 0, vagos: 0, regras: [], pendente: null, arriscados: [], exemplo: null })));
};
/** AI_SMALL ten times, each with its own conversation id and hour: two label batches. */
const AI_TEN: Record<string, string> = Object.fromEntries(Array.from({ length: 10 }, (_, i) => Object.entries(AI_SMALL).map(([k, v]) => [k.replace('sess-ai-mod', `sess-ai-mod${i}`), v.split('sess-ai-mod').join(`sess-ai-mod${i}`).split('msg-ai-mod-').join(`msg-ai-mod${i}-`).split('2026-12-12T12:').join(`2026-12-12T${10 + i}:`)])).flat());
const LOADING = '"progress":{"done":';
/** Every version report.html had, in order. */
const reportPages = (disk: { history: [string, string][] }) => disk.history.filter(([p]) => p === `${HOME}/.claudin/report.html`).map(([, t]) => t);

/** Fake model, panel and toasts for the interactive tests; returns what each one saw. */
function aiStage(on: On, usage = { input_tokens: 1000, output_tokens: 100 }) {
  const seen = { opened: [] as string[], toasts: [] as string[], requests: [] as { model: string; system: string }[] };
  on('model.complete', ($2, e) => {
    const req = e as { model: string; system?: string; prompt?: unknown };
    seen.requests.push({ model: req.model, system: req.system ?? '' });
    const text = (req.system ?? '').startsWith('Você classifica') ? labelsFor(req.prompt) : '{"grupos":[]}';
    return { value: { isAnswered: true, text, usage, model: 'claude-haiku-5-5' } } as never;
  });
  on('ui.open', ($2, e) => { seen.opened.push((e as { id: string }).id); return { value: { isPlaced: true } } as never; });
  on('ui.close', () => ({ value: undefined }) as never);
  on('ui.toast', ($2, e) => { seen.toasts.push(String((e as { text?: string }).text ?? e)); return { value: undefined } as never; });
  on('ui.status', () => ({ value: undefined }) as never);
  on('ui.log', () => ({ value: undefined }) as never);
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  return seen;
}

test('no answer stored, in claude -p: no model call and the summary says how to turn it on', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings(null) });
  let calls = 0;
  on('model.complete', () => { calls += 1; return { value: { isAnswered: false, reason: 'api-error', usage: {} } } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  on('command.register', () => ({ value: undefined }) as never);
  await $.session.start(start(false));
  const r = await $.command.run(run());
  for (const args of ['', 'global period 2026-09-01 2026-12-15', 'config', 'help', 'anon', 'hide H1', 'ai off I4']) await $.command.run(run(args));
  expect(calls).toBe(0);
  expect(r.text).toContain('Para ter insights com IA sem pergunta: /claudin ai on');
});

test('ask: the panel asks with the estimate; "Yes, this time" shows the loading page, reads in steps and writes the report', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings(null) });
  const seen = aiStage(on);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(r.text).toContain('Últimos 7 dias: 8 pedidos à IA');
  expect(r.text).toContain('Tenho uma pergunta para você no painel que abriu.');
  expect(seen.opened).toEqual(['claudin-panel']);
  expect(seen.requests).toEqual([]);
  expect(disk.writes.get(`${HOME}/.claudin/report.html`) ?? '').not.toContain(LOADING);
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  const drawn = JSON.stringify(await ui.drawn());
  for (const line of ['Quer insights detalhados escritos pela IA?', 'Ela analisa seus últimos pedidos, sem exibir nem gravar respostas, arquivos ou senhas e te dá insights de melhoria.', 'Período: últimos 30 dias (', 'Gasto estimado: cerca de', 'A primeira leitura é a mais longa', 'Sim, desta vez', 'Não, desta vez', 'Sempre sim', 'Nunca']) expect(drawn).toContain(line);
  expect(drawn).not.toMatch(/US\$|\$\d/);
  await $.ui.select({ plugin: 'claudin', key: 'question', value: 'yes' });
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  // "this time" changes nothing stored: the old consent became "ask".
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{"ai":{"choice":"ask"}}')).toMatchObject({ ai: { choice: 'ask' } });
  // The loading page came first, with the progress, and was rewritten after each batch.
  const pages = reportPages(disk);
  expect(pages.filter((t) => t.includes(LOADING)).length).toBeGreaterThan(1);
  expect(pages.at(-1)).not.toContain(LOADING);
  expect(seen.requests.length).toBeGreaterThan(0);
  expect(new Set(seen.requests.map((q) => q.model))).toEqual(new Set(['haiku']));
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { consent: string; state: string; window: unknown } };
  expect(last.ai).toMatchObject({ consent: 'granted', state: 'ready', window: { from: expect.any(String), to: expect.any(String) } });
  expect(disk.writes.get(`${HOME}/.claudin/report.html`) ?? '').not.toContain(LOADING);
  expect(seen.toasts).toContain('ClaudIn: os insights com IA estão prontos no relatório.');
});

test('ask: "No, this time" writes the report with no call and changes nothing stored', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiChoice('ask') });
  const seen = aiStage(on);
  await $.session.start(start(true));
  await $.command.run(run());
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'question', value: 'no' });
  await clock.advance(10);
  expect(seen.requests).toEqual([]);
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}')).toMatchObject({ ai: { state: 'skipped' } });
  expect(disk.writes.has(`${HOME}/.claudin/settings.json`)).toBe(false);
});

test('ask: "Never" is stored, writes the report turned off and does not ask again', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiChoice('ask') });
  const seen = aiStage(on);
  await $.session.start(start(true));
  await $.command.run(run());
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'question', value: 'never' });
  await clock.advance(10);
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/settings.json`) ?? '{}')).toMatchObject({ ai: { choice: 'never' } });
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}')).toMatchObject({ ai: { consent: 'declined', state: 'off' } });
  expect(seen.toasts).toContain('ClaudIn: guardado. Não pergunto mais. Para ligar de novo: /claudin config.');
  await $.command.run(run());
  await $.command.run(run('global period 2026-09-01 2026-12-15'));
  expect(seen.opened).toEqual(['claudin-panel']);
  expect(seen.requests).toEqual([]);
});

test('always: plain /claudin does not ask and reads; /claudin period always asks, naming the days read', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings('granted') });
  const seen = aiStage(on);
  await $.session.start(start(true));
  const r = await $.command.run(run());
  expect(seen.opened).toEqual([]);
  expect(r.text).toContain('A IA está lendo suas conversas.');
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  expect(reportPages(disk).some((t) => t.includes(LOADING))).toBe(true);
  expect(seen.requests.length).toBeGreaterThan(0);
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}')).toMatchObject({ ai: { state: 'ready' } });
  await $.command.run(run('global period 2025-12-01 2026-12-15'));
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  expect(seen.opened).toEqual(['claudin-panel']);
  const ui = await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  // A year asked for: only its last 90 days are read, and the question says which days.
  expect(JSON.stringify(await ui.drawn())).toMatch(/Período: \d{2}\/\d{2} a \d{2}\/\d{2}, os últimos 90 dias do período que você escolheu/);
});

test('the ceiling from the estimate stops the reading and leaves the rest for the next run', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_TEN }, { settings: aiChoice('ask') });
  // Each reply spends far more than the estimate: the first batch already passes the ceiling.
  const seen = aiStage(on, { input_tokens: 5_000_000, output_tokens: 5_000_000 });
  await $.session.start(start(true));
  await $.command.run(run());
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'question', value: 'yes' });
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  expect(seen.requests.length).toBe(1);
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { state: string; coverage: { labeled: number; pending: number } } };
  expect(last.ai?.state).toBe('partial');
  expect(last.ai?.coverage).toEqual({ labeled: 8, pending: 2 });
});

test('with the estimate: the same reading without the ceiling reads every batch', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_TEN }, { settings: aiChoice('ask') });
  const seen = aiStage(on);
  await $.session.start(start(true));
  await $.command.run(run());
  await $.ui.mount({ plugin: 'claudin', surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'claudin-panel' });
  await $.ui.select({ plugin: 'claudin', key: 'question', value: 'yes' });
  for (let i = 0; i < 12; i += 1) await clock.advance(10);
  expect(seen.requests.filter((q) => q.system.startsWith('Você classifica')).length).toBe(2);
  expect(JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}')).toMatchObject({ ai: { state: 'ready', coverage: { labeled: 10, pending: 0 } } });
  // Rewritten after each batch: 2 of 10 left after the first, then the writing.
  const progress = reportPages(disk).flatMap((t) => [...t.matchAll(/"progress":\{"done":(\d+),"total":(\d+)/g)].map((m) => `${m[1]}/${m[2]}`));
  expect(progress.filter((x, i) => x !== progress[i - 1])).toEqual(['0/10', '8/10', '10/10']);
});

test('failure at the end of the analyses: the loading page becomes "did not work", with the reason in errors.log', async ($, on) => {
  const clock = mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, { ...SINGLE, ...AI_SMALL }, { settings: aiSettings('granted'), denyWrite: /\/ai\/topic-days\// });
  const seen = aiStage(on);
  await $.session.start(start(true));
  await $.command.run(run());
  for (let i = 0; i < 8; i += 1) await clock.advance(10);
  expect(reportPages(disk).some((t) => t.includes(LOADING))).toBe(true);
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { ai?: { state: string; analyses: unknown[] } };
  expect(last.ai?.state).toBe('failed');
  expect(last.ai?.analyses).toEqual([]);
  expect(disk.writes.get(`${HOME}/.claudin/report.html`) ?? '').not.toContain(LOADING);
  expect(seen.toasts).toContain('ClaudIn: não deu para analisar com a IA desta vez.');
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
