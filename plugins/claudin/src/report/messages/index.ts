// Catalog of the chosen language (docs/14, section 3.2).
import type { Locale } from '../../model/locale';
import { EN } from './en';
import { PT_BR } from './pt-BR';
import type { MessageId } from './pt-BR';

export type { MessageId };
export type Messages = Readonly<Record<MessageId, string>>;

export function messagesFor(locale: Locale): Messages {
  return locale === 'en' ? EN : PT_BR;
}
