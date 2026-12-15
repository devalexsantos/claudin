// Modelo comum (docs/02, seção 6). Sem conteúdo de conversa em nenhum tipo.

export type Pillar = 'spend' | 'performance' | 'safety';
export type Rating = 'green' | 'yellow' | 'red' | 'unrated';

/** Categorias de atividade, na ordem de avaliação (a primeira que casar vence). Classificação no Marco 2. */
export type Activity =
  | 'publish'
  | 'remote'
  | 'web'
  | 'test-build'
  | 'wait'
  | 'browser'
  | 'docs'
  | 'code'
  | 'agent'
  | 'mcp'
  | 'script'
  | 'conversation'
  | 'other';

export interface TokenCounts {
  input: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
  output: number;
}

export interface ShellCommand {
  program: string;
  activity: Activity;
  risk: {
    destructive: boolean;
    remote: 'none' | 'read' | 'change' | 'unknown';
    sendsData: boolean;
    databaseChange: boolean;
  };
}

export type SensitiveFileKind =
  | 'env' | 'ai-permissions' | 'ai-hooks' | 'ci-pipeline' | 'deploy-script' | 'database-migration';

export interface ToolUse {
  id: string;
  name: string;
  activity: Activity;
  startedAt: number;
  endedAt: number | null;
  background: boolean;
  failed: boolean | null;
  shell: ShellCommand[] | null;
  sensitiveFile: SensitiveFileKind | null;
}

export type CallAttribution = { kind: 'skill' | 'plugin' | 'mcp-server' | 'subagent-type'; name: string };

/**
 * Chamada feita fora da conversa, gravada em `subagents/model-calls/` (Q33): análise do ClaudIn,
 * compactação do próprio Claude ou chamada de outro plugin. Entra no gasto; não entra nas medidas
 * de conversa (contexto, ritmo, pedidos da pessoa). Decisão D35.
 */
export type SideCallSource = 'claudin' | 'compaction' | 'plugin';

export interface ModelCall {
  sessionId: string;
  callId: string;
  at: number;
  requestedAt: number | null;
  trigger: 'user' | 'tool' | 'background' | 'unknown';
  model: string;
  effort: string | null;
  tokens: TokenCounts;
  contextTokens: number;
  isSubagent: boolean;
  attributedTo: CallAttribution | null;
  speed: 'standard' | 'fast' | 'unknown';
  toolUses: ToolUse[];
  /** Só nas chamadas de fora da conversa. */
  side?: SideCallSource;
}

export type TimelineEventKind = 'user-prompt' | 'assistant' | 'tool-result' | 'compaction' | 'interruption';

export interface TimelineEvent { at: number; kind: TimelineEventKind }

/** Segredo visto no histórico: tipo, instante da linha e se é provável. */
export interface SecretSeen { type: string; at: number; likely: boolean }

export interface Session {
  id: string;
  /** Pasta de trabalho predominante. Vazio quando não se sabe. */
  projectPath: string;
  startedAt: number;
  startedInWindow: boolean;
  calls: ModelCall[];
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  compactions: number;
  /** Primeira chamada da conversa principal, mesmo fora do período (G5). */
  firstMainCallId: string | null;
  /** Instante da última chamada da conversa principal antes do período (G6). */
  priorMainCallAt: number | null;
  /** Instantes de todas as compactações da conversa, dentro e fora do período (G6). */
  compactionTimes: number[];
  /** Dias locais em que a conversa teve chamada, em todo o histórico lido (N2). */
  daysWithCalls: number;
  /** Segredos vistos no histórico da conversa, dentro do período (S8). */
  secrets: SecretSeen[];
}

export interface FileCounters {
  invalidLines: number;
  unknownLineTypes: Record<string, number>;
  unknownTools: Record<string, number>;
  unpairedToolUses: number;
}

/** O que sobra de um arquivo de conversa depois de lido. Vai para o cache. Sem conteúdo. */
export interface FileRecords {
  schemaVersion: 1;
  /** Versão do leitor: cache gravado por outra versão é relido. */
  parserVersion: number;
  sessionId: string;
  isSubagentFile: boolean;
  calls: ModelCall[];
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  cwdCounts: Record<string, number>;
  compactions: number;
  /** Segredos vistos na leitura (S8): só tipo, instante e se é provável. Nunca o valor. */
  secretsSeen: SecretSeen[];
  counters: FileCounters;
  /** true quando a validade do cache não pôde ser separada em alguma chamada (docs/03, seção 1.4, regra 10). */
  cacheSplitUnknown: boolean;
}

export interface Diagnostics {
  filesRead: number;
  filesSkipped: number;
  filesFromCache: number;
  invalidLines: number;
  unknownLineTypes: Record<string, number>;
  unknownTools: Record<string, number>;
  unpairedToolUses: number;
  unpricedCalls: number;
  syncIncomplete: boolean;
  /** Ids de nota (não texto livre): o relatório traduz pelo catálogo. */
  notes: string[];
}

export interface RunContext {
  now: number;
  /** Quanto somar ao UTC para chegar à hora local, em minutos. Brasília = -180. */
  utcOffsetMinutes(at: number): number;
  home: string;
  claudeDir: string;
  dataDir: string;
  platform: 'darwin' | 'win32' | 'linux';
  surface: string;
  isInteractive: boolean;
  toolVersion: string;
}
