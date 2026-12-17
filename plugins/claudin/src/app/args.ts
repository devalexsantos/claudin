// What comes after /claudin (docs/14, section 3.1). Commands always in English, with no Portuguese alias.
import type { AiAnalysisId } from '../ai/types';
import { isAiAnalysisId } from '../ai/types';
import { compareRanges } from '../report/compare';
import type { DayRange } from '../report/compare';

/** 'default': whatever the "default scope" setting says; 'global' and 'project': asked for by the person. */
export type ScopeWord = 'default' | 'global' | 'project';

export type Command =
  | { kind: 'report'; scope: ScopeWord; anon?: boolean }
  | { kind: 'done'; target: string }
  /** /claudin ai on|off|delete and ai on|off <I1…I10> (docs/14, section 3.1). `bad`: invalid argument. */
  | { kind: 'ai'; action: 'on' | 'off' | 'delete' | 'bad'; analysis: AiAnalysisId | null }
  /** /claudin hide <code>: empty code when invalid. */
  | { kind: 'hide'; code: string }
  | { kind: 'period'; from: string; to: string; scope: ScopeWord }
  /** D40: the same scope in two periods (two months, two days, or four dates). */
  | { kind: 'compare'; a: DayRange; b: DayRange; scope: ScopeWord }
  | { kind: 'bad-compare' }
  | { kind: 'help' }
  | { kind: 'config' }
  | { kind: 'bad-period' };

/** Command hint: in English and the same in both languages. */
export const ARGUMENT_HINT = '[global|project] [period YYYY-MM-DD YYYY-MM-DD | compare <from> <to>] | anon | done <n> | ai on|off|delete | hide <code> | config | help';

const DAY = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;

export function parseArgs(raw: string): Command {
  const all = raw.trim().split(/\s+/).filter((w) => w.length > 0);
  const head = (all[0] ?? '').toLowerCase();
  const scope: ScopeWord = head === 'global' ? 'global' : head === 'project' ? 'project' : 'default';
  const words = scope === 'default' ? all : all.slice(1);
  const first = (words[0] ?? '').toLowerCase();
  if (first === '') return { kind: 'report', scope };
  if (scope !== 'default') return first === 'period' ? periodOf(words, scope) : first === 'compare' ? compareOf(words, scope) : first === 'anon' && words.length === 1 ? { kind: 'report', scope, anon: true } : { kind: 'help' };
  if (first === 'help') return { kind: 'help' };
  if (first === 'config') return { kind: 'config' };
  if (first === 'anon') return words.length === 1 ? { kind: 'report', scope, anon: true } : { kind: 'help' };
  if (first === 'done') {
    const target = (words[1] ?? '').toLowerCase();
    return words.length === 2 && /^([1-9][0-9]?|[a-z][a-z0-9-]{1,60})(?![\s\S])/.test(target) ? { kind: 'done', target } : { kind: 'done', target: '' };
  }
  if (first === 'period') return periodOf(words, scope);
  if (first === 'compare') return compareOf(words, scope);
  if (first === 'ai') return aiOf(words);
  if (first === 'hide') {
    const code = (words[1] ?? '').toUpperCase();
    return { kind: 'hide', code: words.length === 2 && /^H[1-9][0-9]{0,3}(?![\s\S])/.test(code) ? code : '' };
  }
  return { kind: 'help' };
}

function periodOf(words: string[], scope: ScopeWord): Command {
  const from = words[1] ?? '';
  const to = words[2] ?? '';
  if (!DAY.test(from) || !DAY.test(to) || words.length !== 3) return { kind: 'bad-period' };
  return { kind: 'period', from, to, scope };
}

function compareOf(words: string[], scope: ScopeWord): Command {
  const r = compareRanges(words.slice(1));
  return r ? { kind: 'compare', a: r.a, b: r.b, scope } : { kind: 'bad-compare' };
}

function aiOf(words: string[]): Command {
  const action = (words[1] ?? '').toLowerCase();
  const id = (words[2] ?? '').toLowerCase();
  if (words.length === 2 && (action === 'on' || action === 'off' || action === 'delete')) return { kind: 'ai', action, analysis: null };
  if (words.length === 3 && (action === 'on' || action === 'off') && isAiAnalysisId(id)) return { kind: 'ai', action, analysis: id };
  return { kind: 'ai', action: 'bad', analysis: null };
}
