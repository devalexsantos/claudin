// O `$` de mentira, em Node (docs/02, seção 7.4). Implementa Host com o disco de verdade.
// Não é entregue ao usuário. Grava só onde o produto grava (dataDir); o resto é só leitura.
import { mkdirSync, openSync, readSync, closeSync, readdirSync, readFileSync, statSync, lstatSync, writeFileSync, existsSync, renameSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Host, HostModelRequest, HostModelResult } from '../../plugins/claudin/src/host/types';

export interface ShimOptions {
  /** Modelo de mentira (dev/node-host/fake-model.ts). Sem ele, qualquer chamada falha. */
  model?: (req: HostModelRequest) => Promise<HostModelResult>;
  env: Record<string, string | undefined>;
  /** Única pasta em que fs.write pode gravar. Qualquer outra gravação é recusada. */
  writableRoot: string;
  now?: () => number;
  /** Abre o navegador de verdade? Padrão: não. */
  allowOpen?: boolean;
  log?: (text: string) => void;
  /** Pasta da sessão. Padrão: a pasta em que o Node roda. */
  cwd?: string;
  /** Limites do plano devolvidos por `$.session.usage()` (padrão: vazio, como em `claude -p`). */
  rateLimits?: { kind: string; percentUsed: number; resetsAt?: string }[];
  /** Resposta de `$.settings.read({ source: 'policy' })` (padrão: `{}`, sem configuração da organização). */
  policy?: unknown;
}

function kindOf(p: string): 'file' | 'dir' | 'other' {
  const st = lstatSync(p);
  if (st.isFile()) return 'file';
  if (st.isDirectory()) return 'dir';
  return 'other';
}

export function createHost(o: ShimOptions): Host & { writes: string[] } {
  const writes: string[] = [];
  const log = o.log ?? ((t: string) => process.stderr.write(t + '\n'));
  const root = o.writableRoot.replace(/\/+$/, '') + '/';
  return {
    writes,
    fs: {
      async exists(path) { return existsSync(path); },
      async stat(path) {
        const st = statSync(path);
        return { kind: st.isFile() ? 'file' : st.isDirectory() ? 'dir' : 'other', size: st.size, mtimeMs: Math.floor(st.mtimeMs), isLink: lstatSync(path).isSymbolicLink() };
      },
      async list(path) {
        return readdirSync(path).map((name) => {
          const p = `${path}/${name}`;
          const st = statSync(p, { throwIfNoEntry: false });
          const kind = st ? kindOf(p) : 'other';
          return { name, kind, size: st?.size ?? 0, mtimeMs: st && kind === 'file' ? Math.floor(st.mtimeMs) : 0, isLink: lstatSync(p).isSymbolicLink() };
        });
      },
      async read(path, range) {
        if (!range) return readFileSync(path, 'utf8');
        const length = range.length ?? 4 * 1024 * 1024;
        if (length > 4 * 1024 * 1024) throw new Error('host check: length above 4 MiB');
        const fd = openSync(path, 'r');
        try {
          const buf = Buffer.alloc(length);
          const n = readSync(fd, buf, 0, length, range.offset ?? 0);
          return buf.subarray(0, n).toString('utf8');
        } finally {
          closeSync(fd);
        }
      },
      async write(path, text) {
        if (!path.startsWith(root)) throw new Error('shim: gravação fora da pasta de dados recusada');
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        writes.push(path);
      },
      async rename(from, to) {
        if (!from.startsWith(root) || !to.startsWith(root)) throw new Error('shim: troca fora da pasta de dados recusada');
        mkdirSync(dirname(to), { recursive: true });
        renameSync(from, to);
        writes.push(to);
      },
      async remove(path) {
        if (!path.startsWith(root)) throw new Error('shim: remoção fora da pasta de dados recusada');
        unlinkSync(path);
      },
    },
    process: {
      async run(argv, init) {
        const [cmd, ...args] = argv;
        if (!cmd) throw new Error('argv vazio');
        const isOpener = cmd === 'xdg-open' || cmd === 'open' || cmd === 'cmd';
        if (isOpener && !o.allowOpen) return { exitCode: 1, stdout: '', stderr: '' };
        if (!isOpener && cmd !== 'uname' && cmd !== 'git') throw new Error(`shim: programa não permitido: ${cmd}`);
        try {
          const stdout = execFileSync(cmd, args, { encoding: 'utf8', timeout: init?.timeoutMs ?? 30000, stdio: ['ignore', 'pipe', 'pipe'], ...(init?.cwd ? { cwd: init.cwd } : {}) });
          return { exitCode: 0, stdout, stderr: '' };
        } catch (err) {
          const e = err as { status?: number; stdout?: string; stderr?: string };
          return { exitCode: e.status ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
        }
      },
    },
    clock: {
      async now() { return o.now ? o.now() : Date.now(); },
      after() { throw new Error('shim: sem temporizador (o substituto roda tudo de uma vez)'); },
    },
    env: { async get(name) { return o.env[name]; } },
    http: { async fetch() { throw new Error('shim: sem rede'); } },
    session: {
      async usage() { return { startedAt: 0, context: { window: 0 }, rateLimits: o.rateLimits ?? [] }; },
      async cwd() { return o.cwd ?? process.cwd(); },
    },
    settings: { async read(args?: { source?: string }) { return args?.source === 'policy' ? (o.policy === undefined ? {} : o.policy) : null; } },
    model: { async complete(req) { if (!o.model) throw new Error('shim: modelo de verdade nunca; use o modelo de mentira'); return o.model(req); } },
    ui: {
      status(t) { if (t) log(`[status] ${t}`); },
      toast(t) { log(`[aviso] ${t}`); },
      log(t) { log(`[registro] ${t}`); },
      async open() { return { isPlaced: false, reason: 'node' }; },
      async close() { return undefined; },
      invalidate() { /* nada */ },
    },
    command: { async register() { return undefined; } },
  };
}
