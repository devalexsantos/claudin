import type { Locale } from '../../model/locale';

/** Nome do idioma de saída, dentro das instruções (que são escritas em português). */
export function languageName(locale: Locale): string {
  return locale === 'en' ? 'inglês' : 'português do Brasil';
}
