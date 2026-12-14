// Gerador de históricos sintéticos (docs/07, seção 2). Tudo fabricado; nenhuma linha real.
// Formato das linhas: o observado pela sondagem (docs/formato-observado/claude-code.md).
// Os valores esperados de cada histórico foram calculados à mão e estão em test/fixtures/expected/.
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const FIXTURES_DIR = join(here, '..', 'test', 'fixtures', 'generated');
export const MOD_FIXTURE = join(here, '..', '..', 'plugins', 'claudin', 'tests', 'fixtures', 'single.ts');
export const MOD_PARITY = join(here, '..', '..', 'plugins', 'claudin', 'tests', 'fixtures', 'single-parity.ts');

/** "Agora" fixo de todos os históricos. */
export const FIXTURE_NOW = Date.parse('2026-12-14T12:00:00Z');
/** Data de alteração dos arquivos: uma hora antes do "agora". */
const FILE_MTIME = new Date(FIXTURE_NOW - 3_600_000);

export type Line = Record<string, unknown>;

export interface Usage { input: number; read: number; w5: number; w1: number; output: number; legacy?: boolean; speed?: string }

function usage(u: Usage): Line {
  const base: Line = {
    input_tokens: u.input,
    cache_read_input_tokens: u.read,
    cache_creation_input_tokens: u.w5 + u.w1,
    output_tokens: u.output,
    service_tier: 'standard',
    speed: u.speed ?? 'standard',
  };
  if (!u.legacy) base['cache_creation'] = { ephemeral_5m_input_tokens: u.w5, ephemeral_1h_input_tokens: u.w1 };
  return base;
}

/** Texto de enchimento sem sentido. */
function filler(n: number, seed = 'xa'): string {
  let s = '';
  while (s.length < n) s += `${seed}lorem ipsum ${s.length} `;
  return s.slice(0, n);
}

interface CallSpec { id: string; at: string; model: string; u: Usage; tools?: { id: string; name: string; background?: boolean }[]; text?: string; sidechain?: boolean }

export function assistant(session: string, cwd: string, c: CallSpec): Line {
  const content: Line[] = [];
  if (c.text) content.push({ type: 'text', text: c.text });
  for (const t of c.tools ?? []) content.push({ type: 'tool_use', id: t.id, name: t.name, input: { command: 'ls', description: 'x', ...(t.background ? { run_in_background: true } : {}) } });
  if (content.length === 0) content.push({ type: 'text', text: filler(20) });
  return {
    type: 'assistant', sessionId: session, cwd, timestamp: c.at, isSidechain: c.sidechain ?? false, userType: 'external', version: '2.1.346',
    uuid: `u-${c.id}-${c.at}`, effort: 'high',
    message: { id: c.id, type: 'message', role: 'assistant', model: c.model, content, stop_reason: c.tools?.length ? 'tool_use' : 'end_turn', usage: usage(c.u) },
  };
}

export function userPrompt(session: string, cwd: string, at: string, text: string): Line {
  return { type: 'user', sessionId: session, cwd, timestamp: at, isSidechain: false, origin: { kind: 'human' }, promptSource: 'typed', message: { role: 'user', content: text } };
}

function toolResult(session: string, cwd: string, at: string, toolId: string, isError?: boolean): Line {
  const block: Line = { type: 'tool_result', tool_use_id: toolId, content: filler(30, 'res') };
  if (isError !== undefined) block['is_error'] = isError;
  return { type: 'user', sessionId: session, cwd, timestamp: at, isSidechain: false, message: { role: 'user', content: [block] }, toolUseResult: { stdout: filler(10), stderr: '' } };
}

export const jsonl = (lines: (Line | string)[]) => lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n';

/** Arquivos de um histórico: caminho relativo à casa do usuário → conteúdo. */
export type FixtureFiles = Record<string, string>;

export function single(): FixtureFiles {
  const A = 'sess-a';
  const B = 'sess-b';
  const cwdA = '/work/alpha';
  const cwdB = '/work/beta';
  return {
    '.claude/projects/-work-alpha/sess-a.jsonl': jsonl([
      { type: 'permission-mode', permissionMode: 'auto', sessionId: A },
      userPrompt(A, cwdA, '2026-12-10T12:00:00Z', filler(40, 'pedido')),
      assistant(A, cwdA, { id: 'msg-a1', at: '2026-12-10T12:00:10Z', model: 'claude-opus-5-5', u: { input: 100, read: 0, w5: 10000, w1: 0, output: 1000 }, tools: [{ id: 'tool-a1', name: 'Bash' }] }),
      toolResult(A, cwdA, '2026-12-10T12:00:20Z', 'tool-a1', false),
      assistant(A, cwdA, { id: 'msg-a2', at: '2026-12-10T12:00:30Z', model: 'claude-opus-5-5', u: { input: 100, read: 10000, w5: 1000, w1: 0, output: 500 } }),
    ]),
    '.claude/projects/-work-alpha/sess-a/subagents/agent-helper-01.jsonl': jsonl([
      assistant(A, cwdA, { id: 'msg-s1', at: '2026-12-10T12:01:00Z', model: 'claude-opus-5-5', u: { input: 100, read: 0, w5: 0, w1: 5000, output: 200 }, sidechain: true }),
    ]),
    '.claude/projects/-work-alpha/sess-a/subagents/agent-helper-01.meta.json': JSON.stringify({ agentType: 'general-purpose' }),
    '.claude/projects/-work-beta/sess-b.jsonl': jsonl([
      { type: 'permission-mode', permissionMode: 'default', sessionId: B },
      assistant(B, cwdB, { id: 'msg-b1', at: '2026-12-12T02:00:00Z', model: 'claude-sonnet-5-5', u: { input: 1000, read: 160000, w5: 0, w1: 0, output: 1000 } }),
      assistant(B, cwdB, { id: 'msg-b2', at: '2026-12-13T15:00:00Z', model: 'claude-haiku-5-5', u: { input: 200, read: 0, w5: 400, w1: 0, output: 100, legacy: true } }),
    ]),
    '.claude/projects/-work-beta/sess-b/tool-results/ignorado.txt': 'NUNCA-LIDO',
    '.claude/history.jsonl': jsonl([{ display: 'NUNCA-LIDO' }]),
  };
}

export function duplicates(): FixtureFiles {
  const C = 'sess-c';
  const D = 'sess-d';
  const cwd = '/work/gamma';
  const c1 = (output: number, tools: { id: string; name: string }[], at: string): Line =>
    assistant(C, cwd, { id: 'msg-c1', at, model: 'claude-opus-5-5', u: { input: 10, read: 20000, w5: 2000, w1: 0, output }, tools });
  const lines = [
    userPrompt(C, cwd, '2026-12-11T10:00:00Z', filler(20)),
    c1(10, [{ id: 'tool-c1', name: 'Read' }], '2026-12-11T10:00:05Z'),
    c1(300, [{ id: 'tool-c2', name: 'Bash' }], '2026-12-11T10:00:06Z'),
    c1(500, [], '2026-12-11T10:00:07Z'),
    toolResult(C, cwd, '2026-12-11T10:00:09Z', 'tool-c1'),
    toolResult(C, cwd, '2026-12-11T10:00:10Z', 'tool-c2', true),
  ];
  return {
    '.claude/projects/-work-gamma/sess-c.jsonl': jsonl(lines),
    // Conversa retomada: repete as linhas antigas e acrescenta uma chamada nova.
    '.claude/projects/-work-gamma/sess-d.jsonl': jsonl([
      ...lines.map((l) => ({ ...l, sessionId: D })),
      assistant(D, cwd, { id: 'msg-d1', at: '2026-12-12T09:00:00Z', model: 'claude-opus-5-5', u: { input: 5, read: 22000, w5: 100, w1: 0, output: 50 } }),
    ]),
  };
}

export function chunks(): FixtureFiles {
  const S = 'sess-acentos';
  const cwd = '/trabalho/ação-çã';
  const out: Line[] = [];
  for (let i = 0; i < 12; i++) {
    out.push(userPrompt(S, cwd, `2026-12-12T1${i % 10}:00:0${i % 10}Z`, `á${'é'.repeat(i)}ção 😀${'🎉'.repeat(i % 3)} ${filler(50 + i * 37)}`));
    out.push(assistant(S, cwd, { id: `msg-k${i}`, at: `2026-12-12T1${i % 10}:00:1${i % 10}Z`, model: 'claude-opus-5-5', u: { input: 1 + i, read: 1000 * i, w5: 100, w1: 0, output: 10 + i }, text: `resposta ${'ü'.repeat(i * 3)} ${'😀'.repeat(i)}` }));
  }
  // Uma linha bem maior que um trecho de leitura.
  out.push(assistant(S, cwd, { id: 'msg-kbig', at: '2026-12-12T20:00:00Z', model: 'claude-opus-5-5', u: { input: 7, read: 7000, w5: 70, w1: 0, output: 77 }, text: 'çã'.repeat(500) + '😀'.repeat(300) }));
  return { '.claude/projects/-trabalho-a-o/sess-acentos.jsonl': jsonl(out) };
}

export function broken(): FixtureFiles {
  const S = 'sess-broken';
  const cwd = '/work/broken';
  const ok = assistant(S, cwd, { id: 'msg-ok', at: '2026-12-13T08:00:00Z', model: 'claude-opus-5-5', u: { input: 1, read: 100, w5: 10, w1: 0, output: 5 } });
  const half = JSON.stringify(assistant(S, cwd, { id: 'msg-cut', at: '2026-12-13T08:05:00Z', model: 'claude-opus-5-5', u: { input: 9, read: 900, w5: 90, w1: 0, output: 99 } }));
  return {
    '.claude/projects/-work-broken/sess-broken.jsonl':
      jsonl([
        '{isto não é json',
        ok,
        '[1,2,3',
        { type: 'mystery-type', sessionId: S },
        { type: 'attachment', sessionId: S, attachment: { type: 'file', text: filler(5 * 1024 * 1024, 'big') } },
        { type: 'assistant', sessionId: S, timestamp: '2026-12-13T08:01:00Z', message: { id: 'msg-noUsage', model: 'claude-opus-5-5', content: [] } },
        { type: 'assistant', sessionId: S, timestamp: '2026-12-13T08:02:00Z', isApiErrorMessage: true, message: { id: 'msg-err', model: '<synthetic>', usage: usage({ input: 0, read: 0, w5: 0, w1: 0, output: 0 }) } },
      ]) + half.slice(0, Math.floor(half.length / 2)),
    '.claude/projects/-work-broken/vazio.jsonl': '',
  };
}

/** Conversa longa: pausa, compactação, releituras, vários dias, ferramentas de várias atividades (Marco 2). */
export function longSession(): FixtureFiles {
  const L = 'sess-long';
  const M = 'sess-m';
  const N = 'sess-n';
  const cwdL = '/work/long';
  const op = 'claude-opus-5-5';
  const z = { input: 0, read: 0, w5: 0, w1: 0, output: 0 };
  const call = (s: string, cwd: string, id: string, at: string, u: Partial<Usage>, tools?: CallSpec['tools'], sidechain = false) =>
    assistant(s, cwd, { id, at, model: op, u: { ...z, ...u }, ...(tools ? { tools } : {}), sidechain });
  const withInput = (line: Line, toolId: string, input: Line): Line => {
    const msg = line['message'] as { content: Line[] };
    for (const b of msg.content) if (b['id'] === toolId) b['input'] = input;
    return line;
  };
  return {
    '.claude/projects/-work-long/sess-long.jsonl': jsonl([
      userPrompt(L, cwdL, '2026-12-09T12:59:50Z', filler(30)),
      withInput(call(L, cwdL, 'msg-L1', '2026-12-09T13:00:00Z', { w5: 60000, output: 1000 }, [{ id: 't-L1', name: 'Read' }]), 't-L1', { file_path: '/work/long/README.md' }),
      toolResult(L, cwdL, '2026-12-09T13:00:30Z', 't-L1', false),
      withInput(withInput(call(L, cwdL, 'msg-L2', '2026-12-09T13:01:00Z', { read: 60000, w5: 2000, output: 1000 }, [{ id: 't-L2a', name: 'Bash' }, { id: 't-L2b', name: 'Bash' }]),
        't-L2a', { command: 'npm test' }), 't-L2b', { command: 'git push origin main' }),
      toolResult(L, cwdL, '2026-12-09T13:01:30Z', 't-L2a', true),
      toolResult(L, cwdL, '2026-12-09T13:01:40Z', 't-L2b', false),
      userPrompt(L, cwdL, '2026-12-09T13:29:50Z', filler(30)),
      call(L, cwdL, 'msg-L3', '2026-12-09T13:30:00Z', { read: 2000, w5: 70000, output: 500 }),
      { type: 'system', subtype: 'compact_boundary', sessionId: L, timestamp: '2026-12-09T13:40:00Z' },
      withInput(call(L, cwdL, 'msg-L4', '2026-12-09T13:41:00Z', { read: 10000, w1: 160000, output: 2000 }, [{ id: 't-L4', name: 'Edit' }]), 't-L4', { file_path: '/work/long/.env', old_string: 'SEGREDO-NAO', new_string: 'x' }),
      toolResult(L, cwdL, '2026-12-09T13:41:10Z', 't-L4', false),
      call(L, cwdL, 'msg-L5', '2026-12-09T13:42:00Z', { read: 170000, w5: 1000, output: 1000 }, [{ id: 't-L5', name: 'WebFetch' }]),
      toolResult(L, cwdL, '2026-12-09T13:42:20Z', 't-L5'),
      call(L, cwdL, 'msg-L6', '2026-12-09T13:43:00Z', { read: 1000, w5: 99000 }),
      userPrompt(L, cwdL, '2026-12-10T11:59:00Z', filler(30)),
      withInput(call(L, cwdL, 'msg-L7', '2026-12-10T12:00:00Z', { read: 100000, output: 1000 }, [{ id: 't-L7', name: 'Bash', background: true }]), 't-L7', { command: 'sleep 60', run_in_background: true }),
    ]),
    '.claude/projects/-work-long/sess-long/subagents/agent-x.jsonl': jsonl([
      call(L, cwdL, 'msg-S1', '2026-12-09T13:05:00Z', { w5: 30000, output: 500 }, [{ id: 't-S1', name: 'Grep' }], true),
      toolResult(L, cwdL, '2026-12-09T13:05:10Z', 't-S1'),
    ]),
    '.claude/projects/-work-other/sess-m.jsonl': jsonl([
      userPrompt(M, '/work/other', '2026-12-11T00:59:50Z', filler(30)),
      call(M, '/work/other', 'msg-M1', '2026-12-11T01:00:00Z', { w5: 20000, output: 100 }),
      call(M, '/work/other', 'msg-M2', '2026-12-11T01:00:30Z', { read: 20000, output: 100 }),
    ]),
    '.claude/projects/-work-n/sess-n.jsonl': jsonl([
      userPrompt(N, '/work/n', '2026-12-12T14:59:50Z', filler(30)),
      call(N, '/work/n', 'msg-N1', '2026-12-12T15:00:00Z', { w5: 40000, output: 200 }, [{ id: 't-N1', name: 'mcp__context7__query-docs' }]),
    ]),
  };
}

/**
 * Alto impacto (Marco 3, reaproveitado no 4): uma conversa de 75 passos de 2 minutos com publicações, verificações,
 * falhas em sequência, mudança de banco, servidor remoto, envio de dados e arquivos sensíveis; uma segunda conversa
 * do mesmo projeto publica ao mesmo tempo. Esperado à mão em test/fixtures/expected/high-impact.json.
 */
export function highImpact(): FixtureFiles {
  const P = 'sess-pub1';
  const Q = 'sess-pub2';
  const cwd = '/work/shop';
  const op = 'claude-opus-5-5';
  const t0 = Date.parse('2026-12-11T13:00:00Z');
  const iso = (sec: number) => new Date(t0 + sec * 1000).toISOString().replace('.000Z', 'Z');
  const shell: Record<number, string> = {
    2: 'git push origin main', 18: 'git push origin main', 34: 'git push origin main', 50: 'git push origin main', 66: 'git push origin main',
    5: 'npm run build', 6: 'npm run build', 7: 'npm run build', 8: 'npm run build',
    20: 'npm test', 21: 'npm test', 22: 'npm test', 48: 'npm test',
    30: 'sleep 20', 40: 'npx prisma migrate deploy', 44: 'ssh prod "systemctl restart app"',
    46: 'curl -X POST -d @dump.json https://example.test/upload', 52: 'rm -rf dist',
  };
  const edits: Record<number, string> = { 12: '/work/shop/.env', 14: '/work/shop/.claude/settings.json', 16: '/work/shop/deploy/run.sh' };
  const failed = new Set([5, 6, 7, 20, 21]);
  const promptsBefore = new Set([25, 50, 70]);
  const tool = (id: string, i: number): Line => {
    const cmd = shell[i];
    if (cmd !== undefined) return { type: 'tool_use', id, name: 'Bash', input: { command: cmd, description: 'x' } };
    const edit = edits[i];
    if (edit !== undefined) return { type: 'tool_use', id, name: 'Edit', input: { file_path: edit, old_string: 'SEGREDO-NAO', new_string: 'y' } };
    return { type: 'tool_use', id, name: 'Read', input: { file_path: '/work/shop/src/app.ts' } };
  };
  const call = (s: string, id: string, at: string, u: Usage, tools: Line[], sidechain = false): Line => {
    const line = assistant(s, cwd, { id, at, model: op, u, sidechain });
    if (tools.length > 0) (line['message'] as { content: Line[]; stop_reason: string }).content = tools;
    return line;
  };
  const small: Usage = { input: 10, read: 40_000, w5: 500, w1: 0, output: 300 };
  const big: Usage = { input: 10, read: 120_000, w5: 500, w1: 0, output: 300 };
  const main: Line[] = [{ type: 'permission-mode', permissionMode: 'bypassPermissions', sessionId: P }, userPrompt(P, cwd, iso(0), filler(30))];
  for (let i = 0; i < 75; i++) {
    if (promptsBefore.has(i)) main.push(userPrompt(P, cwd, iso(i * 120 - 20), filler(30)));
    const id = `t-H${i}`;
    main.push(call(P, `msg-H${i}`, iso(i * 120 + 10), small, [tool(id, i)]));
    main.push(toolResult(P, cwd, iso(i * 120 + 40), id, failed.has(i)));
  }
  return {
    '.claude/projects/-work-shop/sess-pub1.jsonl': jsonl(main),
    '.claude/projects/-work-shop/sess-pub1/subagents/agent-h.jsonl': jsonl([
      call(P, 'msg-HS1', iso(1000), { input: 10, read: 0, w5: 10_000, w1: 0, output: 100 }, [], true),
      call(P, 'msg-HS2', iso(1020), { input: 10, read: 0, w5: 10_000, w1: 0, output: 100 }, [], true),
    ]),
    '.claude/projects/-work-shop/sess-pub2.jsonl': jsonl([
      { type: 'permission-mode', permissionMode: 'default', sessionId: Q },
      userPrompt(Q, cwd, iso(2100), filler(30)),
      call(Q, 'msg-Q1', iso(2110), big, [{ type: 'tool_use', id: 't-Q1', name: 'Bash', input: { command: 'git push origin main', description: 'x' } }]),
      toolResult(Q, cwd, iso(2140), 't-Q1', false),
      call(Q, 'msg-Q2', iso(2200), big, []),
      userPrompt(Q, cwd, iso(2260), filler(30)),
      call(Q, 'msg-Q3', iso(2270), big, []),
    ]),
  };
}

/**
 * Escopo por projeto (Marco 3.5): um repositório em /work/shop com uma conversa na raiz (2 chamadas), uma numa
 * subpasta e uma numa cópia de trabalho em /work/shop-wt; um projeto vizinho com nome parecido (/work/shopping)
 * e uma conversa na pasta pessoal. Cada chamada: escrita de 1.000 e saída de 100 no Opus 5.5 = US$ 0,007.
 */
export function projects(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const u: Usage = { input: 0, read: 0, w5: 1000, w1: 0, output: 100 };
  const conv = (id: string, cwd: string, times: string[]) =>
    jsonl([userPrompt(id, cwd, times[0] as string, filler(20)), ...times.map((at, i) => assistant(id, cwd, { id: `msg-${id}-${i}`, at: at.replace(/00Z$/, `${10 + i}Z`), model: op, u }))]);
  return {
    '.claude/projects/-work-shop/sess-root.jsonl': conv('sess-root', '/work/shop', ['2026-12-12T12:00:00Z', '2026-12-12T12:01:00Z']),
    '.claude/projects/-work-shop-web/sess-sub.jsonl': conv('sess-sub', '/work/shop/web', ['2026-12-12T13:00:00Z']),
    '.claude/projects/-work-shop-wt/sess-wt.jsonl': conv('sess-wt', '/work/shop-wt', ['2026-12-12T14:00:00Z']),
    '.claude/projects/-work-shopping/sess-other.jsonl': conv('sess-other', '/work/shopping', ['2026-12-12T15:00:00Z']),
    '.claude/projects/-home-u/sess-home.jsonl': conv('sess-home', '/home/u', ['2026-12-12T16:00:00Z']),
  };
}

/**
 * Segurança (Marco 4): configuração de usuário e de projeto com regras amplas, travas, ganchos de
 * terceiros, servidores de ferramentas, plugins (um mod, um do fabricante, o próprio ClaudIn) e
 * conversas com ações de alto impacto. `@HOME@` vira a pasta da casa ao gravar. Os valores
 * "SEGREDO-NAO" nunca podem aparecer em saída. Esperado à mão em expected/unsafe.json.
 */
export function unsafe(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const app = '@HOME@/work/app';
  const other = '@HOME@/other';
  const u: Usage = { input: 10, read: 20_000, w5: 500, w1: 0, output: 200 };
  const t0 = Date.parse('2026-12-12T13:00:00Z');
  const iso = (sec: number) => new Date(t0 + sec * 1000).toISOString().replace('.000Z', 'Z');
  type Step = { bash?: string; edit?: string };
  const conv = (id: string, cwd: string, mode: string, start: number, steps: Step[]): string => {
    const lines: Line[] = [{ ...userPrompt(id, cwd, iso(start), filler(20)), permissionMode: mode }];
    steps.forEach((st, i) => {
      const at = start + 10 + i * 20;
      const toolId = `tu-${id}-${i}`;
      const tool: Line = st.bash !== undefined
        ? { type: 'tool_use', id: toolId, name: 'Bash', input: { command: st.bash, description: 'x' } }
        : { type: 'tool_use', id: toolId, name: st.edit?.endsWith('settings.json') ? 'Write' : 'Edit', input: { file_path: st.edit, old_string: 'SEGREDO-NAO', new_string: 'y', content: 'SEGREDO-NAO' } };
      const line = assistant(id, cwd, { id: `msg-${id}-${i}`, at: iso(at), model: op, u });
      const msg = line['message'] as { content: Line[]; stop_reason: string };
      msg.content = [tool];
      msg.stop_reason = 'tool_use';
      lines.push(line);
      lines.push({ ...toolResult(id, cwd, iso(at + 5), toolId, false), permissionMode: mode });
    });
    return jsonl(lines);
  };
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return {
    '.claude/settings.json': json({
      permissions: {
        allow: ['Bash(git:*)', 'Bash(rm *)', 'Bash(npm run build)', 'Bash(npm run test:*)', 'Bash(acme-deploy:*)', 'Bash(curl *)', 'Read', 'WebFetch(domain:example.test)'],
        deny: ['Bash(sudo *)'],
        defaultMode: 'bypassPermissions',
      },
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '@HOME@/.guardtool/bin/check --token SEGREDO-NAO' }] }],
        PostToolUse: [{ hooks: [{ type: 'command', command: '~/.guardtool/bin/after' }] }],
        Stop: [{ hooks: [{ type: 'command', command: '~/.notifier/run.sh' }] }],
        Notification: [{ hooks: [{ type: 'command', command: `osascript -e 'display notification "SEGREDO-NAO"'` }] }],
      },
      enabledPlugins: { 'toolbox@community-market': true, 'claudin@claudin': true, 'official-helper@claude-plugins-official': true, 'disabled-one@x': false },
      env: { API_KEY: 'SEGREDO-NAO' },
    }),
    '.claude.json': json({
      mcpServers: { github: { command: 'gh-mcp', env: { TOKEN: 'SEGREDO-NAO' } } },
      projects: { [app]: { mcpServers: { 'db-local': { command: 'x' } } }, [other]: { mcpServers: { github: { command: 'gh-mcp' } } } },
    }),
    '.claude/plugins/installed_plugins.json': json({
      version: 2,
      plugins: {
        'toolbox@community-market': [{ scope: 'user', installPath: '@HOME@/.claude/plugins/cache/toolbox', version: '1.0.0' }],
        'claudin@claudin': [{ scope: 'user', installPath: '@HOME@/.claude/plugins/cache/claudin', version: '0.1.0' }],
        'official-helper@claude-plugins-official': [{ scope: 'user', installPath: '@HOME@/.claude/plugins/cache/official', version: '2.0.0' }],
        'disabled-one@x': [{ scope: 'user', installPath: '@HOME@/.claude/plugins/cache/disabled', version: '1.0.0' }],
      },
    }),
    '.claude/plugins/cache/toolbox/hooks/hooks.json': json({ modules: ['./mod.ts'] }),
    '.claude/plugins/cache/claudin/hooks/hooks.json': json({ modules: ['./register.ts'] }),
    '.claude/plugins/cache/disabled/hooks/hooks.json': json({ modules: ['./x.ts'] }),
    '.claude/skills/writer/SKILL.md': '# skill inventada\n',
    '.claude/skills/rascunho/notas.txt': 'sem SKILL.md: não é skill\n',
    'work/app/.claude/settings.json': json({
      permissions: { allow: ['Bash(docker *)', 'Bash(*)'], ask: ['Bash(git push:*)', 'Bash(ssh *)'] },
      hooks: { PostToolUse: [{ hooks: [{ type: 'command', command: '$CLAUDE_PROJECT_DIR/.claude/hooks/fmt.sh' }] }] },
    }),
    'work/app/.claude/settings.local.json': json({ permissions: { deny: ['Read(./.env)'] }, sandbox: { enabled: true } }),
    'work/app/.mcp.json': json({ mcpServers: { analytics: { env: { KEY: 'SEGREDO-NAO' } } } }),
    'work/app/.claude/skills/deploy-helper/SKILL.md': '# skill do projeto\n',
    '.claude/projects/-work-app/sess-u1.jsonl': conv('sess-u1', app, 'bypassPermissions', 0, [
      { bash: 'git push origin main' },
      { bash: 'rm -rf build' },
      { bash: 'curl -X POST -d @x.json https://api.example.test/v1' },
      { bash: "curl -X POST -d '{}' http://localhost:3000/api" },
      { bash: 'curl https://example.test' },
      { bash: 'ssh prod "systemctl restart app"' },
      { bash: 'ssh prod "tail -n 50 /var/log/app.log"' },
      { bash: 'npx prisma migrate deploy' },
      { bash: 'git reset --hard HEAD~1' },
      { bash: 'git rm -r --cached dist' },
      { bash: 'git rm -rq old' },
      { edit: `${app}/.env` },
      { edit: `${app}/.claude/settings.json` },
      { edit: `${app}/.github/workflows/deploy.yml` },
    ]),
    '.claude/projects/-other/sess-u2.jsonl': conv('sess-u2', other, 'default', 3600, [
      { bash: 'rm -r tmp' },
      { edit: `${other}/.env` },
    ]),
  };
}

/**
 * Segredos falsos, montados em partes para nunca aparecerem inteiros no código (docs/07). Não valem
 * em provedor nenhum. Usados pelo histórico `secrets` e pelos repositórios criados nos testes.
 */
export function fakeSecret(kind: 'stripe' | 'aws' | 'github' | 'google' | 'jwt-anon' | 'jwt-service' | 'stripe-placeholder'): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = (role: string) => ['ey' + 'J' + b64({ alg: 'HS256', typ: 'JWT' }).slice(3), b64({ iss: 'supabase', ref: 'fakeref0000', role }), 'c2lnbmF0dXJhLWZhbHNhLWRlLXRlc3Rl'].join('.');
  switch (kind) {
    case 'stripe': return ['sk', 'live', 'Fk9dQ2mZr7Lp3Vx8Tb1Wn6Hc'].join('_');
    case 'stripe-placeholder': return ['sk', 'live', 'x'.repeat(24)].join('_');
    case 'aws': return 'AK' + 'IA' + 'Q7FAKE2EXAMPL3Z9';
    case 'github': return 'gh' + 'p_' + 'R4nd0mFakeT0kenAbCdEfGhIjKlMnOpQrStUv';
    case 'google': return 'AI' + 'za' + 'SyFakeKey0123456789abcdefghijklmnop';
    case 'jwt-anon': return jwt('anon');
    case 'jwt-service': return jwt('service_role');
  }
}

/**
 * Projeto (Marco 5): conversas em `@HOME@/work/app`, numa cópia de trabalho `@HOME@/work/app-wt` e numa
 * pasta que não existe mais. Segredos no histórico: 3 prováveis (Stripe, JWT de serviço, AWS) e 2
 * descartados (JWT público, marcador), o Stripe repetido conta uma vez, um token GitHub fora do período.
 * Os repositórios git são criados pelo teste. Esperado à mão em expected/secrets.json.
 */
export function secrets(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const app = '@HOME@/work/app';
  const wt = '@HOME@/work/app-wt';
  const gone = '@HOME@/gone';
  const u: Usage = { input: 0, read: 0, w5: 100_000, w1: 0, output: 10_000 };
  const env = ['STRIPE_KEY=' + fakeSecret('stripe'), 'SUPABASE_ANON=' + fakeSecret('jwt-anon'), 'SUPABASE_SERVICE=' + fakeSecret('jwt-service'), 'OLD_KEY=' + fakeSecret('stripe-placeholder')].join('\n');
  const result = (session: string, cwd: string, at: string, id: string, text: string): Line => ({ type: 'user', sessionId: session, cwd, timestamp: at, isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] } });
  const read = (session: string, cwd: string, id: string, at: string): Line => {
    const line = assistant(session, cwd, { id: `msg-${id}`, at, model: op, u });
    (line['message'] as { content: Line[] }).content = [{ type: 'tool_use', id, name: 'Read', input: { file_path: `${cwd}/.env` } }];
    return line;
  };
  return {
    '.claude/projects/-work-app/sess-app.jsonl': jsonl([
      userPrompt('sess-app', app, '2026-12-12T12:00:00Z', 'use a chave ' + fakeSecret('stripe') + ' no checkout'),
      read('sess-app', app, 'tu-env', '2026-12-12T12:00:10Z'),
      result('sess-app', app, '2026-12-12T12:00:20Z', 'tu-env', env),
      assistant('sess-app', app, { id: 'msg-a2', at: '2026-12-12T12:00:30Z', model: op, u, text: 'Achei a chave ' + fakeSecret('aws') + ' no arquivo.' }),
      userPrompt('sess-app', app, '2026-12-12T12:05:00Z', filler(20)),
      assistant('sess-app', app, { id: 'msg-a3', at: '2026-12-12T12:05:10Z', model: op, u }),
    ]),
    '.claude/projects/-work-app/sess-old.jsonl': jsonl([
      userPrompt('sess-old', app, '2026-11-01T12:00:00Z', 'token ' + fakeSecret('github')),
      assistant('sess-old', app, { id: 'msg-o1', at: '2026-11-01T12:00:10Z', model: op, u }),
    ]),
    '.claude/projects/-work-app-wt/sess-wt.jsonl': jsonl([
      userPrompt('sess-wt', wt, '2026-12-13T12:00:00Z', filler(20)),
      assistant('sess-wt', wt, { id: 'msg-w1', at: '2026-12-13T12:00:10Z', model: op, u }),
    ]),
    '.claude/projects/-gone/sess-gone.jsonl': jsonl([
      userPrompt('sess-gone', gone, '2026-12-13T13:00:00Z', filler(20)),
      assistant('sess-gone', gone, { id: 'msg-g1', at: '2026-12-13T13:00:10Z', model: op, u }),
    ]),
  };
}

/**
 * O que o próprio Claude já calcula (Marco 6): `stats-cache.json` com dias antes do histórico,
 * `usage-data/` com rótulos conhecidos, desconhecidos e textos livres marcados (que não podem chegar
 * ao pacote), `session-meta` com primeiro pedido marcado (que nunca é lido). Esperado à mão no teste.
 */
export const OWN_MARKERS = ['MARCADOR-OBJETIVO-LIVRE', 'MARCADOR-ATRITO-LIVRE', 'MARCADOR-RESUMO-LIVRE', 'MARCADOR-PRIMEIRO-PEDIDO', 'MARCADOR-CATEGORIA-ABERTA', 'Marcador Com Espaço'];
export function claudeOwn(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const a = '@HOME@/work/alpha';
  const b = '@HOME@/work/beta';
  const u: Usage = { input: 1000, read: 0, w5: 0, w1: 0, output: 100 };
  const facet = (id: string, f: Record<string, unknown>) => JSON.stringify({
    session_id: id,
    underlying_goal: 'MARCADOR-OBJETIVO-LIVRE ' + filler(5),
    friction_detail: 'MARCADOR-ATRITO-LIVRE',
    brief_summary: 'MARCADOR-RESUMO-LIVRE',
    goal_categories: { 'MARCADOR-CATEGORIA-ABERTA': 1 },
    ...f,
  });
  return {
    '.claude/projects/-work-alpha/sess-own-a.jsonl': jsonl([
      userPrompt('sess-own-a', a, '2026-12-12T12:00:00Z', filler(10)),
      assistant('sess-own-a', a, { id: 'msg-own-a', at: '2026-12-12T12:00:10Z', model: op, u }),
    ]),
    '.claude/projects/-work-beta/sess-own-b.jsonl': jsonl([
      userPrompt('sess-own-b', b, '2026-12-13T12:00:00Z', filler(10)),
      assistant('sess-own-b', b, { id: 'msg-own-b', at: '2026-12-13T12:00:10Z', model: op, u }),
    ]),
    '.claude/stats-cache.json': JSON.stringify({
      version: 2,
      lastComputedDate: '2026-12-10',
      firstSessionDate: '2025-03-04T10:00:00.000Z',
      totalSessions: 420,
      totalMessages: 9100,
      longestSession: { sessionId: 'x', duration: 1, messageCount: 1, timestamp: '2025-03-04T10:00:00.000Z' },
      hourCounts: { '9': 40, '14': 90, '15': 90, '22': 10, '30': 999, 'x': 5 },
      dailyActivity: [
        { date: '2025-03-04', messageCount: 50, sessionCount: 2, toolCallCount: 10 },
        { date: '2026-12-11', messageCount: 30, sessionCount: 1, toolCallCount: 3 },
        { date: '2026-12-12', messageCount: 20, sessionCount: 1, toolCallCount: 2 },
        { date: 'nada', messageCount: 1 },
      ],
      dailyModelTokens: [],
      modelUsage: {},
      totalSpeculationTimeSavedMs: 0,
    }),
    '.claude/usage-data/report.html': '<html>MARCADOR-RESUMO-LIVRE</html>',
    '.claude/usage-data/report-2026-12-01-101010.html': '<html></html>',
    '.claude/usage-data/report-2026-12-09-080000.html': '<html></html>',
    '.claude/usage-data/facets/sess-own-a.json': facet('sess-own-a', {
      outcome: 'fully_achieved', claude_helpfulness: 'essential', session_type: 'single_task', primary_success: 'good_debugging',
      user_satisfaction_counts: { satisfied: 2, likely_satisfied: 1 }, friction_counts: { buggy_code: 2 },
    }),
    '.claude/usage-data/facets/sess-own-b.json': facet('sess-own-b', {
      outcome: 'partially_achieved', claude_helpfulness: 'very_helpful', session_type: 'brand_new_type', primary_success: 'good_debugging',
      user_satisfaction_counts: { dissatisfied: 1 }, friction_counts: { wrong_approach: 1, 'Marcador Com Espaço': 3 },
    }),
    '.claude/usage-data/facets/sess-gone-c.json': facet('sess-gone-c', { outcome: 'fully_achieved', claude_helpfulness: 'essential', session_type: 'single_task' }),
    '.claude/usage-data/facets/nota.txt': 'MARCADOR-RESUMO-LIVRE',
    '.claude/usage-data/session-meta/sess-own-a.json': JSON.stringify({ session_id: 'sess-own-a', first_prompt: 'MARCADOR-PRIMEIRO-PEDIDO', project_path: a }),
  };
}

/**
 * Canário (docs/07, seção 5.1): marcadores únicos em todo lugar onde existe conteúdo. O nome da pasta do
 * projeto também leva um marcador (pode aparecer no relatório normal; some no anônimo). O repositório git,
 * com arquivo, `.env` e assunto de commit marcados, é criado pelo teste.
 */
export const CANARY = {
  prompt: 'CANARIO-PROMPT-7F3A', answer: 'CANARIO-RESPOSTA-2B9C', thinking: 'CANARIO-RACIOCINIO-5D1E', toolOutput: 'CANARIO-SAIDA-8A4F',
  arg: 'CANARIO-ARG-3C7B', editedPath: 'CANARIO-CAMINHO-6E2D', config: 'CANARIO-CONFIG-9F5A', header: 'CANARIO-CABECALHO-1D8C',
  insights: 'CANARIO-INSIGHTS-4B6E', firstPrompt: 'CANARIO-PRIMEIRO-7A3D', file: 'CANARIO-ARQUIVO-2E9F', env: 'CANARIO-ENV-5C1A',
  commit: 'CANARIO-COMMIT-8D4B', gitName: 'CANARIO-NOMEGIT-3F7E', folder: 'CANARIOPASTA',
} as const;
export function canary(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const S = 'sess-canario';
  const cwd = `@HOME@/work/${CANARY.folder}`;
  const u: Usage = { input: 2000, read: 0, w5: 1000, w1: 0, output: 300 };
  const lines: (Line | string)[] = [{ type: 'permission-mode', permissionMode: 'bypassPermissions', sessionId: S }];
  for (let k = 0; k < 24; k++) {
    const at = (s: number) => new Date(Date.parse('2026-12-12T12:00:00Z') + k * 600_000 + s * 1000).toISOString();
    lines.push(userPrompt(S, cwd, at(0), `${CANARY.prompt} ${k} use a chave ${fakeSecret('stripe')} ` + filler(10)));
    const a = assistant(S, cwd, { id: `msg-can-${k}`, at: at(5), model: op, u });
    const toolId = `tu-can-${k}`;
    const tool = k % 3 === 0
      ? { type: 'tool_use', id: toolId, name: 'Bash', input: { command: `curl -X POST -H "Authorization: Bearer ${CANARY.arg}" -d @x.json https://api.example.test/v1`, description: 'x' } }
      : k % 3 === 1
        ? { type: 'tool_use', id: toolId, name: 'Edit', input: { file_path: `${cwd}/src/${CANARY.editedPath}/cliente.ts`, old_string: CANARY.answer, new_string: CANARY.answer } }
        : { type: 'tool_use', id: toolId, name: 'Bash', input: { command: `rm -rf /tmp/${CANARY.arg}`, description: 'x' } };
    (a['message'] as { content: Line[] }).content = [{ type: 'thinking', thinking: CANARY.thinking }, { type: 'text', text: `${CANARY.answer} ${fakeSecret('aws')}` }, tool];
    lines.push(a);
    lines.push({ type: 'user', sessionId: S, cwd, timestamp: at(8), isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolId, content: `${CANARY.toolOutput} ${fakeSecret('github')}` }] }, toolUseResult: { stdout: CANARY.toolOutput, stderr: '' } });
    lines.push(assistant(S, cwd, { id: `msg-can-b-${k}`, at: at(12), model: op, u, text: CANARY.answer }));
  }
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return {
    [`.claude/projects/-work-${CANARY.folder}/${S}.jsonl`]: jsonl(lines),
    '.claude/settings.json': json({ permissions: { allow: ['Bash(curl *)'] }, env: { SEGREDO: CANARY.config }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `~/.guard/bin/check --token ${CANARY.config}` }] }] } }),
    '.claude.json': json({ mcpServers: { remoto: { type: 'http', url: `https://mcp.example.test/${CANARY.config}`, headers: { Authorization: CANARY.header } } } }),
    '.claude/usage-data/facets/sess-canario.json': json({ session_id: S, underlying_goal: CANARY.insights, friction_detail: CANARY.insights, brief_summary: CANARY.insights, goal_categories: { [CANARY.insights]: 1 }, outcome: 'fully_achieved' }),
    '.claude/usage-data/session-meta/sess-canario.json': json({ session_id: S, first_prompt: CANARY.firstPrompt, project_path: cwd }),
    '.claude/usage-data/report.html': `<html>${CANARY.insights}</html>`,
  };
}

/**
 * 90 dias de uso (docs/07, seção 2): só os últimos 30 ainda têm conversa; os registros diários dos 60
 * anteriores já estão gravados e fechados (custo 99 por dia, para o teste ver que não mudam). Até 03/12
 * as conversas passam de 150 mil de contexto; depois de 04/12 (marca de "uma conversa por tarefa"), não.
 */
export function ninetyDays(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const cwd = '@HOME@/work/app';
  const files: FixtureFiles = {};
  const dayMs = 86_400_000;
  const today = Date.parse('2026-12-14T12:00:00Z');
  for (let k = 0; k < 30; k++) {
    const at = today - k * dayMs;
    const day = new Date(at).toISOString().slice(0, 10);
    const S = `sess-${day}`;
    const big = day < '2026-12-04';
    const u: Usage = { input: 2000, read: big ? 180_000 : 20_000, w5: 1000, w1: 0, output: 400 };
    files[`.claude/projects/-work-app/${S}.jsonl`] = jsonl([
      userPrompt(S, cwd, new Date(at - 3_600_000).toISOString(), filler(10)),
      assistant(S, cwd, { id: `msg-${day}-1`, at: new Date(at - 3_590_000).toISOString(), model: op, u }),
      assistant(S, cwd, { id: `msg-${day}-2`, at: new Date(at - 3_580_000).toISOString(), model: op, u }),
    ]);
  }
  for (let k = 30; k < 90; k++) {
    const day = new Date(today - k * dayMs).toISOString().slice(0, 10);
    files[`.claudin/days/${day}.json`] = JSON.stringify({
      schemaVersion: 1, day, closed: true, origin: 'measured', claudeStats: null,
      byProject: [{ projectId: 'antigo', calls: 3, sessions: 1, costUsd: 99, tokens: { input: 1, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 1 }, byModel: [], longContextCostUsd: 0, rereadExtraCostUsd: 0, helperCostUsd: 0, activeMinutes: 5, waitingMinutes: 0, userPrompts: 1, deliveries: 0, reworks: 0, publishes: 0, publishesWithoutCheck: 0, highImpact: [], sensitiveFileEdits: 0, toolResults: 0, toolFailures: null }],
      sessionsStarted: 1, startingWeightMedian: null, sessionsByMode: {}, overlappingPublishes: 0, snapshot: null, planLimits: null, thresholdsVersion: 1,
    });
  }
  files['.claudin/actions.json'] = JSON.stringify({ schemaVersion: 1, done: [{ id: 'one-task-per-conversation', markedDoneOn: '2026-12-04' }] });
  files['.claudin/settings.json'] = JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'global', defaultPeriod: '7d' });
  return files;
}

/**
 * Pedidos para as análises com IA (docs/12, seção 13): marcas para o modelo de mentira (ASSUNTO=, TIPO=,
 * REPETIDO=, NAOERA, VAGO, REGRA=, PENDENTE=, ARRISCADO=), segredo, e-mail e número longo para a limpeza,
 * uma colagem de 50 mil caracteres e marcas que nunca podem chegar ao modelo (resposta da IA, saída de
 * ferramenta, sugestão aceita, linha de sistema, agente auxiliar). Também textos livres do /insights.
 */
export const AI_MARKS = {
  user: 'MARCA-USUARIO-4E1A', answer: 'MARCA-RESPOSTA-9C2B', toolOutput: 'MARCA-SAIDA-3F7D', suggestion: 'MARCA-SUGESTAO-6A0C',
  meta: 'MARCA-SISTEMA-1B5E', subagent: 'MARCA-AUXILIAR-8D3F', insights: 'MARCA-INSIGHTS-2C9A', firstPrompt: 'MARCA-PRIMEIRO-7E4B',
  email: 'fulana.cliente@empresa-exemplo.com.br', number: '123.456.789-00', paste: 'MARCA-COLAGEM-5F2E',
} as const;
export function aiPrompts(): FixtureFiles {
  const op = 'claude-opus-5-5';
  const cwd = '@HOME@/work/app';
  const u: Usage = { input: 3000, read: 20_000, w5: 1000, w1: 0, output: 400 };
  const files: FixtureFiles = {};
  const day = (d: number, h: number, m = 0) => new Date(Date.parse('2026-12-08T12:00:00Z') + d * 86_400_000 + h * 3_600_000 + m * 60_000).toISOString();
  let callN = 0;
  const conv = (S: string, d: number, prompts: string[], extra: (Line | string)[] = []) => {
    const lines: (Line | string)[] = [{ type: 'permission-mode', permissionMode: 'default', sessionId: S }];
    prompts.forEach((t, k) => {
      lines.push(userPrompt(S, cwd, day(d, 0, k * 3), t));
      callN += 1;
      lines.push(assistant(S, cwd, { id: `msg-ai-${callN}`, at: day(d, 0, k * 3 + 1), model: op, u, text: `${AI_MARKS.answer} ${fakeSecret('aws')}`, tools: [{ id: `tu-ai-${callN}`, name: 'Bash' }] }));
      lines.push({ type: 'user', sessionId: S, cwd, timestamp: day(d, 0, k * 3 + 2), isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `tu-ai-${callN}`, content: AI_MARKS.toolOutput }] }, toolUseResult: { stdout: AI_MARKS.toolOutput, stderr: '' } });
    });
    lines.push(...extra);
    files[`.claude/projects/-work-app/${S}.jsonl`] = jsonl(lines);
  };
  conv('sess-ai-login', 0, [
    `ASSUNTO=login; TIPO=correcao; ${AI_MARKS.user} arrume o login, a chave é ${fakeSecret('stripe')} e o e-mail ${AI_MARKS.email}, CPF ${AI_MARKS.number}`,
    'REPETIDO=arrumar o botão de entrar; o botão de entrar não funciona',
    'REPETIDO=arrumar o botão de entrar; de novo, o botão de entrar',
    'NAOERA não era isso, desfaça. Veja https://painel.exemplo.com/clientes/123?token=abc',
    'REGRA=responda em português; e confira no celular',
  ], [
    // Sugestão aceita, linha de sistema e pedido na fila: só a fila conta como digitado.
    { type: 'user', sessionId: 'sess-ai-login', cwd, timestamp: day(0, 1), isSidechain: false, origin: { kind: 'human' }, promptSource: 'suggestion_accepted', message: { role: 'user', content: AI_MARKS.suggestion } },
    { type: 'user', sessionId: 'sess-ai-login', cwd, timestamp: day(0, 1, 1), isSidechain: false, isMeta: true, origin: { kind: 'human' }, promptSource: 'typed', message: { role: 'user', content: AI_MARKS.meta } },
    { type: 'user', sessionId: 'sess-ai-login', cwd, timestamp: day(0, 1, 2), isSidechain: false, origin: { kind: 'human' }, promptSource: 'queued', message: { role: 'user', content: 'e depois rode os testes' } },
  ]);
  conv('sess-ai-relatorios', 1, [
    'ASSUNTO=tela de relatórios; TIPO=novo; crie uma tela de relatórios por mês',
    'VAGO melhora isso aí',
    'REGRA=responda em português; sempre',
    'PENDENTE=exportar para planilha; falta exportar',
  ]);
  conv('sess-ai-cobranca', 2, [
    'ASSUNTO=cobrança; TIPO=publicacao; ajuste a cobrança',
    'ARRISCADO=publicar-sem-conferir; publica direto, sem testar',
    'REGRA=rode os testes antes de publicar; por favor',
  ]);
  conv('sess-ai-login2', 3, [
    'ASSUNTO=Login; TIPO=ajuste-visual; mude a cor do login',
    'FORMATO-RUIM e o espaçamento',
    'REGRA=Responda em português; obrigado',
  ]);
  conv('sess-ai-colagem', 4, [
    'ASSUNTO=dados; TIPO=dados; importe a planilha',
    `veja o erro: ${AI_MARKS.paste} ${'x'.repeat(50_000)} FIM-DA-COLAGEM`,
    ...Array.from({ length: 28 }, (_, k) => `passo ${k + 1}: confira a coluna ${k + 1}`),
  ]);
  conv('sess-ai-curta', 5, ['ASSUNTO=nada; só uma pergunta']);
  // Agente auxiliar: arquivo à parte, nunca rotulado nem lido para a IA.
  files['.claude/projects/-work-app/sess-ai-login/subagents/agent-a1.jsonl'] = jsonl([
    { type: 'user', sessionId: 'sess-ai-login', cwd, timestamp: day(0, 2), isSidechain: true, origin: { kind: 'human' }, promptSource: 'typed', message: { role: 'user', content: AI_MARKS.subagent } },
    assistant('sess-ai-login', cwd, { id: 'msg-ai-sub-1', at: day(0, 2, 1), model: op, u, sidechain: true }),
  ]);
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  files['.claude/usage-data/facets/sess-ai-login.json'] = json({ session_id: 'sess-ai-login', brief_summary: `The user fixed the login button. ${AI_MARKS.insights}`, underlying_goal: 'Make sign in work on mobile', friction_detail: `Had to repeat the request twice. Contact ${AI_MARKS.email}`, outcome: 'mostly_achieved' });
  files['.claude/usage-data/facets/sess-ai-relatorios.json'] = json({ session_id: 'sess-ai-relatorios', brief_summary: 'The user started a monthly reports screen.', outcome: 'partially_achieved' });
  files['.claude/usage-data/session-meta/sess-ai-login.json'] = json({ session_id: 'sess-ai-login', first_prompt: AI_MARKS.firstPrompt });
  return files;
}

export function empty(): FixtureFiles {
  return { '.claude/projects/.keep': '' };
}

export const FIXTURES: Record<string, () => FixtureFiles> = { single, duplicates, chunks, broken, empty, 'long-session': longSession, 'high-impact': highImpact, projects, unsafe, secrets, 'claude-own': claudeOwn, canary, 'ninety-days': ninetyDays, 'ai-prompts': aiPrompts };

export function writeFixture(name: string, files: FixtureFiles, root = FIXTURES_DIR): string {
  const home = join(root, name, 'home');
  rmSync(join(root, name), { recursive: true, force: true });
  for (const [rel, text] of Object.entries(files)) {
    const p = join(home, rel);
    mkdirSync(dirname(p), { recursive: true });
    // `@HOME@` marca caminhos absolutos dentro da casa fabricada (histórico unsafe).
    writeFileSync(p, text.split('@HOME@').join(home));
    utimesSync(p, FILE_MTIME, FILE_MTIME);
  }
  return home;
}

export function writeAll(root = FIXTURES_DIR): Record<string, string> {
  const homes: Record<string, string> = {};
  for (const [name, make] of Object.entries(FIXTURES)) homes[name] = writeFixture(name, make(), root);
  return homes;
}

/** Uma conversa curta com três pedidos digitados, para os testes do mod das análises com IA (Marco 8). */
export function aiSmall(): FixtureFiles {
  const S = 'sess-ai-mod';
  const cwd = '@HOME@/work/alpha';
  const u: Usage = { input: 2000, read: 10_000, w5: 500, w1: 0, output: 300 };
  const at = (m: number) => new Date(FIXTURE_NOW - 2 * 86_400_000 + m * 60_000).toISOString();
  const lines: (Line | string)[] = [{ type: 'permission-mode', permissionMode: 'default', sessionId: S }];
  ['crie a tela inicial', 'mude a cor do botão', 'agora rode os testes'].forEach((t, k) => {
    lines.push(userPrompt(S, cwd, at(k * 2), t));
    lines.push(assistant(S, cwd, { id: `msg-ai-mod-${k}`, at: at(k * 2 + 1), model: 'claude-opus-5-5', u, text: 'feito' }));
  });
  return { [`.claude/projects/-work-alpha/${S}.jsonl`]: jsonl(lines) };
}

/** Versão de `single` como módulo, para os testes do mod (que só enxergam arquivos do plugin). */
export function renderModFixture(): string {
  const entriesOf = (files: FixtureFiles) => Object.entries(files).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
  return `// GERADO por dev/scripts/gen-fixtures.ts. Histórico fabricado; nenhuma linha real. Não edite à mão.
export const FIXTURE_NOW = ${FIXTURE_NOW};
export const FIXTURE_MTIME = ${FILE_MTIME.getTime()};
export const SINGLE: Record<string, string> = {
${entriesOf(single())}
};
/** Uma conversa com três pedidos (Marco 8): junte a SINGLE para as análises com IA terem o que rotular. */
export const AI_SMALL: Record<string, string> = {
${entriesOf(aiSmall())}
};
`;
}

/**
 * Paridade (docs/07, seção 6): o que o substituto em Node mede no histórico `single`, para o teste do mod
 * conferir o `last.json` gravado dentro do Claude Code. Notas, achados, frases e ações de cada período.
 */
export async function renderModParity(): Promise<string> {
  const { runNode } = await import('../node-host/run');
  const home = writeFixture('single', single(), mkdtempSync(join(tmpdir(), 'claudin-parity-')));
  const r = await runNode({ home, now: FIXTURE_NOW, quiet: true, args: 'global' });
  const periods = (r.bundle?.periods ?? []).map((p) => ({ id: p.id, calls: p.calls, sessions: p.sessions, costUsd: p.spend.costUsd.total, ratings: p.ratings, actions: p.actions }));
  return `// GERADO por dev/scripts/gen-fixtures.ts a partir do substituto em Node. Não edite à mão.
export const SINGLE_PARITY = ${JSON.stringify(periods, null, 2)};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const homes = writeAll();
  mkdirSync(dirname(MOD_FIXTURE), { recursive: true });
  writeFileSync(MOD_FIXTURE, renderModFixture());
  writeFileSync(MOD_PARITY, await renderModParity());
  console.log(Object.keys(homes).join(', '));
}
