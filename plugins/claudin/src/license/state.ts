// Estado da licença a partir do arquivo e do relógio (docs/10, seção 6). Tudo puro.
// Falha de rede nunca rebaixa: só uma resposta explícita do fornecedor tira a licença.
import type { LicenseFile, LicenseState, ProviderAnswer } from './types';

/** Revalidação: no máximo uma vez a cada 30 dias. */
export const REVALIDATE_MS = 30 * 24 * 60 * 60 * 1000;

/** A chave aceita antes de qualquer pedido: texto visível, sem espaço, de 4 a 200 caracteres. */
const KEY_SHAPE = /^[\x21-\x7e]{4,200}(?![\s\S])/;

export function cleanKey(raw: string): string | null {
  const key = raw.trim();
  return KEY_SHAPE.test(key) ? key : null;
}

/** `XXXX…1234`: só os quatro últimos caracteres aparecem. */
export function maskKey(key: string): string {
  return `XXXX…${key.slice(-4)}`;
}

function isIso(v: unknown): v is string {
  return typeof v === 'string' && Number.isFinite(Date.parse(v));
}

/** Confere o arquivo campo a campo. Qualquer coisa fora do contrato vale como ausente, sem erro. */
export function parseLicenseFile(raw: unknown): LicenseFile | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r['schemaVersion'] !== 1) return null;
  const provider = r['provider'];
  const key = r['key'];
  const instanceId = r['instanceId'];
  const activationId = r['activationId'];
  const lastAnswer = r['lastAnswer'];
  if (typeof provider !== 'string' || provider.length === 0) return null;
  if (typeof key !== 'string' || cleanKey(key) !== key) return null;
  if (typeof instanceId !== 'string' || instanceId.length === 0) return null;
  if (activationId !== null && typeof activationId !== 'string') return null;
  if (!isIso(r['activatedAt']) || !isIso(r['lastValidatedAt'])) return null;
  if (lastAnswer !== 'valid' && lastAnswer !== 'revoked' && lastAnswer !== 'unknown') return null;
  return { schemaVersion: 1, provider, key, instanceId, activationId, activatedAt: r['activatedAt'], lastValidatedAt: r['lastValidatedAt'], lastAnswer };
}

/**
 * Estado a partir do arquivo. Arquivo de outro fornecedor (por exemplo, uma ativação de teste numa versão
 * que já não traz o fornecedor de teste) vale como ausente.
 */
export function licenseState(file: LicenseFile | null, now: number, providerId: string): LicenseState {
  if (!file || file.provider !== providerId) return { isLicensed: false, state: 'none', shouldRevalidate: false, maskedKey: null };
  const maskedKey = maskKey(file.key);
  if (file.lastAnswer === 'revoked') return { isLicensed: false, state: 'invalid', shouldRevalidate: false, maskedKey };
  const last = Date.parse(file.lastValidatedAt);
  return {
    isLicensed: true,
    state: file.lastAnswer === 'valid' ? 'active' : 'grace',
    shouldRevalidate: now - last >= REVALIDATE_MS || last > now + REVALIDATE_MS,
    maskedKey,
  };
}

/** Arquivo novo depois de uma ativação aceita. */
export function activatedFile(providerId: string, key: string, instanceId: string, answer: Extract<ProviderAnswer, { kind: 'valid' }>, now: number): LicenseFile {
  const at = new Date(now).toISOString();
  return { schemaVersion: 1, provider: providerId, key, instanceId, activationId: answer.activationId, activatedAt: at, lastValidatedAt: at, lastAnswer: 'valid' };
}

/**
 * Arquivo depois de uma revalidação. Só `revoked`, `not-found` e `wrong-product` rebaixam;
 * sem conexão (ou resposta que não se entende) vira `grace`, sem prazo.
 */
export function revalidatedFile(file: LicenseFile, answer: ProviderAnswer, now: number): LicenseFile {
  const at = new Date(now).toISOString();
  if (answer.kind === 'valid') return { ...file, lastValidatedAt: at, lastAnswer: 'valid', activationId: answer.activationId ?? file.activationId };
  if (answer.kind === 'revoked' || answer.kind === 'not-found' || answer.kind === 'wrong-product') return { ...file, lastValidatedAt: at, lastAnswer: 'revoked' };
  return { ...file, lastValidatedAt: at, lastAnswer: 'unknown' };
}

/**
 * O campo do painel não tem modo de senha: ele mostra `*` e o mod guarda a chave (Marco 0, Q34).
 * Recebe o que o campo tem agora e devolve a chave de verdade.
 */
export function typedSecret(current: string, typed: string): string {
  const masked = '*'.repeat(current.length);
  if (typed.startsWith(masked)) return current + typed.slice(masked.length);
  if (/^[*]*(?![\s\S])/.test(typed)) return current.slice(0, typed.length);
  return typed.replace(/^[*]+/, '');
}
