// O que vem depois de /claudin (docs/14, seção 3.1). Comandos sempre em inglês, sem apelido em português.
import type { AiAnalysisId } from '../ai/types';
import { isAiAnalysisId } from '../ai/types';

/** 'default': o que o ajuste "escopo padrão" disser; 'global' e 'project': pedidos pela pessoa. */
export type ScopeWord = 'default' | 'global' | 'project';

export type Command =
  | { kind: 'report'; scope: ScopeWord; anon?: boolean }
  | { kind: 'done'; target: string }
  /** /claudin ai on|off|delete e ai on|off <I1…I10> (docs/14, seção 3.1). `bad`: argumento inválido. */
  | { kind: 'ai'; action: 'on' | 'off' | 'delete' | 'bad'; analysis: AiAnalysisId | null }
  /** /claudin hide <código>: código vazio quando inválido. */
  | { kind: 'hide'; code: string }
  | { kind: 'period'; from: string; to: string; scope: ScopeWord }
  | { kind: 'help' }
  | { kind: 'config' }
  | { kind: 'bad-period' }
  /** /claudin activate [chave]: a chave como foi digitada (maiúsculas e minúsculas mantidas), ou null para o painel. */
  | { kind: 'activate'; key: string | null }
  | { kind: 'deactivate' }
  | { kind: 'license' };

/** Dica do comando: em inglês e igual nos dois idiomas. */
export const ARGUMENT_HINT = '[global|project] [period YYYY-MM-DD YYYY-MM-DD] | anon | done <n> | ai on|off|delete | hide <code> | config | activate | deactivate | license | help';

const DAY = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;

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
  if (first === 'ai') return aiOf(words);
  if (first === 'hide') {
    const code = (words[1] ?? '').toUpperCase();
    return { kind: 'hide', code: words.length === 2 && /^H[1-9][0-9]{0,3}(?![\s\S])/.test(code) ? code : '' };
  }
  if (first === 'activate') return words.length <= 2 ? { kind: 'activate', key: words[1] ?? null } : { kind: 'activate', key: '' };
  if (first === 'deactivate' && words.length === 1) return { kind: 'deactivate' };
  if (first === 'license' && words.length === 1) return { kind: 'license' };
  return { kind: 'help' };
}

function periodOf(words: string[], scope: ScopeWord): Command {
  const from = words[1] ?? '';
  const to = words[2] ?? '';
  if (!DAY.test(from) || !DAY.test(to) || words.length !== 3) return { kind: 'bad-period' };
  return { kind: 'period', from, to, scope };
}

function aiOf(words: string[]): Command {
  const action = (words[1] ?? '').toLowerCase();
  const id = (words[2] ?? '').toLowerCase();
  if (words.length === 2 && (action === 'on' || action === 'off' || action === 'delete')) return { kind: 'ai', action, analysis: null };
  if (words.length === 3 && (action === 'on' || action === 'off') && isAiAnalysisId(id)) return { kind: 'ai', action, analysis: id };
  return { kind: 'ai', action: 'bad', analysis: null };
}
