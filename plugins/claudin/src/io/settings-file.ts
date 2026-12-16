// ClaudIn settings in ~/.claudin/settings.json (docs/14, section 3.4) and the language suggestion.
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

/** Language suggested by the person's Claude settings; when they cannot be read, English. */
export async function suggestedLocale($: Host): Promise<Locale> {
  try {
    return suggestLocale(await $.settings.read());
  } catch {
    return 'en';
  }
}
