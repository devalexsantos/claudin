// Common model (docs/02, section 6). No conversation content in any type.

export type Pillar = 'spend' | 'performance' | 'safety';
export type Rating = 'green' | 'yellow' | 'red' | 'unrated';

/** Activity categories, in evaluation order (the first that matches wins). Classification in M2. */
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
 * A call made outside the conversation, recorded in `subagents/model-calls/` (Q33): a ClaudIn analysis,
 * Claude's own compaction or a call from another plugin. It counts in usage; it does not count in the
 * conversation measures (context, pace, the person's requests). Decision D35.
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
  /** Only in calls from outside the conversation. */
  side?: SideCallSource;
}

export type TimelineEventKind = 'user-prompt' | 'assistant' | 'tool-result' | 'compaction' | 'interruption';

export interface TimelineEvent { at: number; kind: TimelineEventKind }

/** Secret seen in the history: kind, instant of the line and whether it is likely. */
export interface SecretSeen { type: string; at: number; likely: boolean }

export interface Session {
  id: string;
  /** Predominant working folder. Empty when unknown. */
  projectPath: string;
  startedAt: number;
  startedInWindow: boolean;
  calls: ModelCall[];
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  compactions: number;
  /** First call of the main conversation, even outside the period (G5). */
  firstMainCallId: string | null;
  /** Instant of the last main-conversation call before the period (G6). */
  priorMainCallAt: number | null;
  /** Instants of all the conversation's compactions, inside and outside the period (G6). */
  compactionTimes: number[];
  /** Local days on which the conversation had a call, across the whole history read (N2). */
  daysWithCalls: number;
  /** Secrets seen in the conversation's history, within the period (S8). */
  secrets: SecretSeen[];
}

export interface FileCounters {
  invalidLines: number;
  unknownLineTypes: Record<string, number>;
  unknownTools: Record<string, number>;
  unpairedToolUses: number;
}

/** What remains of a conversation file after it is read. Goes to the cache. No content. */
export interface FileRecords {
  schemaVersion: 1;
  /** Reader version: a cache written by another version is reread. */
  parserVersion: number;
  sessionId: string;
  isSubagentFile: boolean;
  calls: ModelCall[];
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  cwdCounts: Record<string, number>;
  compactions: number;
  /** Secrets seen during reading (S8): only kind, instant and whether it is likely. Never the value. */
  secretsSeen: SecretSeen[];
  counters: FileCounters;
  /** true when the cache duration could not be split in some call (docs/03, section 1.4, rule 10). */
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
  /** Note ids (not free text): the report translates them through the catalog. */
  notes: string[];
}

export interface RunContext {
  now: number;
  /** How much to add to UTC to get local time, in minutes. Brasília = -180. */
  utcOffsetMinutes(at: number): number;
  home: string;
  claudeDir: string;
  dataDir: string;
  platform: 'darwin' | 'win32' | 'linux';
  surface: string;
  isInteractive: boolean;
  toolVersion: string;
}
