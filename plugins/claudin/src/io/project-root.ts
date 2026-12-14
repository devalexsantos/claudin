// Qual é o projeto da sessão (docs/13, seção 3.1): raiz do git e cópias de trabalho; sem git, a própria pasta.
// Só leitura: `git rev-parse` e `git worktree list` não mudam nada no repositório.
import type { Host } from '../host/types';
import type { Scope } from '../model/scope';
import { isNeverProject, projectScope } from '../model/scope';
import { gitRead } from './git';

async function git($: Host, cwd: string, sub: string, args: readonly string[]): Promise<string | null> {
  const out = (await gitRead($, cwd, sub, args))?.trim() ?? '';
  return out.length > 0 ? out : null;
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
  const top = await git($, cwd, 'rev-parse', ['--show-toplevel']);
  if (!top) return projectScope(cwd);
  const prefix = await git($, cwd, 'rev-parse', ['--show-prefix']);
  const list = await git($, top, 'worktree', ['list', '--porcelain']);
  const trees = list ? worktreePaths(list) : [];
  const main = trees[0] ?? top;
  if (isNeverProject(main, home)) return null;
  // O git devolve o caminho real; as conversas guardam a pasta como a sessão a viu (com atalho, como
  // /var → /private/var no macOS). Cada raiz entra também na grafia da sessão.
  const spelledTop = prefix ? cwd.replace(/[\\/]+(?![\s\S])/, '').slice(0, -prefix.replace(/[\\/]+(?![\s\S])/, '').length - 1) : cwd;
  const roots = [top, ...trees.slice(1)];
  return projectScope(main, [...roots, ...respell([main, ...roots], top, spelledTop)]);
}

/**
 * Mesmas pastas na grafia da sessão: `real` e `spelled` são a mesma pasta escrita de dois jeitos; a
 * parte do começo que difere é trocada em cada caminho que começa por ela.
 */
export function respell(paths: readonly string[], real: string, spelled: string): string[] {
  if (real === spelled) return [];
  const a = real.split('/');
  const b = spelled.split('/');
  while (a.length > 1 && b.length > 1 && a[a.length - 1] === b[b.length - 1]) { a.pop(); b.pop(); }
  const from = a.join('/');
  const to = b.join('/');
  if (from.length === 0) return [];
  return paths.filter((p) => p === from || p.startsWith(from + '/')).map((p) => to + p.slice(from.length));
}
