// Ajustes do ClaudIn em ~/.claudin/settings.json (docs/14, seção 3.4) e a sugestão de idioma.
import type { Host } from '../host/types';
import type { Locale } from '../model/locale';
import { suggestLocale } from '../model/locale';
import type { Settings } from '../model/settings';
import { parseSettings } from '../model/settings';
import { readJson, writeJsonAtomic } from './data-dir';
import { dataFile } from './paths';
import type { ProductPaths } from './paths';

export function settingsPath(paths: ProductPaths): string {
  return dataFile(paths, 'settings.json');
}

export async function loadSettings($: Host, paths: ProductPaths): Promise<Settings> {
  return parseSettings(await readJson($, settingsPath(paths)));
}

export async function saveSettings($: Host, paths: ProductPaths, s: Settings): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, settingsPath(paths), s);
}

/** Idioma sugerido pela configuração do Claude da pessoa; sem leitura possível, inglês. */
export async function suggestedLocale($: Host): Promise<Locale> {
  try {
    return suggestLocale(await $.settings.read());
  } catch {
    return 'en';
  }
}
