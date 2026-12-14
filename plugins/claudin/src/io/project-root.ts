// Qual é o projeto da sessão (docs/13, seção 3.1): raiz do git e cópias de trabalho; sem git, a própria pasta.
// Só leitura: `git rev-parse` e `git worktree list` não mudam nada no repositório.
import type { Host } from '../host/types';
import type { Scope } from '../model/scope';
import { isNeverProject, projectScope } from '../model/scope';

const GIT_TIMEOUT_MS = 3000;

async function git($: Host, cwd: string, args: readonly string[]): Promise<string | null> {
  try {
    const r = await $.process.run(['git', ...args], { cwd, timeoutMs: GIT_TIMEOUT_MS });
    const out = r.stdout.trim();
    return r.exitCode === 0 && out.length > 0 ? out : null;
  } catch {
    return null;
  }
}

/** Caminhos das cópias de trabalho, na ordem do git: a primeira é a principal. */
export function worktreePaths(porcelain: string): string[] {
  const out: string[] = [];
  for (const line of porcelain.split('\n')) {
    if (line.startsWith('worktree ')) {
      const p = line.slice('worktree '.length).trim();
      if (p.length > 0) out.push(p);
    }
  }
  return out;
}

/** null: a pasta não é projeto (pasta pessoal, raiz do disco ou desconhecida). */
export async function resolveProject($: Host, home: string): Promise<Scope | null> {
  let cwd = '';
  try {
    cwd = await $.session.cwd();
  } catch {
    return null;
  }
  if (isNeverProject(cwd, home)) return null;
  const top = await git($, cwd, ['rev-parse', '--show-toplevel']);
  if (!top) return projectScope(cwd);
  const list = await git($, top, ['worktree', 'list', '--porcelain']);
  const trees = list ? worktreePaths(list) : [];
  const main = trees[0] ?? top;
  if (isNeverProject(main, home)) return null;
  return projectScope(main, [top, ...trees.slice(1)]);
}
