// The fake `$`, in Node (docs/02, section 7.4). Implements Host with the real disk.
// Not shipped to the user. Writes only where the product writes (dataDir); everything else is read-only.
import { mkdirSync, openSync, readSync, closeSync, readdirSync, readFileSync, statSync, lstatSync, writeFileSync, existsSync, renameSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Host, HostModelRequest, HostModelResult } from '../../plugins/claudin/src/host/types';

export interface ShimOptions {
  /** Fake model (dev/node-host/fake-model.ts). Without it, every call fails. */
  model?: (req: HostModelRequest) => Promise<HostModelResult>;
  env: Record<string, string | undefined>;
  /** The only folder fs.write may write to. Any other write is refused. */
  writableRoot: string;
  now?: () => number;
  /** Open the real browser? Default: no. */
  allowOpen?: boolean;
  log?: (text: string) => void;
  /** Session folder. Default: the folder Node runs in. */
  cwd?: string;
  /** Plan limits returned by `$.session.usage()` (default: empty, as in `claude -p`). */
  rateLimits?: { kind: string; percentUsed: number; resetsAt?: string }[];
  /** Response of `$.settings.read({ source: 'policy' })` (default: `{}`, no organization settings). */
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
        if (!path.startsWith(root)) throw new Error('shim: write outside the data folder refused');
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        writes.push(path);
      },
      async rename(from, to) {
        if (!from.startsWith(root) || !to.startsWith(root)) throw new Error('shim: rename outside the data folder refused');
        mkdirSync(dirname(to), { recursive: true });
        renameSync(from, to);
        writes.push(to);
      },
      async remove(path) {
        if (!path.startsWith(root)) throw new Error('shim: removal outside the data folder refused');
        unlinkSync(path);
      },
    },
    process: {
      async run(argv, init) {
        const [cmd, ...args] = argv;
        if (!cmd) throw new Error('empty argv');
        const isOpener = cmd === 'xdg-open' || cmd === 'open' || cmd === 'cmd';
        if (isOpener && !o.allowOpen) return { exitCode: 1, stdout: '', stderr: '' };
        if (!isOpener && cmd !== 'uname' && cmd !== 'git') throw new Error(`shim: program not allowed: ${cmd}`);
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
      after() { throw new Error('shim: no timer (the stand-in runs everything at once)'); },
    },
    env: { async get(name) { return o.env[name]; } },
    session: {
      async usage() { return { startedAt: 0, context: { window: 0 }, rateLimits: o.rateLimits ?? [] }; },
      async cwd() { return o.cwd ?? process.cwd(); },
    },
    settings: { async read(args?: { source?: string }) { return args?.source === 'policy' ? (o.policy === undefined ? {} : o.policy) : null; } },
    model: { async complete(req) { if (!o.model) throw new Error('shim: never the real model; use the fake model'); return o.model(req); } },
    ui: {
      status(t) { if (t) log(`[status] ${t}`); },
      toast(t) { log(`[toast] ${t}`); },
      log(t) { log(`[log] ${t}`); },
      async open() { return { isPlaced: false, reason: 'node' }; },
      async close() { return undefined; },
      invalidate() { /* nothing */ },
    },
    command: { async register() { return undefined; } },
  };
}
