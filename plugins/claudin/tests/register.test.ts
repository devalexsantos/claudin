import { expect, mock, test } from 'claude-code/testing';
import { FIXTURE_NOW, SINGLE } from './fixtures/single';
import { HOME, fakeDisk } from './helpers';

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
  expect(r.text).toContain('Últimos 7 dias: 5 pedidos à IA · custo equivalente US$ 0,16');
  expect(r.text).toContain('O relatório abriu no seu navegador.');
  expect([...disk.writes.keys()].every((p) => p.startsWith(`${HOME}/.claudin/`))).toBe(true);
  expect(disk.writes.has(`${HOME}/.claudin/report.html`)).toBe(true);
  const last = JSON.parse(disk.writes.get(`${HOME}/.claudin/last.json`) ?? '{}') as { periods: { id: string; calls: number; spend: { tokens: { total: number } } }[] };
  expect(last.periods.find((p) => p.id === '7d')?.spend.tokens.total).toBe(190700);
  expect(disk.calls).toContain(`xdg-open ${HOME}/.claudin/report.html`);
  expect(disk.reads.some((p) => p.includes('tool-results') || p.endsWith('history.jsonl'))).toBe(false);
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
  const r = await $.command.run(run('ajuda'));
  expect(r.text).toContain('/claudin periodo');
  const u = await $.command.run(run('xyz'));
  expect(u.text).toContain('Comandos do ClaudIn');
});

test('/claudin no projeto: só as conversas da pasta da sessão, gravado em projects/<id>/', async ($, on) => {
  mock.clock(on, { now: FIXTURE_NOW });
  mock.env(on, { HOME });
  const disk = fakeDisk(on, SINGLE);
  on('session.cwd', () => ({ value: '/work/alpha' }) as never);
  const r = await $.command.run(run(''));
  expect((r.text ?? '').split('\n')[0]).toMatch(/^Projeto alpha · /);
  expect(r.text).toContain('Últimos 7 dias: 3 pedidos à IA');
  expect(disk.calls).toContain('git rev-parse --show-toplevel');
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
  expect(disk.reads).toHaveLength(0);
});
