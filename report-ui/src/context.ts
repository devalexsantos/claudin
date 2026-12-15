// Contexto da página: textos no idioma do relatório.
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Texts } from './i18n';

export const TextsContext = createContext<Texts | null>(null);

export function useTexts(): Texts {
  const t = useContext(TextsContext);
  if (!t) throw new Error('textos ausentes');
  return t;
}
