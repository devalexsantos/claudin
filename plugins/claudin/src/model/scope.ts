// Escopo do relatório (docs/13): o projeto da pasta da sessão ou tudo. Funções puras.
import { shortHash } from '../util/hash';

/** O que vai para o pacote: nunca o caminho. `name` é o nome da pasta da raiz, mostrado só na tela do usuário. */
export type ScopeInfo = { kind: 'project'; id: string; name: string } | { kind: 'global' };

/** Escopo em memória. `roots` (caminhos) não sai daqui para nenhum arquivo. */
export type Scope = { kind: 'global' } | { kind: 'project'; id: string; name: string; roots: string[] };

export const GLOBAL: Scope = { kind: 'global' };

function trimSlash(p: string): string {
  return p.length > 1 ? p.replace(/[\\/]+$/, '') : p;
}

/** Nome da última pasta do caminho. */
export function folderName(path: string): string {
  const parts = trimSlash(path).split(/[\\/]/).filter((x) => x.length > 0);
  return parts[parts.length - 1] ?? '';
}

/** Identificador do projeto: hash curto da raiz principal (a mesma conta de `projectIdOf`). */
export function projectScope(mainRoot: string, otherRoots: readonly string[] = []): Scope {
  const main = trimSlash(mainRoot);
  const roots = [main, ...otherRoots.map(trimSlash).filter((r) => r !== main)];
  return { kind: 'project', id: shortHash(main).slice(0, 8), name: folderName(main), roots: [...new Set(roots)] };
}

/** A conversa é do escopo? Pasta igual a uma raiz ou abaixo dela. Pasta desconhecida só entra no global. */
export function inScope(projectPath: string, scope: Scope): boolean {
  if (scope.kind === 'global') return true;
  if (projectPath.length === 0) return false;
  const p = trimSlash(projectPath);
  return scope.roots.some((r) => p === r || p.startsWith(r.endsWith('/') ? r : r + '/'));
}

export function scopeInfo(scope: Scope): ScopeInfo {
  return scope.kind === 'global' ? { kind: 'global' } : { kind: 'project', id: scope.id, name: scope.name };
}

/** Pasta pessoal e raiz do disco nunca são projeto (docs/13, seção 3.1). */
export function isNeverProject(path: string, home: string): boolean {
  const p = trimSlash(path);
  if (p.length === 0 || p === '/' || /^[A-Za-z]:[\\/]?$/.test(p)) return true;
  return home.length > 0 && p === trimSlash(home);
}
