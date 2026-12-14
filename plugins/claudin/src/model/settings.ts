// Ajustes da pessoa, em ~/.claudin/settings.json (docs/14, seção 3.4). Leitura tolerante:
// valor desconhecido ou arquivo ilegível vira o padrão, sem erro. As linhas de IA entram no Marco 8.
import type { Locale } from './locale';
import { isLocale } from './locale';

export type DefaultScope = 'project' | 'global';
export type DefaultPeriod = '7d' | '30d';

export interface Settings {
  schemaVersion: 1;
  /** null: a pessoa ainda não escolheu (a configuração inicial pergunta). */
  language: Locale | null;
  openReport: boolean;
  defaultScope: DefaultScope;
  defaultPeriod: DefaultPeriod;
}

export function defaultSettings(): Settings {
  return { schemaVersion: 1, language: null, openReport: true, defaultScope: 'project', defaultPeriod: '7d' };
}

export function parseSettings(raw: unknown): Settings {
  const out = defaultSettings();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (isLocale(r['language'])) out.language = r['language'];
  if (typeof r['openReport'] === 'boolean') out.openReport = r['openReport'];
  if (r['defaultScope'] === 'project' || r['defaultScope'] === 'global') out.defaultScope = r['defaultScope'];
  if (r['defaultPeriod'] === '7d' || r['defaultPeriod'] === '30d') out.defaultPeriod = r['defaultPeriod'];
  return out;
}

/** O idioma que vale agora: o escolhido ou, antes da escolha, a sugestão. */
export function effectiveLocale(s: Settings, suggested: Locale): Locale {
  return s.language ?? suggested;
}
