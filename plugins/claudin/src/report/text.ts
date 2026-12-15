// Monta o texto das frases e das ações a partir do catálogo (docs/05, seções 3 e 5.5).
// Nenhuma frase é colada em pedaços no código: o catálogo recebe os valores e devolve o texto pronto.
import type { Locale } from '../model/locale';
import type { Headline, Values } from '../scale/ratings';
import type { SelectedAction } from '../scale/actions/select';
import { fill, formatDay, formatDecimal, formatInt, formatTokens, formatUsd, formatWhen } from '../util/format';
import type { Messages, MessageId } from './messages/index';

/** Chaves cujo valor é dinheiro. */
const MONEY = new Set(['usd', 'usdPerDay', 'usdMonth', 'long', 'pause', 'helpers', 'rest', 'reread', 'new']);

/** Chaves cujo valor é contagem de tokens: sempre escritas com a unidade (D34). */
function isTokens(k: string): boolean {
  return k === 'tokens' || k.endsWith('Tokens') || k === 'tokensPerDay';
}

export function formatValues(values: Values, locale: Locale): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (typeof v === 'string') out[k] = k === 'when' && /^\d{4}-\d{2}-\d{2}T\d{2}$/.test(v) ? formatWhen(v, locale) : k === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDay(v, locale) : v;
    else if (isTokens(k)) out[k] = formatTokens(v, locale);
    else if (MONEY.has(k)) out[k] = formatUsd(v, locale);
    else if (k.toLowerCase().endsWith('pct')) out[k] = Number.isInteger(v) ? formatInt(v, locale) : formatDecimal(v, 1, locale);
    else out[k] = Number.isInteger(v) ? formatInt(v, locale) : formatDecimal(v, 1, locale);
  }
  return out;
}

/** Versão no singular (`<id>.one`) quando a contagem principal é 1 e o catálogo tem essa versão. */
function idFor(M: Messages, id: string, values: Values): MessageId {
  const main = values['count'] ?? values['sessions'] ?? values['days'];
  const one = `${id}.one`;
  if (main === 1 && one in M) return one as MessageId;
  if (!(id in M)) throw new Error(`frase sem texto no catálogo: ${id}`);
  return id as MessageId;
}

export function headlineText(M: Messages, locale: Locale, h: Headline): string {
  return fill(M[idFor(M, h.id, h.values)], formatValues(h.values, locale));
}

export function actionTitle(M: Messages, id: string): string {
  return M[`action.${id}.title` as MessageId];
}

/** Os cinco blocos de uma ação, como texto corrido (dourado do docs/07, seção 4, e página provisória). */
export function actionText(M: Messages, locale: Locale, a: SelectedAction, markedOn: string | null = null): string {
  const v = formatValues(a.values, locale);
  const key = (part: string) => M[`action.${a.id}.${part}` as MessageId];
  const gain = a.gain ? fill(M[`action.gain.${a.gain.kind}` as MessageId], formatValues({ pct: a.gain.pct }, locale)) : M['action.gain.none'];
  const header = a.following ? fill(M['action.headerFollowing'], { title: key('title') }) : fill(M['action.header'], { n: a.n, title: key('title') });
  const mark = a.following && markedOn ? fill(M['action.markDoneFollowing'], { date: formatDay(markedOn, locale) }) : fill(M['action.markDone'], { n: a.n });
  return [
    header,
    `${M[`action.risk.${a.risk}` as MessageId]} · ${gain}`,
    '',
    M['action.block.found'],
    fill(typeof a.values['variant'] === 'string' ? key(`found.${a.values['variant']}`) : key('found'), v),
    '',
    M['action.block.why'],
    key('why'),
    '',
    M['action.block.steps'],
    key('steps'),
    '',
    M['action.block.undo'],
    key('undo'),
    '',
    M['action.block.check'],
    mark,
    key('check'),
  ].join('\n');
}
