// Contrato da licença (docs/10, seção 6). Puro: quem fala com a rede é io/license-http.ts.

export interface LicenseFile {
  schemaVersion: 1;
  /** Id do fornecedor: 'stub' (de teste), o da plataforma escolhida (D6) ou 'signed'. */
  provider: string;
  key: string;
  /** UUID aleatório gerado nesta máquina na ativação. Nunca derivado de nome de máquina, usuário ou disco. */
  instanceId: string;
  /** O que o fornecedor devolveu, se devolveu. */
  activationId: string | null;
  activatedAt: string;
  /** Última tentativa de conferir com o fornecedor, com ou sem resposta: limita a revalidação a uma a cada 30 dias. */
  lastValidatedAt: string;
  lastAnswer: 'valid' | 'revoked' | 'unknown';
}

export type LicenseStateName = 'none' | 'active' | 'grace' | 'invalid';

export interface LicenseState {
  /** true em 'active' e 'grace'. Falso: o comando não lê nem gera nada. */
  isLicensed: boolean;
  state: LicenseStateName;
  /** true quando passou o intervalo de revalidação. */
  shouldRevalidate: boolean;
  maskedKey: string | null;
}

export interface HttpRequest {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body: string | null;
}

/** null quando não houve resposta (sem conexão, tempo esgotado, erro do servidor). */
export type HttpResponse = { status: number; text: string } | null;

export type ProviderAnswer =
  | { kind: 'valid'; activationId: string | null; activationsUsed: number | null; activationsLimit: number | null }
  | { kind: 'revoked' }
  | { kind: 'not-found' }
  | { kind: 'wrong-product' }
  | { kind: 'limit-reached'; activationsLimit: number }
  | { kind: 'unreachable' };

/** O que um fornecedor precisa saber fazer. Só monta o pedido e interpreta a resposta. */
export interface LicenseProvider {
  id: string;
  /** Único endereço de rede permitido para este fornecedor. */
  host: string;
  /**
   * Só o fornecedor de teste: responde aqui mesmo, sem rede. O fornecedor de verdade não tem isto,
   * e o pedido passa por io/license-http.ts.
   */
  local?: (req: HttpRequest) => HttpResponse;
  buildActivate(key: string, instanceId: string): HttpRequest;
  parseActivate(res: HttpResponse): ProviderAnswer;
  buildValidate(file: LicenseFile): HttpRequest;
  parseValidate(res: HttpResponse): ProviderAnswer;
  buildDeactivate(file: LicenseFile): HttpRequest;
  parseDeactivate(res: HttpResponse): ProviderAnswer;
}
