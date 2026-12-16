// Free texts that Claude's /insights wrote (docs/12, section 6.3), only for the I10 translation.
// Read on the spot, in memory; only the hash of the original and the translation are kept. Never the first request.
import type { Host } from '../host/types';
import { readJson } from './data-dir';
import { joinPath } from './paths';
import type { ProductPaths } from './paths';

export const FREE_TEXT_FIELDS = ['brief_summary', 'underlying_goal', 'friction_detail'] as const;
const MAX_TEXT = 1000;
const MAX_FILES = 200;

/** null: there is no /insights folder. */
export async function readInsightsTexts($: Host, paths: ProductPaths, sessionIds: ReadonlySet<string> | null): Promise<string[] | null> {
  const dir = joinPath(paths.claudeDir, 'usage-data', 'facets');
  let names: string[];
  try {
    if (!(await $.fs.exists(dir))) return null;
    names = (await $.fs.list(dir)).filter((e) => e.kind === 'file' && e.name.endsWith('.json')).map((e) => e.name).sort().reverse().slice(0, MAX_FILES);
  } catch {
    return null;
  }
  const out: string[] = [];
  for (const name of names) {
    if (sessionIds !== null && !sessionIds.has(name.slice(0, -5))) continue;
    const raw = await readJson($, joinPath(dir, name));
    if (typeof raw !== 'object' || raw === null) continue;
    for (const f of FREE_TEXT_FIELDS) {
      const v = (raw as Record<string, unknown>)[f];
      if (typeof v === 'string' && v.trim() !== '') out.push(v.slice(0, MAX_TEXT));
    }
  }
  return out;
}
