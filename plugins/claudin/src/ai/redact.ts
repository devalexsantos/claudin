// Limpeza antes de enviar ao modelo (docs/12, seção 4.3), nesta ordem: segredos, e-mails e números longos,
// endereços só com o domínio, caracteres de controle.
import { SECRET_PATTERNS } from '../project/secrets';

export interface RedactLabels { secret: string; email: string; number: string }

/** Antes do `@`: letras, dígitos e `._%+-`. Depois: o domínio, com ponto e final de 2 letras ou mais. */
const EMAIL_LOCAL = /[A-Za-z0-9._%+-]/;
const EMAIL_DOMAIN = /[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/y;

/**
 * E-mails, procurados a partir de cada `@`. Mesmo resultado da expressão
 * `[A-Za-z0-9._%+-]+@domínio` (o começo mais à esquerda), mas em tempo linear: a expressão recomeçava de cada letra
 * de um texto longo sem `@`, e uma colagem de 50 mil caracteres levava cerca de 2 segundos.
 */
function redactEmails(text: string, label: string): string {
  let out = '';
  let from = 0;
  let at = text.indexOf('@');
  while (at >= 0) {
    let start = at;
    while (start > from && EMAIL_LOCAL.test(text[start - 1] as string)) start -= 1;
    EMAIL_DOMAIN.lastIndex = at + 1;
    const domain = start < at ? EMAIL_DOMAIN.exec(text) : null;
    if (domain) {
      out += text.slice(from, start) + label;
      from = at + 1 + domain[0].length;
    }
    at = text.indexOf('@', Math.max(at + 1, from));
  }
  return out + text.slice(from);
}
/** Sequência de dígitos com pontos, traços, barras ou espaços no meio (CPF, telefone, cartão). */
const DIGITS = /\d(?:[\d.\-/ ]*\d)?/g;
const URL = /\bhttps?:\/\/([A-Za-z0-9.-]+)(?::\d+)?[^\s"'<>)\]]*/g;
/** C0 menos tab e quebra de linha, DEL, C1 e os separadores de linha e parágrafo. */
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u2028\u2029]/g;

export function redact(text: string, labels: RedactLabels): string {
  let out = text.replace(/\r\n?/g, '\n');
  // Sem o limite de palavra dos padrões: aqui, limpar demais é melhor que deixar passar uma chave colada a outro texto.
  for (const p of SECRET_PATTERNS) out = out.replace(new RegExp(p.re.source.split('\\b').join(''), 'g'), labels.secret);
  out = redactEmails(out, labels.email);
  out = out.replace(DIGITS, (m) => (m.replace(/\D/g, '').length >= 9 ? labels.number : m));
  out = out.replace(URL, (_m, host: string) => `https://${host}`);
  return out.replace(CONTROL, '');
}
