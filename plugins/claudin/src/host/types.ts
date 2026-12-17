// The subset of `$` the product uses. Same names as the real `$`.
// Aligned on 14/12/2026 with the type declarations of Claude Code 2.1.346
// (`claude-code`, EngineInterface). dev/test/guards/host-compat.ts proves, at
// compile time, that the real `$` fits wherever `Host` is asked for.
//
// Anything outside this interface is forbidden in the product (docs/02, section 7.1).

export interface HostFsEntry {
  name: string;
  /** 'file', 'dir' or 'other' (a symbolic link is 'other' with isLink). */
  kind: 'file' | 'dir' | 'other';
  size: number;
  mtimeMs: number;
  isLink: boolean;
}

export interface HostFsStat {
  kind: 'file' | 'dir' | 'other';
  size: number;
  mtimeMs: number;
  isLink: boolean;
  version?: number;
}

export interface HostReadRange {
  offset?: number;
  /** Bytes. Up to 4 MiB (4194304); above that the call is refused. */
  length?: number;
}

export interface HostModelUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

export interface HostModelRequest {
  /** 'haiku' (fast tier) or 'sonnet' (balanced). Never the strongest. */
  model: 'haiku' | 'sonnet';
  /** Blocks: the fixed part first, with `cache: true`. */
  prompt: string | readonly { text: string; cache?: true }[];
  system?: string;
  maxTokens?: number;
  timeoutMs?: number;
  effort?: 'low' | 'medium' | 'high';
  schema?: Record<string, unknown>;
}

/** Part of the result the product reads. `isAnswered` false: read `reason`. */
export type HostModelResult =
  | { isAnswered: true; text: string; usage: HostModelUsage; model?: string; isSchemaApplied?: boolean }
  | { isAnswered: false; reason: 'api-error' | 'empty-reply' | 'aborted'; usage: HostModelUsage; /** HTTP status of an API error; null when no response arrived. */ status?: number | null };

export interface HostRateLimit {
  /** 'five_hour', 'seven_day' or 'spend_limit'. */
  kind: string;
  percentUsed: number;
  resetsAt?: string;
}

export interface HostSessionUsage {
  startedAt: number;
  context: { window: number };
  /** Empty when no API response brought a reading (e.g. `claude -p` with only the command). */
  rateLimits: HostRateLimit[];
  cost?: { usd: number };
}

export interface Host {
  fs: {
    exists(path: string): Promise<boolean>;
    stat(path: string): Promise<HostFsStat>;
    list(path: string): Promise<HostFsEntry[]>;
    /** Text. A cut in the middle of a character returns U+FFFD at that edge. */
    read(path: string, range?: HostReadRange): Promise<string>;
    /** Creates the missing folders. Not atomic. */
    write(path: string, text: string): Promise<void>;
    /** Replaces one file with another at once. Only in io/data-dir.ts, inside ~/.claudin/ (docs/14, section 3.5). */
    rename(from: string, to: string): Promise<void>;
    /** Deletes a file. Only in io/data-dir.ts, inside ~/.claudin/. */
    remove(path: string): Promise<void>;
  };
  process: {
    run(argv: readonly string[], init?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
  clock: {
    now(): Promise<number>;
    /** Calls `fn` once, outside any event. Stops when the module reloads. */
    after(ms: number, fn: () => void | Promise<void>): { cancel(): void };
  };
  env: {
    get(name: string): Promise<string | undefined>;
  };
  session: {
    usage(): Promise<HostSessionUsage>;
    /** Session folder, absolute (docs/13). */
    cwd(): Promise<string>;
  };
  settings: {
    /** No argument: everything combined. `{ source: 'policy' }`: only the settings imposed by the organization. */
    read(args?: { source?: 'user' | 'project' | 'local' | 'flag' | 'policy'; key?: string }): Promise<unknown>;
  };
  model: {
    complete(req: HostModelRequest): Promise<HostModelResult>;
  };
  ui: {
    status(text: string): unknown;
    toast(text: string): unknown;
    log(text: string): unknown;
    open(def: { id: string; title?: string; focus?: true; closeOnEscape?: true; holdToasts?: true; rows?: number }): Promise<{ isPlaced: boolean; reason?: string }>;
    close(def: { id: string }): Promise<unknown>;
    invalidate(event: 'ui.render'): void;
  };
  command: {
    register(def: { name: string; description: string; argumentHint?: string }): Promise<unknown>;
  };
}
