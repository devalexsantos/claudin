// Configuração de segurança lida dos arquivos do Claude (docs/02, docs/03 seções 1.5 e 1.6).
// Sem valor de configuração: só a lista de cada regra, o programa de uma regra ampla, nomes de extensão saneados.

/** De onde veio: configuração do usuário ou de um projeto (o caminho nunca é guardado). */
export type ConfigOrigin = 'user' | 'project';

export interface PermissionRule {
  list: 'allow' | 'ask' | 'deny';
  /** Ferramenta da regra ('Bash', 'Edit', 'mcp__x'...). */
  tool: string;
  /** Programa de uma regra de terminal ('git', 'rm'); '*' quando vale para a ferramenta inteira; null sem programa. */
  program: string | null;
  origin: ConfigOrigin;
  /** Vale para o programa inteiro (`git *`, `git:*`) ou para a ferramenta inteira. */
  whole: boolean;
  /** Regra ampla (decisão D30): de liberar, de terminal, com curinga no fim (`npm run *`, `ls:*`) ou a ferramenta inteira. */
  broad: boolean;
  /** Ampla e perigosa: libera um programa inteiro da lista de docs/03, seção 1.5, ou a ferramenta inteira. Para a régua. */
  risky: boolean;
}

export type ExtensionKind = 'mcp-server' | 'plugin' | 'skill' | 'hook';
export type ExtensionOrigin = 'vendor' | 'third-party' | 'own' | 'unknown' | 'self';

export interface Extension {
  kind: ExtensionKind;
  /** Nome saneado: do servidor, do plugin, da skill ou da pasta da ferramenta dos ganchos. Vazio em `inline`. */
  name: string;
  /** Ganchos escritos direto na configuração, sem pasta de ferramenta: um item só, sem nome. */
  inline?: boolean;
  origin: ExtensionOrigin;
  /** true quando recebe os dados de cada uso de ferramenta (gancho de ferramenta ou mod). */
  seesToolData: boolean;
  scope: ConfigOrigin;
}

/** O que um conjunto de arquivos de configuração diz. */
export interface ConfigPart {
  rules: PermissionRule[];
  extensions: Extension[];
  sandbox: boolean;
  /** Modo padrão; só vale em configuração de usuário. */
  defaultMode: string | null;
  /** Arquivos de configuração encontrados (contagem, para o diagnóstico). */
  files: number;
}

/** Toda a configuração lida: a do usuário e a de cada pasta de projeto, pela pasta. */
export interface SafetyConfig {
  user: ConfigPart;
  projects: Record<string, ConfigPart>;
  /** Servidores MCP pessoais que `~/.claude.json` liga a uma pasta: valem só no global, e só para as pastas das conversas. */
  personalMcp: Record<string, Extension[]>;
}

export function emptyPart(): ConfigPart {
  return { rules: [], extensions: [], sandbox: false, defaultMode: null, files: 0 };
}

export function mergeParts(parts: readonly ConfigPart[]): ConfigPart {
  const out = emptyPart();
  for (const p of parts) {
    out.rules.push(...p.rules);
    out.extensions.push(...p.extensions);
    out.sandbox = out.sandbox || p.sandbox;
    out.defaultMode = out.defaultMode ?? p.defaultMode;
    out.files += p.files;
  }
  return out;
}
