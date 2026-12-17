// Numbers and dates per language, without Intl (docs/14, section 3.2): 1.234,5 and 14/12/2026 in pt-BR;
// 1,234.5 and 12/14/2026 in English. Dollars only for pay-as-you-go; people on a plan see tokens (D34).
import type { Locale } from '../model/locale';

function seps(locale: Locale): { group: string; decimal: string } {
  return locale === 'en' ? { group: ',', decimal: '.' } : { group: '.', decimal: ',' };
}

function groupThousands(intPart: string, sep: string): string {
  let out = '';
  for (let i = 0; i < intPart.length; i++) {
    const fromEnd = intPart.length - i;
    out += intPart[i];
    if (fromEnd > 1 && fromEnd % 3 === 1) out += sep;
  }
  return out;
}

/** 1234567 → '1.234.567' (pt-BR) or '1,234,567' (en). */
export function formatInt(n: number, locale: Locale = 'pt-BR'): string {
  const sign = n < 0 ? '-' : '';
  return sign + groupThousands(String(Math.round(Math.abs(n))), seps(locale).group);
}

/** 1234.5 → '1.234,50' (pt-BR) or '1,234.50' (en). */
export function formatDecimal(n: number, digits: number, locale: Locale = 'pt-BR'): string {
  const s = seps(locale);
  const sign = n < 0 ? '-' : '';
  const fixed = Math.abs(n).toFixed(digits);
  const [i, d] = fixed.split('.');
  return sign + groupThousands(i ?? '0', s.group) + (digits > 0 ? s.decimal + (d ?? '') : '');
}

/** 12.3456 → 'US$ 12,35' (pt-BR) or '$12.35' (en). */
export function formatUsd(n: number, locale: Locale = 'pt-BR'): string {
  return (locale === 'en' ? '$' : 'US$ ') + formatDecimal(n, 2, locale);
}

/**
 * Tokens always with the unit (D34; docs/04, section 0.1). pt-BR: '850 tokens', '366 mil tokens', '3,2 milhões de tokens',
 * '1 milhão de tokens', '1,4 bilhão de tokens'. en: '850 tokens', '366K tokens', '3.2M tokens', '1.4B tokens'.
 */
export function formatTokens(n: number, locale: Locale = 'pt-BR'): string {
  const v = Math.max(0, Math.round(n));
  const one = (x: number) => (x >= 100 ? formatInt(x, locale) : trim1(x, locale));
  if (v < 1000) return `${formatInt(v, locale)} tokens`;
  if (v < 999_500) return locale === 'en' ? `${formatInt(v / 1000, locale)}K tokens` : `${formatInt(v / 1000, locale)} mil tokens`;
  if (v < 999_950_000) {
    const m = Math.round(v / 100_000) / 10;
    if (locale === 'en') return `${one(m)}M tokens`;
    return m < 2 ? `${one(m)} milhão de tokens` : `${one(m)} milhões de tokens`;
  }
  const b = Math.round(v / 100_000_000) / 10;
  if (locale === 'en') return `${one(b)}B tokens`;
  return b < 2 ? `${one(b)} bilhão de tokens` : `${one(b)} bilhões de tokens`;
}

/** 3.0 → '3'; 3.2 → '3,2' (pt-BR) or '3.2' (en). */
function trim1(x: number, locale: Locale): string {
  return Number.isInteger(x) ? formatInt(x, locale) : formatDecimal(x, 1, locale);
}

/** 70.14 → '70%'; with decimals: '70,1%' (pt-BR) or '70.1%' (en). */
export function formatPct(n: number, digits = 0, locale: Locale = 'pt-BR'): string {
  return formatDecimal(n, digits, locale) + '%';
}

/** '2026-12-14' → '14/12/2026' (pt-BR) or '12/14/2026' (en). */
export function formatDay(day: string, locale: Locale = 'pt-BR'): string {
  const y = day.slice(0, 4);
  const m = day.slice(5, 7);
  const d = day.slice(8, 10);
  return locale === 'en' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

/** '2026-12-14' → '14/12' (pt-BR) or '12/14' (en). */
export function formatShortDay(day: string, locale: Locale = 'pt-BR'): string {
  return formatDay(day, locale).slice(0, 5);
}

/** Fills {key} with values. A key with no value stays as it is, so the test catches it. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

/** '2026-12-18T14' (local hour) → '18/12, 14h' (pt-BR) or '12/18, 2 PM' (en). */
export function formatWhen(stamp: string, locale: Locale = 'pt-BR'): string {
  const day = formatShortDay(stamp.slice(0, 10), locale);
  const h = Number(stamp.slice(11, 13));
  // With minutes ('…T14:32'): '17/12, 14h32' / 'Dec 17, 2:32 PM'.
  const m = stamp.length >= 16 ? stamp.slice(14, 16) : null;
  if (locale === 'en') return `${day}, ${h % 12 === 0 ? 12 : h % 12}${m ? `:${m}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
  return `${day}, ${h}h${m ?? ''}`;
}
