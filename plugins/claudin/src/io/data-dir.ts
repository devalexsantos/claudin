// Leitura e gravação em ~/.claudin/ (docs/02, seção 11). Arquivo ilegível vale como ausente.
// Todo JSON do produto é gravado só com ASCII (o resto vira \uXXXX): assim pode ser lido
// em partes de até 4 MiB sem estragar caractere na fronteira.
import type { Host } from '../host/types';
import { MAX_CHUNK } from './read-lines';

export function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
}

/** Texto inteiro de um arquivo, em partes. Só para arquivos ASCII do próprio produto. */
export async function readAsciiFile($: Host, path: string): Promise<string> {
  const st = await $.fs.stat(path);
  if (st.size <= MAX_CHUNK) return $.fs.read(path, { offset: 0, length: Math.max(st.size, 1) });
  const parts: string[] = [];
  for (let offset = 0; offset < st.size; offset += MAX_CHUNK) {
    parts.push(await $.fs.read(path, { offset, length: Math.min(MAX_CHUNK, st.size - offset) }));
  }
  return parts.join('');
}

export async function readJson($: Host, path: string): Promise<unknown> {
  try {
    if (!(await $.fs.exists(path))) return null;
    const text = await readAsciiFile($, path);
    if (text.trim().length === 0) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function writeJson($: Host, path: string, value: unknown): Promise<void> {
  await $.fs.write(path, asciiJson(value));
}

export async function writeText($: Host, path: string, text: string): Promise<void> {
  await $.fs.write(path, text);
}

/**
 * Só caminhos dentro da pasta do ClaudIn podem ser renomeados ou apagados (docs/14, seção 3.5):
 * absoluto, sem '..', sem '.', e começando pela pasta de dados seguida de '/'. A pasta do Claude
 * nunca passa, nem quando fica dentro da pasta de dados por engano de configuração.
 */
export function isInsideDataDir(path: string, dataDir: string): boolean {
  const dir = dataDir.replace(/[\\/]+(?![\s\S])/, '');
  if (dir.length < 2 || !dir.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(dir)) return false;
  if (!path.startsWith(dir + '/')) return false;
  const parts = path.slice(dir.length + 1).split(/[\\/]/);
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return false;
  return !parts.some((p) => p === '.claude');
}

export class OutsideDataDirError extends Error {
  constructor() {
    super('outside-data-dir');
    this.name = 'OutsideDataDirError';
  }
}

/** Grava em <nome>.tmp e troca de uma vez: quem abre o arquivo nunca vê metade. */
export async function writeAtomic($: Host, dataDir: string, path: string, text: string): Promise<void> {
  const tmp = path + '.tmp';
  if (!isInsideDataDir(path, dataDir) || !isInsideDataDir(tmp, dataDir)) throw new OutsideDataDirError();
  await $.fs.write(tmp, text);
  await $.fs.rename(tmp, path);
}

export async function writeJsonAtomic($: Host, dataDir: string, path: string, value: unknown): Promise<void> {
  await writeAtomic($, dataDir, path, asciiJson(value));
}

/** Apaga um arquivo da pasta do ClaudIn; arquivo que já não existe não é erro. */
export async function removeFile($: Host, dataDir: string, path: string): Promise<void> {
  if (!isInsideDataDir(path, dataDir)) throw new OutsideDataDirError();
  if (!(await $.fs.exists(path))) return;
  await $.fs.remove(path);
}

/** Acrescenta uma linha a errors.log, guardando as 200 últimas. Só código e etapa, nunca conteúdo. */
export async function appendErrorLog($: Host, path: string, line: string): Promise<void> {
  let old = '';
  try {
    if (await $.fs.exists(path)) old = await readAsciiFile($, path);
  } catch {
    old = '';
  }
  const lines = old.split('\n').filter((l) => l.length > 0);
  lines.push(line.replace(/[^\x20-\x7e]/g, '?'));
  await $.fs.write(path, lines.slice(-200).join('\n') + '\n');
}
