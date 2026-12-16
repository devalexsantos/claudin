// Incremental sync in steps (docs/02, section 12).
import type { Host } from '../host/types';
import type { FileRecords } from '../model/types';
import { PARSER_VERSION, addLine, finish, newAccumulator } from '../parse/file-records';
import { dataFile } from '../io/paths';
import type { ProductPaths } from '../io/paths';
import type { HistoryFile } from '../io/history-files';
import { readLines, MAX_CHUNK } from '../io/read-lines';
import { readJson, removeFile, writeJson } from '../io/data-dir';
import { cacheKeyOf, parseIndex, planSync } from '../store/file-index';
import type { FileIndex, SyncPlan } from '../store/file-index';

export interface SyncJob {
  paths: ProductPaths;
  index: FileIndex;
  plan: SyncPlan;
  /** Next file of plan.toRead. */
  next: number;
  bytesDone: number;
  fresh: Map<string, FileRecords>;
  chunkSize: number;
  /** true on the first read (empty index). */
  isFirstRun: boolean;
}

export async function startSync($: Host, paths: ProductPaths, files: HistoryFile[], minMtime: number, chunkSize: number = MAX_CHUNK): Promise<SyncJob> {
  const index = parseIndex(await readJson($, dataFile(paths, 'index.json')));
  const plan = planSync(index, files, minMtime, PARSER_VERSION);
  return { paths, index, plan, next: 0, bytesDone: 0, fresh: new Map(), chunkSize, isFirstRun: Object.keys(index.files).length === 0 };
}

export function progressPct(job: SyncJob): number {
  if (job.plan.pendingBytes <= 0) return 100;
  return Math.min(99, Math.floor((job.bytesDone / job.plan.pendingBytes) * 100));
}

export function isSyncDone(job: SyncJob): boolean {
  return job.next >= job.plan.toRead.length;
}

/** Reads a whole conversation file and returns only the records. */
export async function readFileRecords($: Host, f: HistoryFile, chunkSize: number): Promise<FileRecords> {
  const acc = newAccumulator({ sessionId: f.sessionId, isSubagentFile: f.isSubagentFile, ...(f.isModelCallsFile ? { isModelCallsFile: true } : {}) });
  await readLines($, f.path, f.size, (line, isLast) => addLine(acc, line, isLast), chunkSize);
  return finish(acc);
}

function cachePath(paths: ProductPaths, key: string): string {
  return dataFile(paths, 'cache', 'files', key + '.json');
}

/**
 * Reads files until `budgetMs` of clock time is spent (at least one per step). Each file read is
 * written to the cache and the index right away, so reading can continue where it stopped.
 */
export async function syncStep($: Host, job: SyncJob, budgetMs: number): Promise<boolean> {
  const start = await $.clock.now();
  while (job.next < job.plan.toRead.length) {
    const f = job.plan.toRead[job.next];
    job.next += 1;
    if (!f) continue;
    const rec = await readFileRecords($, f, job.chunkSize);
    job.fresh.set(f.path, rec);
    job.bytesDone += f.size;
    const key = cacheKeyOf(f.path);
    await writeJson($, cachePath(job.paths, key), rec);
    job.index.files[f.path] = { size: f.size, mtimeMs: f.mtimeMs, cacheKey: key, parserVersion: PARSER_VERSION };
    await writeJson($, dataFile(job.paths, 'index.json'), job.index);
    if ((await $.clock.now()) - start >= budgetMs) break;
  }
  if (!isSyncDone(job)) return false;
  if (job.plan.gone.length > 0) {
    // A conversation that disappeared from Claude's history: the cache entry is deleted (docs/14, section 3.5).
    for (const p of job.plan.gone) {
      const e = job.index.files[p];
      if (e) await removeFile($, job.paths.dataDir, cachePath(job.paths, e.cacheKey));
      delete job.index.files[p];
    }
    await writeJson($, dataFile(job.paths, 'index.json'), job.index);
  }
  return true;
}

function isRecords(v: unknown): v is FileRecords {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return r['schemaVersion'] === 1 && r['parserVersion'] === PARSER_VERSION && Array.isArray(r['calls']) && Array.isArray(r['timeline']) && typeof r['sessionId'] === 'string';
}

/** Records of all the plan's files: those read now and those from the cache. A broken cache makes the file be reread. */
export async function collectRecords($: Host, job: SyncJob): Promise<{ records: FileRecords[]; fromCache: number; reread: number }> {
  const records: FileRecords[] = [...job.fresh.values()];
  let fromCache = 0;
  let reread = 0;
  for (const f of job.plan.fromCache) {
    const e = job.index.files[f.path];
    const cached = e ? await readJson($, cachePath(job.paths, e.cacheKey)) : null;
    if (isRecords(cached)) {
      records.push(cached);
      fromCache += 1;
    } else {
      const rec = await readFileRecords($, f, job.chunkSize);
      const key = cacheKeyOf(f.path);
      await writeJson($, cachePath(job.paths, key), rec);
      job.index.files[f.path] = { size: f.size, mtimeMs: f.mtimeMs, cacheKey: key, parserVersion: PARSER_VERSION };
      records.push(rec);
      reread += 1;
    }
  }
  if (reread > 0) await writeJson($, dataFile(job.paths, 'index.json'), job.index);
  return { records, fromCache, reread };
}
