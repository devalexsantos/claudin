// I1 · Reading of the week (docs/12, section 6.1). The input is JSON built by the program, with no conversation text.
import type { Locale } from '../../model/locale';
import { languageName } from './language';

export const WEEK_SYSTEM = `Você escreve resumos curtos e neutros de números de trabalho.
Responda só com JSON válido, sem nenhum texto antes ou depois.`;

export function weekStatic(locale: Locale): string {
  return `Você vai receber, em JSON, o resumo de uma semana de trabalho de uma pessoa que constrói um
produto com ajuda de IA. Ela não é programadora.

Escreva a "leitura da semana": de 3 a 5 frases curtas, em ${languageName(locale)}, como um colega
atento explicaria.

Regras:
- Use SOMENTE os fatos e os números do JSON. Não acrescente número nenhum.
- Não explique causas. Diga o que aconteceu, não por quê.
- Não use as palavras: cache, contexto, commit, subagente, MCP, prompt.
- Se "forma_de_pagar" for "plano", não fale em dinheiro nem em dólar: a pessoa paga um plano
  fixo. Fale da parte do limite e do volume em tokens, sempre com a palavra "tokens".
- Não dê conselho novo. Se quiser indicar um próximo passo, cite pelo nome uma das ações de
  "acoes".
- Sem elogio, sem bronca, sem exclamação.

Responda só com JSON: {"leitura": "...", "destaque": "uma frase de até 20 palavras"}`;
}

export const WEEK_RETRY_SUFFIX = '\n\nUse só números que estão no JSON. Responda só com o JSON pedido.';
export const WEEK_MAX_TOKENS = 600;
export const WEEK_TIMEOUT_MS = 45_000;
