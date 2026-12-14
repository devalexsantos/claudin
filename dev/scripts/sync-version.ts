// Lê a versão de dev/package.json e escreve plugins/claudin/src/version.ts e o plugin.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const VERSION_TARGET = join(here, '..', '..', 'plugins', 'claudin', 'src', 'version.ts');
const PACKAGE = join(here, '..', 'package.json');
const PLUGIN_JSON = join(here, '..', '..', 'plugins', 'claudin', '.claude-plugin', 'plugin.json');

export function currentVersion(): string {
  return (JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string }).version;
}

export function renderVersion(version: string): string {
  return `// GERADO por dev/scripts/sync-version.ts a partir de dev/package.json. Não edite à mão.\nexport const VERSION = ${JSON.stringify(version)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const v = currentVersion();
  writeFileSync(VERSION_TARGET, renderVersion(v));
  const plugin = JSON.parse(readFileSync(PLUGIN_JSON, 'utf8')) as Record<string, unknown>;
  if (plugin['version'] !== v) {
    plugin['version'] = v;
    writeFileSync(PLUGIN_JSON, JSON.stringify(plugin, null, 2) + '\n');
  }
  console.log(`versão ${v}`);
}
