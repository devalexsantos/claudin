// Groups the conversation folders into projects and reads each repository (docs/03, section 4).
// `~/.claudin/projects.json` keeps the path and name of each project (the person can change the name
// there). The secret search in versioned files is stored per commit in
// `~/.claudin/cache/projects/<id>.json`, with no value: only counts, relative paths and lines.
import type { Host } from '../host/types';
import type { ProjectGroup } from '../store/projects';
import { groupProjects } from '../store/projects';
import type { ProjectScan, TrackedSecrets } from './project-scan';
import { repoIdentity, scanProject } from './project-scan';
import { readJson, writeJsonAtomic } from './data-dir';
import { gitRead } from './git';
import type { ProductPaths } from './paths';
import { dataFile } from './paths';

/** Changes when the secret search changes: what is stored is redone. */
export const SCAN_VERSION = 1;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

async function loadNames($: Host, paths: ProductPaths): Promise<Record<string, string>> {
  const raw = await readJson($, dataFile(paths, 'projects.json'));
  const out: Record<string, string> = {};
  const list = isObj(raw) ? raw['projects'] : null;
  if (isObj(list)) for (const [id, v] of Object.entries(list)) if (isObj(v) && typeof v['name'] === 'string' && v['name'].length > 0) out[id] = v['name'].slice(0, 80);
  return out;
}

async function saveProjects($: Host, paths: ProductPaths, groups: readonly ProjectGroup[]): Promise<void> {
  const file = dataFile(paths, 'projects.json');
  const raw = await readJson($, file);
  const prev = isObj(raw) && isObj(raw['projects']) ? (raw['projects'] as Obj) : {};
  const projects: Obj = { ...prev };
  for (const g of groups) projects[g.id] = { name: g.name, path: g.root };
  try {
    await writeJsonAtomic($, paths.dataDir, file, { schemaVersion: 1, projects });
  } catch {
    // Without writing the list the report comes out the same; the chosen name still applies next time.
  }
}

async function cachedSecrets($: Host, paths: ProductPaths, g: ProjectGroup): Promise<{ head: string | null; secrets: TrackedSecrets | null }> {
  const head = (await gitRead($, g.root, 'rev-parse', ['--verify', '--quiet', 'HEAD']))?.trim() ?? null;
  if (!head) return { head: null, secrets: null };
  const raw = await readJson($, dataFile(paths, 'cache', 'projects', `${g.id}.json`));
  if (isObj(raw) && raw['scanVersion'] === SCAN_VERSION && raw['head'] === head && isObj(raw['secrets'])) return { head, secrets: raw['secrets'] as unknown as TrackedSecrets };
  return { head, secrets: null };
}

export interface ProjectsRead {
  groups: ProjectGroup[];
  scans: Map<string, ProjectScan>;
}

/** `since`: start of the oldest period minus 2 days (P7). */
export async function readProjects($: Host, paths: ProductPaths, dirs: readonly string[], since: number): Promise<ProjectsRead> {
  const identity = new Map<string, string | null>();
  for (const d of dirs) if (d !== '' && d !== paths.home) identity.set(d, await repoIdentity($, d));
  const groups = groupProjects([...identity.keys()], identity, await loadNames($, paths));
  const scans = new Map<string, ProjectScan>();
  for (const g of groups) {
    if (!g.hasGit) {
      scans.set(g.id, await scanProject($, g.root, false, since));
      continue;
    }
    const cached = await cachedSecrets($, paths, g);
    const scan = await scanProject($, g.root, true, since, cached.secrets === null);
    if (cached.secrets) scan.secrets = cached.secrets;
    else if (cached.head && scan.secrets) {
      try {
        await writeJsonAtomic($, paths.dataDir, dataFile(paths, 'cache', 'projects', `${g.id}.json`), { scanVersion: SCAN_VERSION, head: cached.head, secrets: scan.secrets });
      } catch {
        // Without storing, the next run searches again.
      }
    }
    scans.set(g.id, scan);
  }
  await saveProjects($, paths, groups);
  return { groups, scans };
}
