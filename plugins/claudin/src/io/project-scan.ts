// O que é lido de cada projeto, sem depender do histórico (docs/03, seção 4; docs/04, P7, S8, S9).
// Só leitura: git pelo io/git.ts e arquivos versionados pelo $.fs. O que sai daqui não tem valor de
// segredo, assunto de commit nem conteúdo de arquivo: instantes, contagens, caminhos relativos e linhas.
import type { Host } from '../host/types';
import type { Commit } from '../project/deliveries';
import { parseGitLog } from '../project/deliveries';
import { trackedEnvFiles } from '../project/env-files';
import { findSecrets } from '../project/secrets';
import { rootFromCommonDir } from '../store/projects';
import { gitExit, gitRead } from './git';
import { joinPath } from './paths';

/** Limites da varredura (docs/08, seção 3). */
export const SCAN_LIMITS = { maxFiles: 20_000, maxBytes: 1024 * 1024 } as const;

export interface TrackedSecrets {
  likely: number;
  dismissed: number;
  byType: Record<string, number>;
  /** Por que foram descartados (dependência, exemplo, teste, marcador...). Para o diagnóstico. */
  dismissedBy: Record<string, number>;
  /** Só os prováveis: caminho relativo, linha e tipo. Nunca o valor. */
  locations: { path: string; line: number; type: string }[];
  filesScanned: number;
  filesSkipped: number;
  /** Parou no limite de arquivos. */
  truncated: boolean;
}

export interface ProjectScan {
  hasGit: boolean;
  commits: Commit[];
  envFiles: { tracked: string[]; gitignoreCoversEnv: boolean | null };
  secrets: TrackedSecrets | null;
}

/** Raiz do repositório da pasta, ou null (pasta que não existe mais, sem git ou git ausente). */
export async function repoIdentity($: Host, dir: string): Promise<string | null> {
  try {
    if (!(await $.fs.exists(dir))) return null;
  } catch {
    return null;
  }
  const out = await gitRead($, dir, 'rev-parse', ['--path-format=absolute', '--git-common-dir']);
  const line = out?.trim() ?? '';
  return line.length > 0 ? rootFromCommonDir(line) : null;
}

/**
 * Ramo principal (docs/04, P7): o nome do ramo padrão do remoto, lido no ramo **local** de mesmo nome
 * (commit feito e ainda não enviado também é entrega); sem ele, o do remoto; senão main, master; senão o atual.
 */
async function mainBranch($: Host, root: string): Promise<string> {
  const remote = (await gitRead($, root, 'symbolic-ref', ['--short', 'refs/remotes/origin/HEAD']))?.trim();
  if (remote) {
    const local = remote.replace(/^origin\//, '');
    if ((await gitRead($, root, 'rev-parse', ['--verify', '--quiet', `refs/heads/${local}`]))?.trim()) return local;
    return remote;
  }
  for (const b of ['main', 'master']) {
    if ((await gitRead($, root, 'rev-parse', ['--verify', '--quiet', `refs/heads/${b}`]))?.trim()) return b;
  }
  return 'HEAD';
}

function emptySecrets(): TrackedSecrets {
  return { likely: 0, dismissed: 0, byType: {}, dismissedBy: {}, locations: [], filesScanned: 0, filesSkipped: 0, truncated: false };
}

/** Procura segredos nos arquivos versionados. Pula link, binário, arquivo grande; para no limite. */
export async function scanTrackedFiles($: Host, root: string, tracked: readonly string[]): Promise<TrackedSecrets> {
  const r = emptySecrets();
  const seen = new Set<string>();
  for (const rel of tracked) {
    if (r.filesScanned >= SCAN_LIMITS.maxFiles) { r.truncated = true; break; }
    if (rel.split('/').includes('..')) { r.filesSkipped += 1; continue; }
    const path = joinPath(root, rel);
    let text: string;
    try {
      const st = await $.fs.stat(path);
      if (st.kind !== 'file' || st.isLink || st.size > SCAN_LIMITS.maxBytes) { r.filesSkipped += 1; continue; }
      text = await $.fs.read(path);
    } catch {
      r.filesSkipped += 1;
      continue;
    }
    r.filesScanned += 1;
    if (text.includes('\u0000')) continue;
    for (const f of findSecrets(text, rel, seen)) {
      r.byType[f.type] = (r.byType[f.type] ?? 0) + 1;
      if (f.likely) {
        r.likely += 1;
        r.locations.push({ path: rel, line: f.line, type: f.type });
      } else {
        r.dismissed += 1;
        r.dismissedBy[f.why] = (r.dismissedBy[f.why] ?? 0) + 1;
      }
    }
  }
  return r;
}

/** Lê o projeto. `since`: instante a partir do qual os commits interessam (o período mais antigo menos 2 dias). */
export async function scanProject($: Host, root: string, hasGit: boolean, since: number, scanSecrets = true): Promise<ProjectScan> {
  if (!hasGit) return { hasGit: false, commits: [], envFiles: { tracked: [], gitignoreCoversEnv: null }, secrets: null };
  const branch = await mainBranch($, root);
  const log = await gitRead($, root, 'log', [branch, '--no-merges', `--since=@${Math.floor(since / 1000)}`, '--format=%H%x09%ct%x09%s', '--name-only', '--']);
  const commits = log ? parseGitLog(log) : [];
  const files = await gitRead($, root, 'ls-files', ['-z']);
  const tracked = files ? files.split('\u0000').filter((x) => x.length > 0) : [];
  const ignoreExit = await gitExit($, root, 'check-ignore', ['-q', '--no-index', '.env']);
  return {
    hasGit: true,
    commits,
    envFiles: { tracked: trackedEnvFiles(tracked), gitignoreCoversEnv: ignoreExit === 0 ? true : ignoreExit === 1 ? false : null },
    secrets: scanSecrets ? await scanTrackedFiles($, root, tracked) : null,
  };
}
