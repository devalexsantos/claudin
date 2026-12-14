// O que vem depois de /claudin (docs/14, seção 3.1). Comandos sempre em inglês, sem apelido em português.

/** 'default': o que o ajuste "escopo padrão" disser; 'global' e 'project': pedidos pela pessoa. */
export type ScopeWord = 'default' | 'global' | 'project';

export type Command =
  | { kind: 'report'; scope: ScopeWord; anon?: boolean }
  | { kind: 'done'; target: string }
  | { kind: 'period'; from: string; to: string; scope: ScopeWord }
  | { kind: 'help' }
  | { kind: 'config' }
  | { kind: 'bad-period' }
  | { kind: 'not-yet'; name: string };

/** Dica do comando: em inglês e igual nos dois idiomas. */
export const ARGUMENT_HINT = '[global|project] [period YYYY-MM-DD YYYY-MM-DD] | anon | done <n> | config | help';

/** Comandos que existem no produto final, mas ainda não nesta versão. */
const LATER = new Set(['activate', 'deactivate', 'license', 'hide', 'ai']);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseArgs(raw: string): Command {
  const all = raw.trim().split(/\s+/).filter((w) => w.length > 0);
  const head = (all[0] ?? '').toLowerCase();
  const scope: ScopeWord = head === 'global' ? 'global' : head === 'project' ? 'project' : 'default';
  const words = scope === 'default' ? all : all.slice(1);
  const first = (words[0] ?? '').toLowerCase();
  if (first === '') return { kind: 'report', scope };
  if (scope !== 'default') return first === 'period' ? periodOf(words, scope) : first === 'anon' && words.length === 1 ? { kind: 'report', scope, anon: true } : { kind: 'help' };
  if (first === 'help') return { kind: 'help' };
  if (first === 'config') return { kind: 'config' };
  if (first === 'anon') return words.length === 1 ? { kind: 'report', scope, anon: true } : { kind: 'help' };
  if (first === 'done') {
    const target = (words[1] ?? '').toLowerCase();
    return words.length === 2 && /^([1-9][0-9]?|[a-z][a-z0-9-]{1,60})(?![\s\S])/.test(target) ? { kind: 'done', target } : { kind: 'done', target: '' };
  }
  if (first === 'period') return periodOf(words, scope);
  if (LATER.has(first)) return { kind: 'not-yet', name: first };
  return { kind: 'help' };
}

function periodOf(words: string[], scope: ScopeWord): Command {
  const from = words[1] ?? '';
  const to = words[2] ?? '';
  if (!DAY.test(from) || !DAY.test(to) || words.length !== 3) return { kind: 'bad-period' };
  return { kind: 'period', from, to, scope };
}
