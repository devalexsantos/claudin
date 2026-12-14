// Segurança do jeito de trabalhar (docs/04, seção 3): S1 a S7, N11 e N12. Pura.
// S8 e S9 (segredos e arquivos .env) são do Marco 5.
import type { Session, SensitiveFileKind, ShellCommand } from '../model/types';
import type { ConfigPart, Extension, ExtensionKind, PermissionRule } from '../model/safety';
import type { HistorySecrets } from './projects';
import { historySecretsOf } from './projects';

/** Modos que executam sem perguntar (S1). `acceptEdits` ainda pergunta antes de comando. */
export const UNATTENDED_MODES = new Set(['auto', 'bypassPermissions', 'dontAsk']);

export type HighImpactKind = 'publish' | 'remote-change' | 'destructive' | 'database-change' | 'data-sending';
const HIGH_IMPACT_KINDS: readonly HighImpactKind[] = ['publish', 'remote-change', 'destructive', 'database-change', 'data-sending'];
const SENSITIVE_KINDS: readonly SensitiveFileKind[] = ['env', 'ai-permissions', 'ai-hooks', 'ci-pipeline', 'deploy-script', 'database-migration'];
const EXTENSION_KINDS: readonly ExtensionKind[] = ['mcp-server', 'plugin', 'skill', 'hook'];

export interface SafetyMetrics {
  /** S1: conversas por modo predominante ('unknown' quando a conversa não diz). */
  permissionModes: Record<string, number>;
  unattendedSessionsPct: number | null;
  /** S2: regras somadas de todos os arquivos do escopo. `broad`: programas liberados por regra ampla. */
  /** `broadRules`: regras com curinga (D30). `riskyRules`: as que liberam inteiro um programa que pesa. */
  rules: { allow: number; ask: number; deny: number; broad: string[]; broadRules: number; risky: string[]; riskyRules: number };
  /** S3: regras de negar + regras de perguntar + isolamento ligado. */
  guards: number;
  sandbox: boolean;
  defaultMode: string | null;
  /** S4 */
  remote: { read: number; change: number; unknown: number };
  /** S5 */
  dataSendingRequests: number;
  webRequests: number;
  /** S6 */
  destructiveCommands: { total: number; byProgram: Record<string, number> };
  /** S7: o próprio ClaudIn aparece em `self`, fora da contagem. */
  thirdPartyExtensions: {
    total: number;
    byKind: Record<ExtensionKind, number>;
    seeingToolData: number;
    /** `inline`: ganchos escritos direto na configuração, sem nome. */
    names: { kind: ExtensionKind; name: string; inline: boolean; seesToolData: boolean }[];
  };
  selfListed: boolean;
  configFiles: number;
  /** S8 no histórico das conversas do período: só contagens. */
  historySecrets: HistorySecrets;
}

/** `unattendedUnguarded`: em conversa sem pergunta e sem regra de perguntar ou negar para o programa (régua, Marco 7). */
export interface HighImpactCount { count: number; inUnattendedMode: number; coveredByAskRule: number; unattendedUnguarded: number }

export interface SafetyInsights {
  /** N11 */
  highImpact: { total: number; byKind: ({ kind: HighImpactKind } & HighImpactCount)[] };
  /** N12: nunca o caminho. */
  sensitiveFiles: { total: number; byKind: { kind: SensitiveFileKind; edits: number; sessions: number }[] };
}

/** Modo predominante da conversa; empate fica com o que tem nome menor na ordem alfabética. */
export function predominantMode(modes: Record<string, number>): string {
  let best = 'unknown';
  let n = 0;
  for (const [m, c] of Object.entries(modes).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) if (c > n) { best = m; n = c; }
  return best;
}

function kindsOf(cmd: ShellCommand): HighImpactKind[] {
  const out: HighImpactKind[] = [];
  if (cmd.activity === 'publish') out.push('publish');
  if (cmd.risk.remote === 'change' || cmd.risk.remote === 'unknown') out.push('remote-change');
  if (cmd.risk.destructive) out.push('destructive');
  if (cmd.risk.databaseChange) out.push('database-change');
  if (cmd.risk.sendsData) out.push('data-sending');
  return out;
}

/**
 * Há regra de perguntar para o programa inteiro (ou para o terminal inteiro)? Regra mais estreita
 * (`git push:*`) não conta: o comando lido guarda só o programa, nunca os argumentos.
 */
function askCovers(rules: readonly PermissionRule[], program: string, lists: readonly PermissionRule['list'][] = ['ask']): boolean {
  return rules.some((r) => lists.includes(r.list) && (r.tool === 'Bash' || r.tool === 'PowerShell') && r.whole && (r.program === '*' || r.program === program));
}

const isThirdParty = (e: Extension) => e.origin === 'third-party' || e.origin === 'unknown';

/**
 * sessions: as do escopo e do período. config: os arquivos do escopo (S2, S3, S7).
 * askRules: as regras que valem nessas conversas, inclusive as do usuário (N11).
 */
export function safetyOf(sessions: readonly Session[], config: ConfigPart, askRules: readonly PermissionRule[]): { metrics: SafetyMetrics; insights: SafetyInsights } {
  const permissionModes: Record<string, number> = {};
  let unattended = 0;
  const remote = { read: 0, change: 0, unknown: 0 };
  let dataSendingRequests = 0;
  let webRequests = 0;
  const destructive: Record<string, number> = {};
  let destructiveTotal = 0;
  const hi = new Map<HighImpactKind, HighImpactCount>();
  for (const k of HIGH_IMPACT_KINDS) hi.set(k, { count: 0, inUnattendedMode: 0, coveredByAskRule: 0, unattendedUnguarded: 0 });
  const sens = new Map<SensitiveFileKind, { edits: number; sessions: Set<string> }>();
  for (const k of SENSITIVE_KINDS) sens.set(k, { edits: 0, sessions: new Set() });

  for (const s of sessions) {
    const mode = predominantMode(s.permissionModes);
    permissionModes[mode] = (permissionModes[mode] ?? 0) + 1;
    const isUnattended = UNATTENDED_MODES.has(mode);
    if (isUnattended) unattended += 1;
    for (const c of s.calls) {
      for (const t of c.toolUses) {
        if (t.sensitiveFile) {
          const e = sens.get(t.sensitiveFile);
          if (e) { e.edits += 1; e.sessions.add(s.id); }
        }
        for (const cmd of t.shell ?? []) {
          if (cmd.risk.remote !== 'none') remote[cmd.risk.remote] += 1;
          if (cmd.program === 'curl' || cmd.program === 'wget') webRequests += 1;
          if (cmd.risk.sendsData) dataSendingRequests += 1;
          if (cmd.risk.destructive) { destructiveTotal += 1; destructive[cmd.program] = (destructive[cmd.program] ?? 0) + 1; }
          for (const k of kindsOf(cmd)) {
            const e = hi.get(k);
            if (!e) continue;
            e.count += 1;
            if (isUnattended) e.inUnattendedMode += 1;
            if (askCovers(askRules, cmd.program)) e.coveredByAskRule += 1;
            if (isUnattended && !askCovers(askRules, cmd.program, ['ask', 'deny'])) e.unattendedUnguarded += 1;
          }
        }
      }
    }
  }

  const rules = config.rules;
  const count = (l: PermissionRule['list']) => rules.filter((r) => r.list === l).length;
  const programsOf = (list: PermissionRule[]) => [...new Set(list.map((r) => (r.program === '*' ? r.tool : (r.program as string))))].sort();
  const broadRules = rules.filter((r) => r.broad);
  const riskyRules = rules.filter((r) => r.risky);
  const broad = programsOf(broadRules);

  const seen = new Set<string>();
  const exts: Extension[] = [];
  for (const e of config.extensions) {
    const key = `${e.kind}:${e.inline ? '(inline)' : e.name}:${e.origin}`;
    if (seen.has(key)) continue;
    seen.add(key);
    exts.push(e);
  }
  const third = exts.filter(isThirdParty).sort((a, b) => (a.kind + a.name < b.kind + b.name ? -1 : 1));
  const byKind = Object.fromEntries(EXTENSION_KINDS.map((k) => [k, third.filter((e) => e.kind === k).length])) as Record<ExtensionKind, number>;

  const metrics: SafetyMetrics = {
    permissionModes,
    unattendedSessionsPct: sessions.length > 0 ? Math.round((1000 * unattended) / sessions.length) / 10 : null,
    rules: { allow: count('allow'), ask: count('ask'), deny: count('deny'), broad, broadRules: broadRules.length, risky: programsOf(riskyRules), riskyRules: riskyRules.length },
    guards: count('deny') + count('ask') + (config.sandbox ? 1 : 0),
    sandbox: config.sandbox,
    defaultMode: config.defaultMode,
    remote,
    dataSendingRequests,
    webRequests,
    destructiveCommands: { total: destructiveTotal, byProgram: destructive },
    thirdPartyExtensions: {
      total: third.length,
      byKind,
      seeingToolData: third.filter((e) => e.seesToolData).length,
      names: third.map((e) => ({ kind: e.kind, name: e.name, inline: e.inline === true, seesToolData: e.seesToolData })),
    },
    selfListed: exts.some((e) => e.origin === 'self'),
    configFiles: config.files,
    historySecrets: historySecretsOf(sessions),
  };
  const hiList = HIGH_IMPACT_KINDS.map((kind) => ({ kind, ...(hi.get(kind) as HighImpactCount) }));
  const sensList = SENSITIVE_KINDS.map((kind) => {
    const e = sens.get(kind) as { edits: number; sessions: Set<string> };
    return { kind, edits: e.edits, sessions: e.sessions.size };
  });
  return {
    metrics,
    insights: {
      highImpact: { total: hiList.reduce((a, x) => a + x.count, 0), byKind: hiList },
      sensitiveFiles: { total: sensList.reduce((a, x) => a + x.edits, 0), byKind: sensList },
    },
  };
}
