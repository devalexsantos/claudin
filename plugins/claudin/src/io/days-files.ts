// `~/.claudin/days/YYYY-MM-DD.json`: one record per day, the 400 most recent (docs/02, section 11).
// A closed day is never rewritten. Only numbers and project ids.
import type { Host } from '../host/types';
import type { DayRecord } from '../store/days';
import { MAX_DAYS, parseDayRecord } from '../store/days';
import { readJson, removeFile, writeJsonAtomic } from './data-dir';
import { dataFile } from './paths';
import type { ProductPaths } from './paths';

const NAME = /^(\d{4}-\d{2}-\d{2})\.json(?![\s\S])/;

async function dayNames($: Host, paths: ProductPaths): Promise<string[]> {
  const dir = dataFile(paths, 'days');
  try {
    if (!(await $.fs.exists(dir))) return [];
    return (await $.fs.list(dir)).filter((e) => e.kind === 'file' && NAME.test(e.name)).map((e) => e.name).sort();
  } catch {
    return [];
  }
}

export async function loadDays($: Host, paths: ProductPaths): Promise<DayRecord[]> {
  const out: DayRecord[] = [];
  for (const name of (await dayNames($, paths)).slice(-MAX_DAYS)) {
    const r = parseDayRecord(await readJson($, dataFile(paths, 'days', name)));
    if (r && `${r.day}.json` === name) out.push(r);
  }
  return out;
}

/** Writes the new or open days that changed and deletes those beyond 400. */
export async function saveDays($: Host, paths: ProductPaths, stored: readonly DayRecord[], merged: readonly DayRecord[]): Promise<void> {
  const old = new Map(stored.map((d) => [d.day, JSON.stringify(d)]));
  for (const d of merged) {
    const text = JSON.stringify(d);
    if (old.get(d.day) === text) continue;
    await writeJsonAtomic($, paths.dataDir, dataFile(paths, 'days', `${d.day}.json`), d);
  }
  const keep = new Set(merged.map((d) => `${d.day}.json`));
  const names = await dayNames($, paths);
  for (const name of names.slice(0, Math.max(0, names.length - MAX_DAYS))) if (!keep.has(name)) await removeFile($, paths.dataDir, dataFile(paths, 'days', name));
}
