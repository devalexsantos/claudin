// Fornecedor de teste (docs/10, seção 6). Responde aqui mesmo, sem rede, e simula todas as respostas.
// NUNCA vai na versão publicada (Marco 12): com ele, a chave de teste liberaria o produto para qualquer um.
import type { HttpRequest, HttpResponse, LicenseFile, LicenseProvider, ProviderAnswer } from '../types';

/** Chave de teste que ativa. */
export const STUB_TEST_KEY = 'CLAUDIN-TESTE-0000';
/** O produto que o fornecedor de teste diz vender. Igual a PRODUCT_ID, exceto na chave de outro produto. */
const STUB_PRODUCT = 'claudin';
const HOST = 'licenca.claudin.invalid';
const STUB_LIMIT = 3;

/** Chaves de teste e o que cada uma responde. Qualquer outra: chave não reconhecida. */
const SIMULATED: Record<string, string> = {
  [STUB_TEST_KEY]: 'valid',
  'CLAUDIN-TESTE-CANCELADA': 'revoked',
  'CLAUDIN-TESTE-OUTRO': 'wrong-product',
  'CLAUDIN-TESTE-LIMITE': 'limit-reached',
  'CLAUDIN-TESTE-SEM-REDE': 'unreachable',
};

function post(path: string, fields: { license_key: string; instance_id: string; product_id: string }): HttpRequest {
  return { url: `https://${HOST}/${path}`, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) };
}

function answerLocally(req: HttpRequest): HttpResponse {
  let key = '';
  try {
    const body = JSON.parse(req.body ?? '{}') as { license_key?: unknown };
    key = typeof body.license_key === 'string' ? body.license_key : '';
  } catch {
    return { status: 400, text: '{}' };
  }
  const outcome = SIMULATED[key] ?? 'not-found';
  if (outcome === 'unreachable') return null;
  if (outcome === 'not-found') return { status: 404, text: JSON.stringify({ status: 'not-found' }) };
  if (outcome === 'revoked') return { status: 200, text: JSON.stringify({ status: 'revoked', product_id: STUB_PRODUCT }) };
  if (outcome === 'limit-reached') return { status: 409, text: JSON.stringify({ status: 'limit-reached', product_id: STUB_PRODUCT, activations_limit: STUB_LIMIT }) };
  const product = outcome === 'wrong-product' ? 'outro-produto' : STUB_PRODUCT;
  const deactivating = req.url.endsWith('/deactivate');
  return { status: 200, text: JSON.stringify({ status: deactivating ? 'deactivated' : 'valid', product_id: product, activation_id: 'teste-ativacao-1', activations_used: deactivating ? 0 : 1, activations_limit: STUB_LIMIT }) };
}

/** Interpreta a resposta do fornecedor de teste. O produto é sempre conferido (docs/10, seção 6). */
export function parseStubAnswer(res: HttpResponse, productId: string): ProviderAnswer {
  if (res === null || res.status >= 500) return { kind: 'unreachable' };
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(res.text) as unknown;
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { kind: 'unreachable' };
    body = parsed as Record<string, unknown>;
  } catch {
    return { kind: 'unreachable' };
  }
  const status = body['status'];
  if (status === 'not-found') return { kind: 'not-found' };
  if (body['product_id'] !== productId) return { kind: 'wrong-product' };
  if (status === 'revoked') return { kind: 'revoked' };
  if (status === 'limit-reached') {
    const limit = body['activations_limit'];
    return { kind: 'limit-reached', activationsLimit: typeof limit === 'number' && Number.isInteger(limit) && limit > 0 ? limit : STUB_LIMIT };
  }
  if (status === 'valid' || status === 'deactivated') {
    const id = body['activation_id'];
    const used = body['activations_used'];
    const limit = body['activations_limit'];
    return {
      kind: 'valid',
      activationId: typeof id === 'string' && id.length <= 200 ? id : null,
      activationsUsed: typeof used === 'number' ? used : null,
      activationsLimit: typeof limit === 'number' ? limit : null,
    };
  }
  return { kind: 'unreachable' };
}

const fieldsOf = (file: LicenseFile) => ({ license_key: file.key, instance_id: file.instanceId, product_id: STUB_PRODUCT });

export const STUB_PROVIDER: LicenseProvider = {
  id: 'stub',
  host: HOST,
  local: answerLocally,
  buildActivate: (key, instanceId) => post('activate', { license_key: key, instance_id: instanceId, product_id: STUB_PRODUCT }),
  parseActivate: (res) => parseStubAnswer(res, STUB_PRODUCT),
  buildValidate: (file) => post('validate', fieldsOf(file)),
  parseValidate: (res) => parseStubAnswer(res, STUB_PRODUCT),
  buildDeactivate: (file) => post('deactivate', fieldsOf(file)),
  parseDeactivate: (res) => parseStubAnswer(res, STUB_PRODUCT),
};
