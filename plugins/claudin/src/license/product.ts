// Identificadores públicos do produto (docs/10, seção 1, regras 2 e 4). Nenhum segredo de venda entra aqui.
import type { LicenseProvider } from './types';
import { STUB_PROVIDER } from './providers/stub';

/** Identificador público do produto, conferido em toda resposta do fornecedor. */
export const PRODUCT_ID = 'claudin';

/**
 * Página de compra. Vazia até o dono escolher a plataforma (D6): a mensagem "Sem licença" sai sem o endereço.
 */
export const PURCHASE_URL = '';

/**
 * Fornecedor em uso. Até a decisão D6, o de teste. **O de teste nunca vai na versão publicada** (Marco 12):
 * sem isso, a chave de teste liberaria o produto para qualquer um.
 */
export const LICENSE_PROVIDER: LicenseProvider = STUB_PROVIDER;
