// Números e datas por idioma, sem Intl (docs/14, seção 3.2): 1.234,5 e 14/12/2026 em pt-BR;
// 1,234.5 e 12/14/2026 em inglês. A moeda é sempre dólar (D13).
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

/** 1234567 → '1.234.567' (pt-BR) ou '1,234,567' (en). */
export function formatInt(n: number, locale: Locale = 'pt-BR'): string {
  const sign = n < 0 ? '-' : '';
  return sign + groupThousands(String(Math.round(Math.abs(n))), seps(locale).group);
}

/** 1234.5 → '1.234,50' (pt-BR) ou '1,234.50' (en). */
export function formatDecimal(n: number, digits: number, locale: Locale = 'pt-BR'): string {
  const s = seps(locale);
  const sign = n < 0 ? '-' : '';
  const fixed = Math.abs(n).toFixed(digits);
  const [i, d] = fixed.split('.');
  return sign + groupThousands(i ?? '0', s.group) + (digits > 0 ? s.decimal + (d ?? '') : '');
}

/** 12.3456 → 'US$ 12,35' (pt-BR) ou '$12.35' (en). */
export function formatUsd(n: number, locale: Locale = 'pt-BR'): string {
  return (locale === 'en' ? '$' : 'US$ ') + formatDecimal(n, 2, locale);
}

/** 70.14 → '70%'; com casas: '70,1%' (pt-BR) ou '70.1%' (en). */
export function formatPct(n: number, digits = 0, locale: Locale = 'pt-BR'): string {
  return formatDecimal(n, digits, locale) + '%';
}

/** '2026-12-14' → '14/12/2026' (pt-BR) ou '12/14/2026' (en). */
export function formatDay(day: string, locale: Locale = 'pt-BR'): string {
  const y = day.slice(0, 4);
  const m = day.slice(5, 7);
  const d = day.slice(8, 10);
  return locale === 'en' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

/** '2026-12-14' → '14/12' (pt-BR) ou '12/14' (en). */
export function formatShortDay(day: string, locale: Locale = 'pt-BR'): string {
  return formatDay(day, locale).slice(0, 5);
}

/** Preenche {chave} com valores. Chave sem valor fica como está, para o teste pegar. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
