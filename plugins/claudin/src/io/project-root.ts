// Which project the session is in (docs/13, section 3.1): git root and worktrees; without git, the folder itself.
// Read-only: `git rev-parse` and `git worktree list` change nothing in the repository.
import type { Host } from '../host/types';
import type { Scope } from '../model/scope';
import { isNeverProject, projectScope } from '../model/scope';
import { gitRead } from './git';

async function git($: Host, cwd: string, sub: string, args: readonly string[]): Promise<string | null> {
  const out = (await gitRead($, cwd, sub, args))?.trim() ?? '';
  return out.length > 0 ? out : null;
}

/** Paths of the worktrees, in git order: the first is the main one. */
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

/** null: the folder is not a project (home folder, disk root or unknown). */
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
  // git returns the real path; conversations keep the folder as the session saw it (with a shortcut, like
  // /var → /private/var on macOS). Each root also goes in with the session's spelling.
  const spelledTop = prefix ? cwd.replace(/[\\/]+(?![\s\S])/, '').slice(0, -prefix.replace(/[\\/]+(?![\s\S])/, '').length - 1) : cwd;
  const roots = [top, ...trees.slice(1)];
  return projectScope(main, [...roots, ...respell([main, ...roots], top, spelledTop)]);
}

/**
 * Same folders in the session's spelling: `real` and `spelled` are the same folder written two ways; the
 * leading part that differs is replaced in each path that starts with it.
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
