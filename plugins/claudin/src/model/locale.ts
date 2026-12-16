// ClaudIn languages (docs/14, section 3.2). Commands do not change with the language.

export type Locale = 'en' | 'pt-BR';

export const LOCALES: readonly Locale[] = ['en', 'pt-BR'];

/** Name of each language in that language itself: it shows the same in both catalogs. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', 'pt-BR': 'Português (Brasil)' };

export function isLocale(v: unknown): v is Locale {
  return v === 'en' || v === 'pt-BR';
}

/**
 * Suggestion from the person's Claude settings: only the `language` key is looked at,
 * and the value is not kept. "portug..." or a "pt" start suggests pt-BR; anything else, English.
 */
export function suggestLocale(claudeSettings: unknown): Locale {
  if (!claudeSettings || typeof claudeSettings !== 'object') return 'en';
  const v = (claudeSettings as Record<string, unknown>)['language'];
  if (typeof v !== 'string') return 'en';
  const s = v.trim().toLowerCase();
  return s.includes('portug') || s.startsWith('pt') ? 'pt-BR' : 'en';
}
