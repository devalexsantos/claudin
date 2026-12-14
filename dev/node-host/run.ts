// Roda o núcleo pelo substituto em Node. Usado por main.ts, pelo aceite e pelos testes com arquivos de verdade.
import { generateFull } from '../../plugins/claudin/src/app/generate';
import type { DevOptions, GenerateResult } from '../../plugins/claudin/src/app/generate';
import { createHost } from './shim';

export interface NodeRunOptions extends DevOptions {
  /** Pasta que faz o papel da casa do usuário (tem .claude/ dentro). */
  home: string;
  /** Pasta de dados do ClaudIn. Padrão: <home>/.claudin. */
  dataDir?: string;
  args?: string;
  quiet?: boolean;
}

export async function runNode(o: NodeRunOptions): Promise<GenerateResult & { writes: string[] }> {
  const dataDir = o.dataDir ?? `${o.home.replace(/\/+$/, '')}/.claudin`;
  const host = createHost({
    env: { HOME: o.home, CLAUDIN_HOME: dataDir, CLAUDE_CONFIG_DIR: undefined, OS: undefined },
    writableRoot: dataDir,
    ...(o.now !== undefined ? { now: () => o.now as number } : {}),
    allowOpen: o.open === true,
    ...(o.quiet ? { log: () => undefined } : {}),
  });
  const { home: _h, dataDir: _d, args, quiet: _q, ...dev } = o;
  const r = await generateFull(host, { args: args ?? '', surface: 'node', isInteractive: false, dev: { runAll: true, open: false, ...dev } });
  return { ...r, writes: host.writes };
}
