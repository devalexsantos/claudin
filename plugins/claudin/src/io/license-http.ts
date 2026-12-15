// O único arquivo do produto que fala com a rede (docs/10, seção 1; docs/08, seção 7).
// Só https, só para o endereço do fornecedor da licença, sem seguir redirecionamento, com 10 segundos de limite.
// Erro de rede, tempo esgotado, redirecionamento e código 5xx viram "sem resposta" (null): nunca rebaixam a licença.
import type { Host } from '../host/types';
import type { HttpRequest, HttpResponse, LicenseProvider } from '../license/types';

export const LICENSE_TIMEOUT_MS = 10_000;

export class ForbiddenAddressError extends Error {
  constructor() {
    super('license-address-refused');
    this.name = 'ForbiddenAddressError';
  }
}

/** O endereço é `https://` + o endereço do fornecedor, seguido de `/`, sem usuário, senha nem porta. */
export function isAllowedLicenseUrl(url: string, host: string): boolean {
  if (!/^[a-z0-9.-]+(?![\s\S])/.test(host)) return false;
  return url.startsWith(`https://${host}/`) && !/[\s\\]/.test(url);
}

export async function sendLicenseRequest($: Host, provider: LicenseProvider, req: HttpRequest): Promise<HttpResponse> {
  if (!isAllowedLicenseUrl(req.url, provider.host)) throw new ForbiddenAddressError();
  if (provider.local) return provider.local(req);
  try {
    const res = await $.http.fetch(req.url, {
      method: req.method,
      headers: req.headers,
      ...(req.body !== null ? { body: req.body } : {}),
      timeoutMs: LICENSE_TIMEOUT_MS,
      redirect: 'manual',
    });
    if (res.status >= 500 || (res.status >= 300 && res.status < 400)) return null;
    return { status: res.status, text: res.text };
  } catch {
    return null;
  }
}
