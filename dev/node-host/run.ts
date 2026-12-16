// Runs the core through the Node stand-in. Used by main.ts, by acceptance and by the tests with real files.
import type { FakeModel } from './fake-model';
import { generateFull } from '../../plugins/claudin/src/app/generate';
import type { DevOptions, GenerateResult } from '../../plugins/claudin/src/app/generate';
import { createHost } from './shim';

export interface NodeRunOptions extends DevOptions {
  /** Folder that plays the user's home (has .claude/ inside). */
  home: string;
  /** ClaudIn data folder. Default: <home>/.claudin. */
  dataDir?: string;
  args?: string;
  quiet?: boolean;
  /** Session folder, for project scope. */
  cwd?: string;
  /** Plan limits returned by Claude Code (M6). */
  rateLimits?: { kind: string; percentUsed: number; resetsAt?: string }[];
  /** Organization settings (M6). */
  policy?: unknown;
  /** Fake model (M8). */
  model?: FakeModel;
}

export async function runNode(o: NodeRunOptions): Promise<GenerateResult & { writes: string[] }> {
  const dataDir = o.dataDir ?? `${o.home.replace(/\/+$/, '')}/.claudin`;
  const host = createHost({
    env: { HOME: o.home, CLAUDIN_HOME: dataDir, CLAUDE_CONFIG_DIR: undefined, OS: undefined },
    writableRoot: dataDir,
    ...(o.now !== undefined ? { now: () => o.now as number } : {}),
    allowOpen: o.open === true,
    ...(o.quiet ? { log: () => undefined } : {}),
    ...(o.cwd ? { cwd: o.cwd } : {}),
    ...(o.rateLimits ? { rateLimits: o.rateLimits } : {}),
    ...(o.policy !== undefined ? { policy: o.policy } : {}),
    ...(o.model ? { model: (req: Parameters<FakeModel['complete']>[0]) => (o.model as FakeModel).complete(req) } : {}),
  });
  const { home: _h, dataDir: _d, args, quiet: _q, cwd: _c, rateLimits: _r, policy: _p, model: _m, ...dev } = o;
  // The stand-in measures everything by default (M1 to M3 tests and acceptance); for project scope, pass args '' and cwd.
  // Language: Brazilian Portuguese by default, like the M1 to M3 tests and acceptance; pass `locale` for another.
  const r = await generateFull(host, { args: args ?? 'global', surface: 'node', isInteractive: false, dev: { runAll: true, open: false, locale: 'pt-BR', ...dev } });
  // The atomic swap writes <name>.tmp and renames it: the list shows only the final file.
  return { ...r, writes: host.writes.filter((p) => !p.endsWith('.tmp')) };
}
