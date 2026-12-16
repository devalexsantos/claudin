// What is read from each project, without depending on the history (docs/03, section 4; docs/04, P7, S8, S9).
// Read-only: git through io/git.ts and versioned files through $.fs. What leaves here has no secret
// value, commit subject or file content: instants, counts, relative paths and lines.
import type { Host } from '../host/types';
import type { Commit } from '../project/deliveries';
import { parseGitLog } from '../project/deliveries';
import { trackedEnvFiles } from '../project/env-files';
import { findSecrets } from '../project/secrets';
import { rootFromCommonDir } from '../store/projects';
import { gitExit, gitRead } from './git';
import { joinPath } from './paths';

/** Scan limits (docs/08, section 3). */
export const SCAN_LIMITS = { maxFiles: 20_000, maxBytes: 1024 * 1024 } as const;

export interface TrackedSecrets {
  likely: number;
  dismissed: number;
  byType: Record<string, number>;
  /** Why they were discarded (dependency, example, test, placeholder...). For diagnostics. */
  dismissedBy: Record<string, number>;
  /** Only the likely ones: relative path, line and kind. Never the value. */
  locations: { path: string; line: number; type: string }[];
  filesScanned: number;
  filesSkipped: number;
  /** Stopped at the file limit. */
  truncated: boolean;
}

export interface ProjectScan {
  hasGit: boolean;
  commits: Commit[];
  envFiles: { tracked: string[]; gitignoreCoversEnv: boolean | null };
  secrets: TrackedSecrets | null;
}

/** Repository root of the folder, or null (folder that no longer exists, no git or git missing). */
export async function repoIdentity($: Host, dir: string): Promise<string | null> {
  try {
    if (!(await $.fs.exists(dir))) return null;
  } catch {
    return null;
  }
  const out = await gitRead($, dir, 'rev-parse', ['--path-format=absolute', '--git-common-dir']);
  const line = out?.trim() ?? '';
  return line.length > 0 ? rootFromCommonDir(line) : null;
}

/**
 * Main branch (docs/04, P7): the name of the remote's default branch, read on the **local** branch with the same name
 * (a commit made and not yet pushed is also a delivery); without it, the remote one; otherwise main, master; otherwise the current one.
 */
async function mainBranch($: Host, root: string): Promise<string> {
  const remote = (await gitRead($, root, 'symbolic-ref', ['--short', 'refs/remotes/origin/HEAD']))?.trim();
  if (remote) {
    const local = remote.replace(/^origin\//, '');
    if ((await gitRead($, root, 'rev-parse', ['--verify', '--quiet', `refs/heads/${local}`]))?.trim()) return local;
    return remote;
  }
  for (const b of ['main', 'master']) {
    if ((await gitRead($, root, 'rev-parse', ['--verify', '--quiet', `refs/heads/${b}`]))?.trim()) return b;
  }
  return 'HEAD';
}

function emptySecrets(): TrackedSecrets {
  return { likely: 0, dismissed: 0, byType: {}, dismissedBy: {}, locations: [], filesScanned: 0, filesSkipped: 0, truncated: false };
}

/** Searches for secrets in versioned files. Skips links, binaries, large files; stops at the limit. */
export async function scanTrackedFiles($: Host, root: string, tracked: readonly string[]): Promise<TrackedSecrets> {
  const r = emptySecrets();
  const seen = new Set<string>();
  for (const rel of tracked) {
    if (r.filesScanned >= SCAN_LIMITS.maxFiles) { r.truncated = true; break; }
    if (rel.split('/').includes('..')) { r.filesSkipped += 1; continue; }
    const path = joinPath(root, rel);
    let text: string;
    try {
      const st = await $.fs.stat(path);
      if (st.kind !== 'file' || st.isLink || st.size > SCAN_LIMITS.maxBytes) { r.filesSkipped += 1; continue; }
      text = await $.fs.read(path);
    } catch {
      r.filesSkipped += 1;
      continue;
    }
    r.filesScanned += 1;
    if (text.includes('\u0000')) continue;
    for (const f of findSecrets(text, rel, seen)) {
      r.byType[f.type] = (r.byType[f.type] ?? 0) + 1;
      if (f.likely) {
        r.likely += 1;
        r.locations.push({ path: rel, line: f.line, type: f.type });
      } else {
        r.dismissed += 1;
        r.dismissedBy[f.why] = (r.dismissedBy[f.why] ?? 0) + 1;
      }
    }
  }
  return r;
}

/** Reads the project. `since`: instant from which commits matter (the oldest period minus 2 days). */
export async function scanProject($: Host, root: string, hasGit: boolean, since: number, scanSecrets = true): Promise<ProjectScan> {
  if (!hasGit) return { hasGit: false, commits: [], envFiles: { tracked: [], gitignoreCoversEnv: null }, secrets: null };
  const branch = await mainBranch($, root);
  const log = await gitRead($, root, 'log', [branch, '--no-merges', `--since=@${Math.floor(since / 1000)}`, '--format=%H%x09%ct%x09%s', '--name-only', '--']);
  const commits = log ? parseGitLog(log) : [];
  const files = await gitRead($, root, 'ls-files', ['-z']);
  const tracked = files ? files.split('\u0000').filter((x) => x.length > 0) : [];
  const ignoreExit = await gitExit($, root, 'check-ignore', ['-q', '--no-index', '.env']);
  return {
    hasGit: true,
    commits,
    envFiles: { tracked: trackedEnvFiles(tracked), gitignoreCoversEnv: ignoreExit === 0 ? true : ignoreExit === 1 ? false : null },
    secrets: scanSecrets ? await scanTrackedFiles($, root, tracked) : null,
  };
}
