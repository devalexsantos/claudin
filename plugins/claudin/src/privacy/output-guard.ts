// Última barreira antes de qualquer saída (docs/07, seção 5.2): percorre o pacote e falha se achar
// texto com forma de segredo, texto longo demais ou quebra de linha em campo de nome.
import { findSecrets } from '../project/secrets';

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

export function checkOutput(value: unknown): void {
  const walk = (v: unknown, key: string): void => {
    if (typeof v === 'string') {
      if (NAME_FIELDS.has(key)) {
        if (/[\r\n\u2028\u2029]/.test(v)) throw new OutputGuardError('newline');
        if (v.length > MAX_NAME) throw new OutputGuardError('too-long');
      }
      if (v.length > MAX_TEXT) throw new OutputGuardError('too-long');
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
