// Índice dos arquivos de conversa já lidos (docs/02, seção 12): só arquivo novo ou alterado é relido.
import type { HistoryFile } from '../io/history-files';
import { shortHash } from '../util/hash';

export interface IndexEntry {
  size: number;
  mtimeMs: number;
  /** Nome do arquivo em cache/files/, sem extensão. */
  cacheKey: string;
  parserVersion: number;
}

export interface FileIndex {
  schemaVersion: 1;
  files: Record<string, IndexEntry>;
}

export function emptyIndex(): FileIndex {
  return { schemaVersion: 1, files: {} };
}

function isEntry(v: unknown): v is IndexEntry {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  return typeof e['size'] === 'number' && typeof e['mtimeMs'] === 'number' && typeof e['cacheKey'] === 'string' && typeof e['parserVersion'] === 'number';
}

/** Índice gravado → índice válido; o que não tiver a forma certa é descartado. */
export function parseIndex(raw: unknown): FileIndex {
  const out = emptyIndex();
  if (typeof raw !== 'object' || raw === null) return out;
  const files = (raw as Record<string, unknown>)['files'];
  if (typeof files !== 'object' || files === null) return out;
  for (const [path, e] of Object.entries(files as Record<string, unknown>)) if (isEntry(e)) out.files[path] = e;
  return out;
}

export function cacheKeyOf(path: string): string {
  return shortHash(path);
}

export interface SyncPlan {
  /** Arquivos que entram na medição (alterados depois de minMtime). */
  inScope: HistoryFile[];
  toRead: HistoryFile[];
  fromCache: HistoryFile[];
  /** Entradas do índice cujo arquivo sumiu do histórico. */
  gone: string[];
  pendingBytes: number;
  totalBytes: number;
}

/**
 * Arquivo alterado antes de `minMtime` não pode ter chamada dentro dos períodos e fica de fora.
 * Os demais saem do cache se tamanho, data e versão do leitor batem; senão são relidos inteiros.
 */
export function planSync(index: FileIndex, files: readonly HistoryFile[], minMtime: number, parserVersion: number): SyncPlan {
  const inScope = files.filter((f) => f.mtimeMs >= minMtime);
  const toRead: HistoryFile[] = [];
  const fromCache: HistoryFile[] = [];
  for (const f of inScope) {
    const e = index.files[f.path];
    if (e && e.size === f.size && e.mtimeMs === f.mtimeMs && e.parserVersion === parserVersion) fromCache.push(f);
    else toRead.push(f);
  }
  const present = new Set(files.map((f) => f.path));
  const gone = Object.keys(index.files).filter((p) => !present.has(p));
  const pendingBytes = toRead.reduce((s, f) => s + f.size, 0);
  const totalBytes = inScope.reduce((s, f) => s + f.size, 0);
  return { inScope, toRead, fromCache, gone, pendingBytes, totalBytes };
}
