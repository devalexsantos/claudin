// Index of the conversation files already read (docs/02, section 12): only new or changed files are reread.
import type { HistoryFile } from '../io/history-files';
import { shortHash } from '../util/hash';

export interface IndexEntry {
  size: number;
  mtimeMs: number;
  /** File name in cache/files/, without extension. */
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

/** Stored index → valid index; whatever does not have the right shape is discarded. */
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
  /** Files that go into the measurement (changed after minMtime). */
  inScope: HistoryFile[];
  toRead: HistoryFile[];
  fromCache: HistoryFile[];
  /** Index entries whose file disappeared from the history. */
  gone: string[];
  pendingBytes: number;
  totalBytes: number;
}

/**
 * A file changed before `minMtime` cannot have a call within the periods and stays out.
 * The others come from the cache if size, date and reader version match; otherwise they are reread whole.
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
