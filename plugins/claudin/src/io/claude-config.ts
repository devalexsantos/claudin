// Lê a configuração de segurança do Claude (docs/03, seções 1.5 e 1.6). Só leitura; nunca grava
// nada em ~/.claude nem nos projetos. O que sai daqui já passou por parse/safety-config.ts:
// listas de regras, programas e nomes de extensão saneados. Nenhum valor de configuração.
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

/** Arquivo `~/.claude.json`: ao lado da pasta do Claude quando ela é a padrão; dentro dela com CLAUDE_CONFIG_DIR. */
function claudeJsonPath(paths: ProductPaths): string {
  return paths.claudeDir === joinPath(paths.home, '.claude') ? joinPath(paths.home, '.claude.json') : joinPath(paths.claudeDir, '.claude.json');
}

/** Raiz do repositório git que contém a pasta (a própria pasta, ou acima dela, sem passar da casa). */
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
 * Arquivos de um projeto. `seen` guarda os já lidos: duas pastas do mesmo repositório não contam
 * o arquivo local da raiz duas vezes (as listas se somam, mas cada arquivo entra uma vez).
 */
async function projectPart($: Host, dir: string, home: string, seen: Set<string>): Promise<ConfigPart & { enabledPlugins: string[] }> {
  const once = async (path: string): Promise<unknown> => {
    if (seen.has(path)) return null;
    seen.add(path);
    return readJson($, path);
  };
  // O arquivo local fica ao lado do settings.json e, dentro de um repositório git, na raiz dele (docs/03, seção 1.5).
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
 * Configuração do usuário e de cada pasta de projeto pedida. Arquivo ausente ou ilegível vale vazio.
 * Os servidores MCP que `~/.claude.json` liga a uma pasta ficam à parte: são pessoais, não do
 * repositório (docs/13, seção 3.2), e só contam no global para as pastas das conversas.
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
    // Plugin ligado só num projeto ainda é instalação do usuário: entra no global.
    userPart.extensions.push(ext);
  }
  return { user: userPart, projects, personalMcp };
}
