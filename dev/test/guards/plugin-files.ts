// Lê os arquivos .ts do plugin para os testes de guarda. Só código nosso.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_DIR = fileURLToPath(new URL('../../../plugins/claudin/', import.meta.url));

export interface SourceFile { rel: string; text: string }

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.claude-plugin') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
}

/** Código do produto: hooks/ e src/ (os testes do mod ficam de fora). */
export function productSources(): SourceFile[] {
  const files: string[] = [];
  for (const d of ['hooks', 'src']) walk(join(PLUGIN_DIR, d), files);
  return files.map((p) => ({ rel: relative(PLUGIN_DIR, p).split(sep).join('/'), text: readFileSync(p, 'utf8') }));
}

/** Tira comentários e textos entre aspas, para a guarda olhar só código. */
export function codeOnly(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''");
}
