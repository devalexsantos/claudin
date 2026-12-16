// Report scope (docs/13): the project of the session folder or everything. Pure functions.
import { shortHash } from '../util/hash';

/** What goes into the bundle: never the path. `name` is the root folder's name, shown only on the user's screen. */
export type ScopeInfo = { kind: 'project'; id: string; name: string } | { kind: 'global' };

/** Scope in memory. `roots` (paths) never leaves here for any file. */
export type Scope = { kind: 'global' } | { kind: 'project'; id: string; name: string; roots: string[] };

export const GLOBAL: Scope = { kind: 'global' };

function trimSlash(p: string): string {
  return p.length > 1 ? p.replace(/[\\/]+$/, '') : p;
}

/** Name of the last folder in the path. */
export function folderName(path: string): string {
  const parts = trimSlash(path).split(/[\\/]/).filter((x) => x.length > 0);
  return parts[parts.length - 1] ?? '';
}

/** Project identifier: short hash of the main root (the same computation as `projectIdOf`). */
export function projectScope(mainRoot: string, otherRoots: readonly string[] = []): Scope {
  const main = trimSlash(mainRoot);
  const roots = [main, ...otherRoots.map(trimSlash).filter((r) => r !== main)];
  return { kind: 'project', id: shortHash(main).slice(0, 8), name: folderName(main), roots: [...new Set(roots)] };
}

/** Is the conversation in scope? Folder equal to a root or below it. An unknown folder only goes into the global scope. */
export function inScope(projectPath: string, scope: Scope): boolean {
  if (scope.kind === 'global') return true;
  if (projectPath.length === 0) return false;
  const p = trimSlash(projectPath);
  return scope.roots.some((r) => p === r || p.startsWith(r.endsWith('/') ? r : r + '/'));
}

export function scopeInfo(scope: Scope): ScopeInfo {
  return scope.kind === 'global' ? { kind: 'global' } : { kind: 'project', id: scope.id, name: scope.name };
}

/** The home folder and the disk root are never a project (docs/13, section 3.1). */
export function isNeverProject(path: string, home: string): boolean {
  const p = trimSlash(path);
  if (p.length === 0 || p === '/' || /^[A-Za-z]:[\\/]?$/.test(p)) return true;
  return home.length > 0 && p === trimSlash(home);
}
