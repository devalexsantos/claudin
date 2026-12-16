// Reads Claude's safety settings (docs/03, sections 1.5 and 1.6). Read-only; never writes
// anything in ~/.claude or in the projects. What leaves here has already gone through parse/safety-config.ts:
// lists of rules, programs and sanitized extension names. No settings value.
import type { Host } from '../host/types';
import type { ConfigPart, Extension, SafetyConfig } from '../model/safety';
import { emptyPart, mergeParts } from '../model/safety';
import { claudeJsonMcp, installedPlugins, pluginExtension, pluginSeesToolData, settingsPart } from '../parse/safety-config';
import { sanitizeText } from '../privacy/sanitize';
import { readJson } from './data-dir';
import { joinPath } from './paths';
import type { ProductPaths } from './paths';

async function listSkills($: Host, dir: string): Promise<string[]> {
  try {
    if (!(await $.fs.exists(dir))) return [];
    const out: string[] = [];
    for (const e of await $.fs.list(dir)) {
      if (e.kind === 'dir' && (await $.fs.exists(joinPath(dir, e.name, 'SKILL.md')))) out.push(sanitizeText(e.name));
    }
    return out;
  } catch {
    return [];
  }
}

/** The `~/.claude.json` file: next to Claude's folder when it is the default; inside it with CLAUDE_CONFIG_DIR. */
function claudeJsonPath(paths: ProductPaths): string {
  return paths.claudeDir === joinPath(paths.home, '.claude') ? joinPath(paths.home, '.claude.json') : joinPath(paths.claudeDir, '.claude.json');
}

/** Root of the git repository that contains the folder (the folder itself, or above it, without going past home). */
async function repoRootOf($: Host, dir: string, home: string): Promise<string | null> {
  let cur = dir.replace(/[/\\]+(?![\s\S])/, '');
  for (let i = 0; i < 40 && cur.length > 1 && cur !== home; i++) {
    try {
      if (await $.fs.exists(joinPath(cur, '.git'))) return cur;
    } catch {
      return null;
    }
    const cut = Math.max(cur.lastIndexOf('/'), cur.lastIndexOf('\\'));
    if (cut <= 0) return null;
    cur = cur.slice(0, cut);
  }
  return null;
}

/**
 * Files of a project. `seen` keeps the ones already read: two folders of the same repository do not count
 * the root's local file twice (the lists add up, but each file enters once).
 */
async function projectPart($: Host, dir: string, home: string, seen: Set<string>): Promise<ConfigPart & { enabledPlugins: string[] }> {
  const once = async (path: string): Promise<unknown> => {
    if (seen.has(path)) return null;
    seen.add(path);
    return readJson($, path);
  };
  // The local file sits next to settings.json and, inside a git repository, at its root (docs/03, section 1.5).
  const root = await repoRootOf($, dir, home);
  const files = [joinPath(dir, '.claude', 'settings.json'), joinPath(dir, '.claude', 'settings.local.json')];
  if (root !== null && root !== dir) files.push(joinPath(root, '.claude', 'settings.local.json'));
  const parts: ReturnType<typeof settingsPart>[] = [];
  for (const f of files) parts.push(settingsPart(await once(f), 'project', home));
  const part = { ...mergeParts(parts), enabledPlugins: parts.flatMap((x) => x.enabledPlugins) };
  const mcp = await once(joinPath(dir, '.mcp.json'));
  if (mcp !== null) {
    part.files += 1;
    const servers = claudeJsonMcp(mcp).user;
    for (const name of servers) part.extensions.push({ kind: 'mcp-server', name, origin: 'third-party', seesToolData: false, scope: 'project' });
  }
  const skillsDir = joinPath(dir, '.claude', 'skills');
  const skills = seen.has(skillsDir) ? [] : await listSkills($, skillsDir);
  seen.add(skillsDir);
  for (const name of skills) part.extensions.push({ kind: 'skill', name, origin: 'own', seesToolData: false, scope: 'project' });
  return part;
}

/**
 * User settings and those of each requested project folder. A missing or unreadable file counts as empty.
 * The MCP servers that `~/.claude.json` ties to a folder are kept apart: they are personal, not the
 * repository's (docs/13, section 3.2), and only count in the global scope for the conversation folders.
 */
export async function readSafetyConfig($: Host, paths: ProductPaths, projectDirs: readonly string[]): Promise<SafetyConfig> {
  const user = settingsPart(await readJson($, joinPath(paths.claudeDir, 'settings.json')), 'user', paths.home);
  const userPart: ConfigPart = { ...emptyPart(), ...user };
  const cj = claudeJsonMcp(await readJson($, claudeJsonPath(paths)));
  for (const name of cj.user) userPart.extensions.push({ kind: 'mcp-server', name, origin: 'third-party', seesToolData: false, scope: 'user' });
  const personalMcp: Record<string, Extension[]> = {};
  for (const [dir, names] of Object.entries(cj.byProject)) personalMcp[dir] = names.map((name) => ({ kind: 'mcp-server', name, origin: 'third-party', seesToolData: false, scope: 'user' }));
  for (const name of await listSkills($, joinPath(paths.claudeDir, 'skills'))) userPart.extensions.push({ kind: 'skill', name, origin: 'unknown', seesToolData: false, scope: 'user' });

  const projects: Record<string, ConfigPart> = {};
  const enabled = new Map<string, 'user' | 'project'>();
  for (const id of user.enabledPlugins) enabled.set(id, 'user');
  const seen = new Set<string>();
  for (const dir of projectDirs) {
    if (dir === '' || dir === paths.home) continue;
    const p = await projectPart($, dir, paths.home, seen);
    for (const id of p.enabledPlugins) if (!enabled.has(id)) enabled.set(id, 'project');
    projects[dir] = { rules: p.rules, extensions: p.extensions, sandbox: p.sandbox, defaultMode: null, files: p.files };
  }

  const installed = installedPlugins(await readJson($, joinPath(paths.claudeDir, 'plugins', 'installed_plugins.json')));
  for (const plugin of installed) {
    const scope = enabled.get(plugin.id);
    if (!scope) continue;
    const hooks = plugin.installPath ? await readJson($, joinPath(plugin.installPath, 'hooks', 'hooks.json')) : null;
    const ext: Extension = pluginExtension(plugin, pluginSeesToolData(hooks), 'user');
    // A plugin enabled only in one project is still a user install: it goes into the global scope.
    userPart.extensions.push(ext);
  }
  return { user: userPart, projects, personalMcp };
}
