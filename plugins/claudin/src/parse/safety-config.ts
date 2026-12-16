// Pure reading of the safety settings (docs/03, sections 1.5 and 1.6). Receives the JSON already read;
// returns only each rule's list, the program, whether it is broad, and sanitized extension names.
// Never keeps a value: not the full text of a rule, not a hook command, not an `env` block.
import type { ConfigOrigin, ConfigPart, Extension, ExtensionOrigin, PermissionRule } from '../model/safety';
import { emptyPart } from '../model/safety';
import { sanitizeText } from '../privacy/sanitize';
import { safeProgram } from '../classify/shell';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Programs that weigh when a rule allows them entirely (docs/03, section 1.5): the scale uses `risky`. */
export const BROAD_PROGRAMS = new Set([
  'rm', 'git', 'python', 'python3', 'node', 'bash', 'sh', 'zsh', 'curl', 'wget', 'docker', 'sudo', 'ssh', 'scp',
  'npx', 'pnpm', 'npm', 'yarn', 'bun', 'chmod', 'chown', 'mv', 'dd', 'kubectl', 'aws', 'gcloud', 'psql', 'supabase',
]);

/** The maker's marketplaces (docs/03, section 1.6). */
export const VENDOR_MARKETPLACES = new Set([
  'claude-plugins-official', 'claude-code-marketplace', 'claude-code-plugins', 'anthropic-marketplace', 'anthropic-plugins',
  'agent-skills', 'anthropic-agent-skills', 'life-sciences', 'knowledge-work-plugins', 'claude-for-legal',
  'claude-for-financial-services', 'financial-services-plugins', 'first-party-plugins', 'claude-tag-plugins',
]);

/** Hook events that receive the data of each tool use. */
const TOOL_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest']);

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

/** 'Bash(git push *)' → tool, program and whether it is broad. An unreadable rule becomes null. */
export function ruleOf(text: string, list: PermissionRule['list'], origin: ConfigOrigin): PermissionRule | null {
  const t = text.trim();
  const m = /^([A-Za-z0-9_.-]+)(?:\(([\s\S]*)\))?(?![\s\S])/.exec(t);
  if (!m) return null;
  const tool = m[1] as string;
  const content = (m[2] ?? '').trim();
  if (!SHELL_TOOLS.has(tool)) return { list, tool: sanitizeText(tool, 40), program: null, origin, whole: content === '' || content === '*', broad: false, risky: false };
  if (content === '' || content === '*') return { list, tool, program: '*', origin, whole: true, broad: list === 'allow', risky: list === 'allow' };
  const first = (content.split(/\s+/)[0] ?? '').replace(/:\*(?![\s\S])/, '');
  const plain = /^[A-Za-z0-9_.+-]{1,40}(?![\s\S])/.test(first);
  // Name kept only if it is a known program: a script or custom program may carry a client name.
  const lower = first.toLowerCase();
  const program = !plain ? '(outro)' : BROAD_PROGRAMS.has(lower) ? lower : safeProgram(lower, first);
  const wholeProgram = plain && new RegExp(`^${first.replace(/[.+]/g, '\\$&')}(\\s+\\*|:\\*)(?![\\s\\S])`).test(content);
  const allow = list === 'allow';
  return { list, tool, program, origin, whole: wholeProgram, broad: allow && /\*(?![\s\S])/.test(content), risky: allow && wholeProgram && BROAD_PROGRAMS.has(program) };
}

function rulesOf(perm: unknown, origin: ConfigOrigin): PermissionRule[] {
  if (!isObj(perm)) return [];
  const out: PermissionRule[] = [];
  for (const list of ['allow', 'ask', 'deny'] as const) {
    const arr = perm[list];
    if (!Array.isArray(arr)) continue;
    for (const r of arr) if (typeof r === 'string') { const rule = ruleOf(r, list, origin); if (rule) out.push(rule); }
  }
  return out;
}

/**
 * Tool of a hook: the first-level home folder the command cites (`~/.ferramenta/bin/x`,
 * `$HOME/.ferramenta`, `/Users/u/.ferramenta`). With no folder cited, the hook is a command written directly
 * in the settings and goes into the single group `inline`. Never keeps the command.
 */
export function hookGroupName(command: string, home: string): { name: string; inline: boolean; inProject: boolean } {
  const inProject = /(\$CLAUDE_PROJECT_DIR|\$\{CLAUDE_PROJECT_DIR\}|(^|[\s"'])\.\/|(^|[\s"'])\.claude\/)/.test(command);
  const escaped = home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const roots = ['\\$\\{HOME\\}', '\\$HOME', '~'];
  if (home.length > 1) roots.push(escaped);
  const re = new RegExp(`(?:${roots.join('|')})/([^/\\s"'\`;|&)]+)`);
  const m = re.exec(command);
  if (m && m[1]) return { name: sanitizeText(m[1]), inline: false, inProject };
  return { name: '', inline: true, inProject };
}

/** Hooks of a settings file, grouped by the tool they call. */
export function hooksOf(hooks: unknown, origin: ConfigOrigin, home: string): Extension[] {
  if (!isObj(hooks)) return [];
  const groups = new Map<string, Extension>();
  for (const [event, entries] of Object.entries(hooks)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const list = isObj(entry) ? entry['hooks'] : undefined;
      if (!Array.isArray(list)) continue;
      for (const h of list) {
        const cmd = isObj(h) && typeof h['command'] === 'string' ? h['command'] : null;
        if (cmd === null) continue;
        const g = hookGroupName(cmd, home);
        // Another tool's folder: third party. Inside the project: the project's own. Written directly in the settings: unknown origin.
        const hookOrigin: ExtensionOrigin = origin === 'project' && g.inProject ? 'own' : g.inline ? 'unknown' : 'third-party';
        const key = `${hookOrigin}:${g.inline ? '(inline)' : g.name}`;
        const prev = groups.get(key);
        const sees = TOOL_EVENTS.has(event);
        if (prev) prev.seesToolData = prev.seesToolData || sees;
        else groups.set(key, { kind: 'hook', name: g.name, ...(g.inline ? { inline: true } : {}), origin: hookOrigin, seesToolData: sees, scope: origin });
      }
    }
  }
  return [...groups.values()];
}

/** A settings.json (user or project). `defaultMode` only applies in the user one. */
export function settingsPart(raw: unknown, origin: ConfigOrigin, home: string): ConfigPart & { enabledPlugins: string[] } {
  const part = { ...emptyPart(), enabledPlugins: [] as string[] };
  if (!isObj(raw)) return part;
  part.files = 1;
  part.rules = rulesOf(raw['permissions'], origin);
  const perm = raw['permissions'];
  if (origin === 'user' && isObj(perm) && typeof perm['defaultMode'] === 'string') part.defaultMode = sanitizeText(perm['defaultMode'], 30);
  const sandbox = raw['sandbox'];
  part.sandbox = isObj(sandbox) && sandbox['enabled'] === true;
  part.extensions = hooksOf(raw['hooks'], origin, home);
  const ep = raw['enabledPlugins'];
  if (isObj(ep)) part.enabledPlugins = Object.entries(ep).filter(([, v]) => v === true).map(([k]) => k);
  return part;
}

/** Names of the MCP servers in an `mcpServers` object. Names only: the rest may hold an access key. */
export function mcpNames(servers: unknown): string[] {
  return isObj(servers) ? Object.keys(servers).map((k) => sanitizeText(k)) : [];
}

/** `~/.claude.json`: top-level servers and those tied to each project folder. */
export function claudeJsonMcp(raw: unknown): { user: string[]; byProject: Record<string, string[]> } {
  const out = { user: [] as string[], byProject: {} as Record<string, string[]> };
  if (!isObj(raw)) return out;
  out.user = mcpNames(raw['mcpServers']);
  const projects = raw['projects'];
  if (isObj(projects)) {
    for (const [path, v] of Object.entries(projects)) {
      if (isObj(v)) { const names = mcpNames(v['mcpServers']); if (names.length > 0) out.byProject[path] = names; }
    }
  }
  return out;
}

export interface InstalledPlugin { id: string; name: string; marketplace: string; installPath: string | null }

/** `plugins/installed_plugins.json`: `plugins` with "<plugin>@<marketplace>" → list of installs. */
export function installedPlugins(raw: unknown): InstalledPlugin[] {
  if (!isObj(raw) || !isObj(raw['plugins'])) return [];
  const out: InstalledPlugin[] = [];
  for (const [id, installs] of Object.entries(raw['plugins'] as Obj)) {
    const at = id.lastIndexOf('@');
    const name = at > 0 ? id.slice(0, at) : id;
    const marketplace = at > 0 ? id.slice(at + 1) : '';
    const first = Array.isArray(installs) ? installs.find(isObj) : isObj(installs) ? installs : undefined;
    const installPath = first && typeof first['installPath'] === 'string' ? first['installPath'] : null;
    out.push({ id, name, marketplace, installPath });
  }
  return out;
}

/** A plugin's `hooks/hooks.json`: does it declare a mod (`modules`) or a tool hook? */
export function pluginSeesToolData(hooksJson: unknown): boolean {
  if (!isObj(hooksJson)) return false;
  if (hooksJson['modules'] !== undefined) return true;
  const hooks = hooksJson['hooks'];
  return isObj(hooks) && Object.keys(hooks).some((e) => TOOL_EVENTS.has(e));
}

export function pluginExtension(p: InstalledPlugin, seesToolData: boolean, scope: ConfigOrigin): Extension {
  const origin: ExtensionOrigin = p.name === 'claudin' ? 'self' : VENDOR_MARKETPLACES.has(p.marketplace) ? 'vendor' : 'third-party';
  return { kind: 'plugin', name: sanitizeText(p.name), origin, seesToolData, scope };
}
