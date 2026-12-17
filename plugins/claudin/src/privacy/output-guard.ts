// Last barrier before any output (docs/07, section 5.2): walks the bundle and fails if it finds
// text shaped like a secret, text that is too long or a line break in a name field.
import { findSecrets } from '../project/secrets';
import type { AiAnalysis, AiBundle } from '../ai/types';
import { TEXT_LIMITS } from '../ai/validate';

export class OutputGuardError extends Error {
  readonly reason: 'secret' | 'too-long' | 'newline';
  constructor(reason: 'secret' | 'too-long' | 'newline') {
    super(`saída recusada: ${reason}`);
    this.reason = reason;
    this.name = 'OutputGuardError';
  }
}

/** Limits per field name; all other texts, up to MAX_TEXT. */
const NAME_FIELDS = new Set(['name', 'program', 'model', 'id', 'kind', 'type', 'day', 'date']);
const MAX_NAME = 120;
const MAX_TEXT = 600;
/** Fields that may be long on purpose: the text of an AI analysis (`docs/12`, section 5; `TEXT_LIMITS.week`). */
// `copyText` (I8): every rule joined in one sentence to paste (D39); with 600 the block left once there were 4 rules.
export const COPY_TEXT_MAX = 4000;
const LONG_FIELDS: ReadonlyMap<string, number> = new Map([['body', TEXT_LIMITS.week], ['copyText', COPY_TEXT_MAX]]);

export function checkOutput(value: unknown): void {
  const walk = (v: unknown, key: string): void => {
    if (typeof v === 'string') {
      if (NAME_FIELDS.has(key)) {
        if (/[\r\n\u2028\u2029]/.test(v)) throw new OutputGuardError('newline');
        if (v.length > MAX_NAME) throw new OutputGuardError('too-long');
      }
      if (v.length > (LONG_FIELDS.get(key) ?? MAX_TEXT)) throw new OutputGuardError('too-long');
      if (v.length >= 16 && findSecrets(v, null).some((f) => f.likely)) throw new OutputGuardError('secret');
      return;
    }
    if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
    if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(value, '');
  // Object keys also end up in the file (for example, program names as keys).
  const keys = (v: unknown): void => {
    if (Array.isArray(v)) { for (const x of v) keys(x); return; }
    if (typeof v !== 'object' || v === null) return;
    for (const [k, x] of Object.entries(v)) {
      if (k.length > MAX_NAME || /[\r\n]/.test(k)) throw new OutputGuardError(k.length > MAX_NAME ? 'too-long' : 'newline');
      if (k.length >= 16 && findSecrets(k, null).some((f) => f.likely)) throw new OutputGuardError('secret');
      keys(x);
    }
  };
  keys(value);
}

/**
 * The same barrier, piece by piece, on the AI bundle: what does not pass is dropped alone, without taking the rest with it.
 * `dropped` carries only the analysis code and the reason (never the text), for errors.log.
 */
export function guardAiBundle(ai: AiBundle): { ai: AiBundle; dropped: string[] } {
  const dropped: string[] = [];
  const reasonOf = (v: unknown): string | null => {
    try {
      checkOutput(v);
      return null;
    } catch (e) {
      if (e instanceof OutputGuardError) return e.reason;
      throw e;
    }
  };
  const analyses = ai.analyses.map((a): AiAnalysis => {
    const r = reasonOf(a);
    if (r === null) return a;
    dropped.push(`${a.id} ${r}`);
    return { ...a, state: 'no-finding', headline: null, body: null, items: [], copyText: null, values: {} };
  });
  const topicTrend = ai.topicTrend.filter((t) => {
    const r = reasonOf(t);
    if (r !== null) dropped.push(`trend ${r}`);
    return r === null;
  });
  const rc = reasonOf(ai.codes);
  if (rc !== null) dropped.push(`codes ${rc}`);
  return { ai: { ...ai, analyses, topicTrend, codes: rc === null ? ai.codes : {} }, dropped };
}
