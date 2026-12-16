// Projects (docs/03, section 4): working folders grouped by repository, with worktrees
// in the same project. Pure. The path stays in memory and in `~/.claudin/projects.json`; never in the bundle.
import { folderName } from '../model/scope';
import { projectIdOf } from '../metrics/insights';

export interface ProjectGroup {
  id: string;
  /** Identity: folder that contains the git common directory, or the folder itself without git. */
  root: string;
  name: string;
  dirs: string[];
  hasGit: boolean;
}

/** Output of `rev-parse --path-format=absolute --git-common-dir` → repository root. */
export function rootFromCommonDir(commonDir: string): string {
  const d = commonDir.trim().replace(/[\\/]+(?![\s\S])/, '');
  const m = /^([\s\S]+)[\\/]\.git(?![\s\S])/.exec(d);
  return m ? (m[1] as string) : d;
}

/**
 * Groups the folders by identity. `identity` returns the repository root, or null without git
 * (a folder that no longer exists or is not a repository): then the project is the folder itself.
 */
export function groupProjects(dirs: readonly string[], identity: ReadonlyMap<string, string | null>, names: Readonly<Record<string, string>> = {}): ProjectGroup[] {
  const byRoot = new Map<string, ProjectGroup>();
  for (const dir of [...new Set(dirs)].sort()) {
    if (dir === '') continue;
    const root = identity.get(dir) ?? null;
    const key = root ?? dir;
    let g = byRoot.get(key);
    if (!g) {
      const id = projectIdOf(key);
      g = { id, root: key, name: names[id] ?? folderName(key), dirs: [], hasGit: root !== null };
      byRoot.set(key, g);
    }
    g.dirs.push(dir);
  }
  return [...byRoot.values()].sort((a, b) => (a.root < b.root ? -1 : 1));
}
