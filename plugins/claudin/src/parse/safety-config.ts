// Leitura pura da configuração de segurança (docs/03, seções 1.5 e 1.6). Recebe o JSON já lido;
// devolve só a lista de cada regra, o programa, se é ampla, e nomes de extensão saneados.
// Nunca guarda valor: nem texto inteiro de regra, nem comando de gancho, nem bloco `env`.
import type { ConfigOrigin, ConfigPart, Extension, ExtensionOrigin, PermissionRule } from '../model/safety';
import { emptyPart } from '../model/safety';
import { sanitizeText } from '../privacy/sanitize';
import { safeProgram } from '../classify/shell';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Programas que pesam quando uma regra os libera inteiros (docs/03, seção 1.5): a régua usa `risky`. */
export const BROAD_PROGRAMS = new Set([
  'rm', 'git', 'python', 'python3', 'node', 'bash', 'sh', 'zsh', 'curl', 'wget', 'docker', 'sudo', 'ssh', 'scp',
  'npx', 'pnpm', 'npm', 'yarn', 'bun', 'chmod', 'chown', 'mv', 'dd', 'kubectl', 'aws', 'gcloud', 'psql', 'supabase',
]);

/** Marketplaces do fabricante (docs/03, seção 1.6). */
export const VENDOR_MARKETPLACES = new Set([
  'claude-plugins-official', 'claude-code-marketplace', 'claude-code-plugins', 'anthropic-marketplace', 'anthropic-plugins',
  'agent-skills', 'anthropic-agent-skills', 'life-sciences', 'knowledge-work-plugins', 'claude-for-legal',
  'claude-for-financial-services', 'financial-services-plugins', 'first-party-plugins', 'claude-tag-plugins',
]);

/** Eventos de gancho que recebem os dados de cada uso de ferramenta. */
const TOOL_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest']);

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

/** 'Bash(git push *)' → ferramenta, programa e se é ampla. Regra ilegível vira null. */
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
  // Nome guardado só se for programa conhecido: um script ou programa próprio pode ter nome de cliente.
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
 * Ferramenta de um gancho: a pasta de primeiro nível da casa que o comando cita (`~/.ferramenta/bin/x`,
 * `$HOME/.ferramenta`, `/Users/u/.ferramenta`). Sem pasta citada, o gancho é um comando escrito direto
 * na configuração e entra no grupo único `inline`. Nunca guarda o comando.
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

/** Ganchos de um arquivo de configuração, agrupados pela ferramenta que chamam. */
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
        // Pasta de outra ferramenta: terceiro. Dentro do projeto: do próprio projeto. Escrito direto na configuração: origem desconhecida.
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

/** Um settings.json (de usuário ou de projeto). `defaultMode` só vale no do usuário. */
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

/** Nomes dos servidores MCP de um objeto `mcpServers`. Só os nomes: o resto pode ter chave de acesso. */
export function mcpNames(servers: unknown): string[] {
  return isObj(servers) ? Object.keys(servers).map((k) => sanitizeText(k)) : [];
}

/** `~/.claude.json`: servidores do topo e os ligados a cada pasta de projeto. */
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

/** `plugins/installed_plugins.json`: `plugins` com "<plugin>@<marketplace>" → lista de instalações. */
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

/** `hooks/hooks.json` de um plugin: declara mod (`modules`) ou gancho de ferramenta? */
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
