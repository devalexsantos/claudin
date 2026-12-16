import type { Locale } from '../../model/locale';

/** Name of the output language, inside the instructions (which are written in Portuguese). */
export function languageName(locale: Locale): string {
  return locale === 'en' ? 'inglês' : 'português do Brasil';
}
