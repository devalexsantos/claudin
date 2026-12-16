// Safety settings read from Claude's files (docs/02, docs/03 sections 1.5 and 1.6).
// No settings value: only each rule's list, the program of a broad rule, sanitized extension names.

/** Where it came from: user settings or a project's (the path is never kept). */
export type ConfigOrigin = 'user' | 'project';

export interface PermissionRule {
  list: 'allow' | 'ask' | 'deny';
  /** The rule's tool ('Bash', 'Edit', 'mcp__x'...). */
  tool: string;
  /** Program of a terminal rule ('git', 'rm'); '*' when it applies to the whole tool; null with no program. */
  program: string | null;
  origin: ConfigOrigin;
  /** Applies to the whole program (`git *`, `git:*`) or to the whole tool. */
  whole: boolean;
  /** Broad rule (decision D30): an allow rule, for the terminal, with a wildcard at the end (`npm run *`, `ls:*`) or the whole tool. */
  broad: boolean;
  /** Broad and dangerous: allows a whole program from the list in docs/03, section 1.5, or the whole tool. For the scale. */
  risky: boolean;
}

export type ExtensionKind = 'mcp-server' | 'plugin' | 'skill' | 'hook';
export type ExtensionOrigin = 'vendor' | 'third-party' | 'own' | 'unknown' | 'self';

export interface Extension {
  kind: ExtensionKind;
  /** Sanitized name: of the server, the plugin, the skill or the hooks' tool folder. Empty in `inline`. */
  name: string;
  /** Hooks written directly in the settings, with no tool folder: a single item, with no name. */
  inline?: boolean;
  origin: ExtensionOrigin;
  /** true when it receives the data of each tool use (tool hook or mod). */
  seesToolData: boolean;
  scope: ConfigOrigin;
}

/** What a set of settings files says. */
export interface ConfigPart {
  rules: PermissionRule[];
  extensions: Extension[];
  sandbox: boolean;
  /** Default mode; only applies in user settings. */
  defaultMode: string | null;
  /** Settings files found (count, for diagnostics). */
  files: number;
}

/** All the settings read: the user's and each project folder's, by folder. */
export interface SafetyConfig {
  user: ConfigPart;
  projects: Record<string, ConfigPart>;
  /** Personal MCP servers that `~/.claude.json` ties to a folder: they only apply in the global scope, and only for the conversation folders. */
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
