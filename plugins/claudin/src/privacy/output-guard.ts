// Última barreira antes de qualquer saída (docs/07, seção 5.2): percorre o pacote e falha se achar
// texto com forma de segredo, texto longo demais ou quebra de linha em campo de nome.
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

/** Limites por nome de campo; os demais textos, até MAX_TEXT. */
const NAME_FIELDS = new Set(['name', 'program', 'model', 'id', 'kind', 'type', 'day', 'date']);
const MAX_NAME = 120;
const MAX_TEXT = 600;
/** Campos que podem ser longos de propósito: o texto de uma análise da IA (`docs/12`, seção 5; `TEXT_LIMITS.week`). */
const LONG_FIELDS: ReadonlyMap<string, number> = new Map([['body', TEXT_LIMITS.week]]);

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
  // Chaves de objeto também saem no arquivo (por exemplo, nomes de programa como chave).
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
 * A mesma barreira, peça por peça, no pacote da IA: o que não passa sai sozinho, sem levar o resto junto.
 * `dropped` traz só o código da análise e o motivo (nunca o texto), para o errors.log.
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
