// Todo caminho do produto nasce aqui. Nunca juntar texto à mão: ~/.claudin e ~/.claude diferem por duas letras.
import type { Host } from '../host/types';

/** Junta partes com '/', sem barras repetidas. */
export function joinPath(...parts: string[]): string {
  const cleaned = parts.filter((p) => p.length > 0);
  if (cleaned.length === 0) return '';
  const first = cleaned[0] ?? '';
  const head = first.replace(/[\\/]+$/, '');
  const rest = cleaned.slice(1).map((p) => p.replace(/^[\\/]+|[\\/]+$/g, ''));
  return [head, ...rest].filter((p, i) => i === 0 || p.length > 0).join('/');
}

export interface ProductPaths {
  home: string;
  /** Pasta do Claude: só leitura. */
  claudeDir: string;
  /** Pasta do ClaudIn: a única em que o produto escreve. */
  dataDir: string;
}

export async function resolvePaths($: Host): Promise<ProductPaths> {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? '';
  const claudeConfig = await $.env.get('CLAUDE_CONFIG_DIR');
  const claudinHome = await $.env.get('CLAUDIN_HOME');
  return {
    home,
    claudeDir: claudeConfig && claudeConfig.length > 0 ? claudeConfig : joinPath(home, '.claude'),
    dataDir: claudinHome && claudinHome.length > 0 ? claudinHome : joinPath(home, '.claudin'),
  };
}

export function projectsDir(p: ProductPaths): string {
  return joinPath(p.claudeDir, 'projects');
}

export function dataFile(p: ProductPaths, ...rest: string[]): string {
  return joinPath(p.dataDir, ...rest);
}

/** Caminho para mostrar: a casa do usuário vira '~'. */
export function displayPath(path: string, home: string): string {
  if (home.length > 0 && path.startsWith(home + '/')) return '~' + path.slice(home.length);
  return path;
}
