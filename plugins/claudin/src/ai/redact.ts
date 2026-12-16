// Cleaning before sending to the model (docs/12, section 4.3), in this order: secrets, e-mails and long numbers,
// addresses with only the domain, control characters.
import { SECRET_PATTERNS } from '../project/secrets';

export interface RedactLabels { secret: string; email: string; number: string }

/** Before the `@`: letters, digits and `._%+-`. After: the domain, with a dot and an ending of 2 letters or more. */
const EMAIL_LOCAL = /[A-Za-z0-9._%+-]/;
const EMAIL_DOMAIN = /[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/y;

/**
 * E-mails, searched from each `@`. Same result as the expression
 * `[A-Za-z0-9._%+-]+@domain` (the leftmost start), but in linear time: the expression restarted from each letter
 * of a long text without `@`, and a 50,000-character paste took about 2 seconds.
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
/** A run of digits with dots, dashes, slashes or spaces in the middle (CPF, phone, card). */
const DIGITS = /\d(?:[\d.\-/ ]*\d)?/g;
const URL = /\bhttps?:\/\/([A-Za-z0-9.-]+)(?::\d+)?[^\s"'<>)\]]*/g;
/** C0 except tab and line break, DEL, C1 and the line and paragraph separators. */
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u2028\u2029]/g;

export function redact(text: string, labels: RedactLabels): string {
  let out = text.replace(/\r\n?/g, '\n');
  // Without the patterns' word boundary: here, cleaning too much is better than letting through a key stuck to other text.
  for (const p of SECRET_PATTERNS) out = out.replace(new RegExp(p.re.source.split('\\b').join(''), 'g'), labels.secret);
  out = redactEmails(out, labels.email);
  out = out.replace(DIGITS, (m) => (m.replace(/\D/g, '').length >= 9 ? labels.number : m));
  out = out.replace(URL, (_m, host: string) => `https://${host}`);
  return out.replace(CONTROL, '');
}
