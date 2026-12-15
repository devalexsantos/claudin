// O subconjunto de `$` que o produto usa. Mesmos nomes do `$` real.
// Alinhado em 14/12/2026 com as declarações de tipo do Claude Code 2.1.346
// (`claude-code`, EngineInterface). dev/test/guards/host-compat.ts prova, na
// compilação, que o `$` real serve onde se pede `Host`.
//
// Qualquer coisa fora desta interface é proibida no produto (docs/02, seção 7.1).

export interface HostFsEntry {
  name: string;
  /** 'file', 'dir' ou 'other' (link simbólico é 'other' com isLink). */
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
  /** Bytes. Até 4 MiB (4194304); acima disso a chamada é recusada. */
  length?: number;
}

export interface HostModelUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

export interface HostModelRequest {
  /** 'haiku' (faixa rápida) ou 'sonnet' (equilibrada). Nunca a mais forte. */
  model: 'haiku' | 'sonnet';
  /** Blocos: a parte fixa primeiro, com `cache: true`. */
  prompt: string | readonly { text: string; cache?: true }[];
  system?: string;
  maxTokens?: number;
  timeoutMs?: number;
  effort?: 'low' | 'medium' | 'high';
  schema?: Record<string, unknown>;
}

/** Parte do resultado que o produto lê. `isAnswered` falso: ler `reason`. */
export type HostModelResult =
  | { isAnswered: true; text: string; usage: HostModelUsage; model?: string; isSchemaApplied?: boolean }
  | { isAnswered: false; reason: 'api-error' | 'empty-reply' | 'aborted'; usage: HostModelUsage };

export interface HostRateLimit {
  /** 'five_hour', 'seven_day' ou 'spend_limit'. */
  kind: string;
  percentUsed: number;
  resetsAt?: string;
}

export interface HostSessionUsage {
  startedAt: number;
  context: { window: number };
  /** Vazio quando nenhuma resposta da API trouxe leitura (ex.: `claude -p` só com o comando). */
  rateLimits: HostRateLimit[];
  cost?: { usd: number };
}

export interface Host {
  fs: {
    exists(path: string): Promise<boolean>;
    stat(path: string): Promise<HostFsStat>;
    list(path: string): Promise<HostFsEntry[]>;
    /** Texto. Um corte no meio de um caractere devolve U+FFFD naquela borda. */
    read(path: string, range?: HostReadRange): Promise<string>;
    /** Cria as pastas que faltam. Não é atômico. */
    write(path: string, text: string): Promise<void>;
    /** Troca um arquivo por outro de uma vez. Só em io/data-dir.ts, dentro de ~/.claudin/ (docs/14, seção 3.5). */
    rename(from: string, to: string): Promise<void>;
    /** Apaga um arquivo. Só em io/data-dir.ts, dentro de ~/.claudin/. */
    remove(path: string): Promise<void>;
  };
  process: {
    run(argv: readonly string[], init?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
  clock: {
    now(): Promise<number>;
    /** Chama `fn` uma vez, fora de qualquer evento. Para quando o módulo recarrega. */
    after(ms: number, fn: () => void | Promise<void>): { cancel(): void };
  };
  env: {
    get(name: string): Promise<string | undefined>;
  };
  http: {
    /** Só em io/license-http.ts (Marco 11). `timeoutMs`: 30 s por padrão no Claude Code. */
    fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number; redirect?: 'manual' }): Promise<{ status: number; ok: boolean; text: string }>;
  };
  session: {
    usage(): Promise<HostSessionUsage>;
    /** Pasta da sessão, absoluta (docs/13). */
    cwd(): Promise<string>;
  };
  settings: {
    /** Sem argumento: tudo combinado. `{ source: 'policy' }`: só a configuração imposta pela organização. */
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
