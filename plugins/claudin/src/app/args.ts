// O que vem depois de /claudin (docs/02, seção 9). Em português, com apelido em inglês.

export type Command =
  | { kind: 'report'; global: boolean }
  | { kind: 'period'; from: string; to: string; global: boolean }
  | { kind: 'help' }
  | { kind: 'bad-period' }
  | { kind: 'not-yet'; name: string };

/** Comandos que existem no produto final, mas ainda não nesta versão. */
const LATER: Record<string, string> = {
  anonimo: 'anonimo', anon: 'anonimo',
  feito: 'feito', done: 'feito',
  ativar: 'ativar', activate: 'ativar',
  desativar: 'desativar', deactivate: 'desativar',
  licenca: 'licenca', 'licença': 'licenca', status: 'licenca',
  ajustar: 'ajustar', settings: 'ajustar',
  ocultar: 'ocultar', hide: 'ocultar',
  desligar: 'desligar', off: 'desligar',
  ligar: 'ligar', on: 'ligar',
  ia: 'ia', ai: 'ia',
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Palavras que pedem a visão de tudo (docs/13): `/claudin global`, também antes de `periodo`. */
const GLOBAL_WORDS = new Set(['global', 'tudo', 'todos', 'all']);

export function parseArgs(raw: string): Command {
  const all = raw.trim().split(/\s+/).filter((w) => w.length > 0);
  const global = GLOBAL_WORDS.has((all[0] ?? '').toLowerCase());
  const words = global ? all.slice(1) : all;
  const first = (words[0] ?? '').toLowerCase();
  if (first === '') return { kind: 'report', global };
  if (first === 'ajuda' || first === 'help') return { kind: 'help' };
  if (first === 'periodo' || first === 'período' || first === 'period') {
    const from = words[1] ?? '';
    const to = words[2] ?? '';
    if (!DAY.test(from) || !DAY.test(to) || words.length !== 3) return { kind: 'bad-period' };
    return { kind: 'period', from, to, global };
  }
  const later = LATER[first];
  if (later) return { kind: 'not-yet', name: later };
  return { kind: 'help' };
}
