// Bridge to the core message catalog (docs/09, section 9.1; docs/14): one text source for the summary and for the page.
// No screen text is written here: everything comes from `messages/en.ts` and `messages/pt-BR.ts`.
import { messagesFor } from '../../plugins/claudin/src/report/messages/index';
import type { Messages, MessageId } from '../../plugins/claudin/src/report/messages/index';
import type { Locale } from '../../plugins/claudin/src/model/locale';
import { fill, formatDay, formatInt, formatPct, formatShortDay, formatTokens, formatUsd } from '../../plugins/claudin/src/util/format';
import { formatValues, headlineText } from '../../plugins/claudin/src/report/text';
import type { Headline } from '../../plugins/claudin/src/scale/ratings';

export interface Texts {
  M: Messages;
  L: Locale;
  /** Catalog text, with values already formatted. */
  t: (id: MessageId, values?: Record<string, string | number>) => string;
  headline: (h: Headline) => string;
  int: (n: number) => string;
  pct: (n: number) => string;
  usd: (n: number) => string;
  tokens: (n: number) => string;
  day: (d: string) => string;
  shortDay: (d: string) => string;
}

export function textsFor(locale: Locale): Texts {
  const M = messagesFor(locale);
  return {
    M,
    L: locale,
    t: (id, values) => (values ? fill(M[id], formatValues(values, locale)) : M[id]),
    headline: (h) => headlineText(M, locale, h),
    int: (n) => formatInt(n, locale),
    pct: (n) => formatPct(n, 0, locale),
    usd: (n) => formatUsd(n, locale),
    tokens: (n) => formatTokens(n, locale),
    day: (d) => formatDay(d, locale),
    shortDay: (d) => formatShortDay(d, locale),
  };
}

export type { MessageId };
