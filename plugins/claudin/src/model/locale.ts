// Idiomas do ClaudIn (docs/14, seção 3.2). Os comandos não mudam com o idioma.

export type Locale = 'en' | 'pt-BR';

export const LOCALES: readonly Locale[] = ['en', 'pt-BR'];

/** Nome de cada idioma no próprio idioma: aparece igual nos dois catálogos. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', 'pt-BR': 'Português (Brasil)' };

export function isLocale(v: unknown): v is Locale {
  return v === 'en' || v === 'pt-BR';
}

/**
 * Sugestão a partir da configuração do Claude da pessoa: só a chave `language` é olhada,
 * e o valor não é guardado. "portug..." ou começo "pt" sugere pt-BR; o resto, inglês.
 */
export function suggestLocale(claudeSettings: unknown): Locale {
  if (!claudeSettings || typeof claudeSettings !== 'object') return 'en';
  const v = (claudeSettings as Record<string, unknown>)['language'];
  if (typeof v !== 'string') return 'en';
  const s = v.trim().toLowerCase();
  return s.includes('portug') || s.startsWith('pt') ? 'pt-BR' : 'en';
}
