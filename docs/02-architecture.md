# 02 · Architecture

> **Commands in English, language and settings (decision 27, 14/12/2026):** commands are now in English and ClaudIn speaks English or Brazilian Portuguese. Where this document disagrees, `docs/14-language-and-settings.md` prevails.

> **Project scope (14/12/2026):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document talks about "everything" as the default or about the project as a filter, `docs/13-project-scope.md` prevails. Each milestone fixes this text when it touches it.

> **Free and open source (16/12/2026):** the license key, the license module and every network call were removed (milestone A2). The product makes no network calls; the only outside call is the user's own Claude model, and only with recorded consent. See `docs/15-open-source.md`.

Layers, types, contracts and repository layout. Everything here is a decision already made, except what is marked **[confirm]**, which milestone M0 settles. If the machine contradicts this document, the machine wins: record it in `CHANGELOG.md` and adjust the document in the same commit.

Facts about Claude Code marked **[doc]** were checked on 14/12/2026 in: [create a mod](https://code.claude.com/docs/en/plugins/mods/create.md), [mods API](https://code.claude.com/docs/en/plugins/mods/api.md), [draw in the interface](https://code.claude.com/docs/en/plugins/mods/interface.md), [mods reference](https://code.claude.com/docs/en/plugins/mods/reference.md) and [test a mod](https://code.claude.com/docs/en/plugins/mods/test.md). The feature is recent: **check again before writing code** and use the type declarations that Claude Code writes for the installed version.

## 1. Principles

1. **The product is a Claude Code mod.** The code runs inside Claude Code itself. The user needs no Node, no terminal, nothing beyond Claude Code.
2. **Input and output at the edge, pure core.** Few functions touch the world (file, process, network). They receive the mod's `$` object. Everything else (interpreting lines, classifying, measuring, rating, building the report) is a pure function: it receives data, returns data, does not know `$`.
3. **Two hosts.** In Claude Code, `$` is the real one. In tests and acceptance, a substitute written in Node implements the same subset. The core is the same file in both.
4. **Deterministic numbers; AI only in the analysis layer.** Every number comes from a program: same input, same output. The user's own AI names topics and writes explanations, with consent, and the report works without it (`12-ai-analyses.md`).
5. **Read only.** The product only writes to its own data folder (`~/.claudin/`).
6. **Content under control.** The deterministic core puts no conversation text, code, command argument or secret value in any output. Only the AI layer reads what the user typed, and only within what `12-ai-analyses.md` and `08-security-and-privacy.md` allow.
7. **No network; model in only one file.** The product makes no network calls. A single file calls `$.model.complete`, which uses the user's Claude. No user data goes to any server of ours.
8. **The report is a file.** A self-contained HTML file, with no external request, with the data embedded.
9. **Fail politely.** Unknown format, corrupted file or empty history never bring the report down: they become a count in `diagnostics` and an honest sentence on screen.

## 2. Layers

```text
plugins/claudin/hooks/register.ts      registers three hooks and calls app/
        │
        ▼
app/         use cases: generate the report, run the AI analyses,          ← receives $
        │      panes (consent, settings), mark action
io/          the only functions that touch the world                        ← receives $
        │      list and read history, read settings, run git,
        │      read and write in ~/.claudin, open the browser,
        │      ask the user's model
        ▼
─────────────────────────── from here down, everything is pure ───────────────────────────
parse/       history line → normalized records (no content)
store/       daily record, index of files read, joining periods
pricing/     dated price table and equivalent cost
classify/    tools, terminal commands, risk, sensitive files
project/     deliveries and rework from git output; secrets; .env
metrics/     spend (G), pace (P), safety (S)
insights/    new insights (N) and Claude's own data (A)
ai/          AI analyses: excerpts of what the user typed, cleanup, instructions,
             response checking, labels, topics, catalog, hidden findings, budget
scale/       scale (traffic light) and choice of actions
report/      builds the ReportBundle, injects it into the HTML template, wording catalog
privacy/     anonymization, sanitizing, output guard
model/       common types
```

Dependency rules:

- **Only `app/` and `io/` receive `$`.** A test fails if any other file has a parameter named `$` or the sequence `$.`.
- **Only `io/model.ts` contains `$.model.complete`.** Another test guarantees it.
- `ai/` is pure: it builds the request and checks the response. The one who calls the model is `app/analyze.ts`, through `io/model.ts`.
- Nothing in `plugins/claudin/` imports a Node module or an npm package.

## 3. What Claude Code requires from a mod's code

When loading a mod, Claude Code analyzes the source code without running it (it is the same check as `claude plugin validate`). Code that breaks these rules **does not load** **[doc]**:

1. **ES modules.** `import` at the top of the file, by relative path, only from files inside the plugin folder. No `require`, no dynamic `import()`, no npm package. The only "bare" import allowed is `claude-code` (types and utilities). **Seen in M0:** write the path **without extension** (`'./x'`). The validation checks types with its own configuration, ignores the plugin's `tsconfig.json` and reports TS5097 on `'./x.ts'`; without the extension there is no warning and the module loads.
2. **Every API call written out in full**: `$`, the group and the method, as in `$.fs.read(path)`. It is forbidden to store `$` or a group in a variable (`const fs = $.fs`), to destructure, or to access with a computed name.
3. **A function that receives `$`**: must be declared at the top level of the file, with the `function` keyword. It may live in another plugin file and be imported (version 2.1.299 or newer). Passing `$` to an object method, to a function declared inside another, or to an imported arrow function is refused.
4. **The event name in `on(...)` is a literal string.** Do not declare another variable named `on` inside `register`.
5. **`$.env.get` receives the variable name as a literal string.**
6. **No Node APIs and no `setTimeout`.** Standard JavaScript and web APIs such as `URL`, `TextEncoder`, `AbortController` and `crypto.subtle` exist. Timers are `$.clock.after` and `$.clock.every`. (In M0, `setTimeout` existed inside the mod; the rule stays: do not use it.)
8. **Seen in M0: request to the model written as a literal.** If the object passed to `$.model.complete` is a variable, the validation lists `$.model.fork` among the calls. The object is written out in full inside `$.model.complete({ … })`.
7. `.ts` files are loaded directly, without compilation. For this to work in any loader, use only **erasable syntax**: no `enum`, `namespace`, constructor parameter properties or decorators (`erasableSyntaxOnly` in `tsconfig.json`).

Consequences for the design:

- The functions in `io/` and `app/` are `export function name($, ...)`. Inside them, calls appear written out in full.
- An `io/` function may call another `io/` function passing `$` along. The documentation guarantees one level (the hook passes `$` to an imported function); **passing it along two levels is an item of the M0 proof**.
- A closure that uses `$` from its scope (such as a timer callback or a button's `onPress`) is allowed; keep those pieces minimal. The official pane example does both: it destructures the **result** of `$.ui.resolve(e)` and calls `$` inside `onPress`.
- **M0 validates this design** with a real skeleton before anything else: several `.ts` files, `$` passed to imported functions, and the output of `claude plugin validate` checked. If the analysis refuses, the way out is to bundle everything into a single file (section 13).

## 4. Repository layout

```text
claudin/
├── .claude-plugin/
│   └── marketplace.json              catalog; plugins[0].source = "./plugins/claudin"
├── plugins/
│   └── claudin/                      THE PRODUCT. Everything here goes to the user's machine
│       ├── .claude-plugin/plugin.json
│       ├── hooks/
│       │   ├── hooks.json            { "modules": ["./register.ts"] }
│       │   └── register.ts           export function register(on, options)
│       ├── src/
│       │   ├── app/                  generate.ts, analyze.ts, panes.ts, settings.ts, hide.ts,
│       │   │                         mark-done.ts, args.ts, progress.ts
│       │   ├── io/                   paths.ts, history-files.ts, read-lines.ts, settings-files.ts,
│       │   │                         claude-own.ts, git.ts, data-dir.ts, open-report.ts,
│       │   │                         model.ts, platform.ts
│       │   ├── host/types.ts         interface Host (the subset of $ the product uses)
│       │   ├── model/                types.ts, window.ts
│       │   ├── parse/                session-line.ts, file-records.ts, assemble.ts, safety-config.ts,
│       │   │                         claude-stats.ts, insights-data.ts
│       │   ├── store/                days.ts, file-index.ts, projects.ts, actions-log.ts
│       │   ├── pricing/              prices.generated.ts, cost.ts
│       │   ├── classify/             activity.ts, shell.ts, risk.ts, sensitive-files.ts, tables.ts
│       │   ├── project/              deliveries.ts, secrets.ts, env-files.ts
│       │   ├── metrics/              spend.ts, performance.ts, safety.ts
│       │   ├── insights/             own.ts, claude.ts
│       │   ├── ai/                   types.ts, excerpts.ts, redact.ts, prompts/*.ts, validate.ts, labels.ts,
│       │   │                         topics.ts, catalog.ts, findings.ts, budget.ts, usage.ts
│       │   ├── scale/                thresholds.ts, ratings.ts, actions/catalog.ts, actions/select.ts
│       │   ├── report/               bundle.ts, html.ts, summary.ts, template.generated.ts, messages/pt-BR.ts,
│       │   │                         debug-html.ts (temporary page, only until M9)
│       │   ├── privacy/              anonymize.ts, sanitize.ts, output-guard.ts
│       │   ├── util/                 lines.ts, time.ts, hash.ts, errors.ts
│       │   └── version.ts
│       ├── tests/                    *.test.ts: tests in the mod's real environment (claude plugin test)
│       └── tsconfig.json
├── dev/                              development tools. Does NOT go to the user
│   ├── package.json                  typescript, vitest, tsx
│   ├── node-host/                    shim.ts (the fake $, in Node), fake-model.ts (fake model),
│   │                                 main.ts (command line)
│   ├── data/prices.json              source of the price table
│   ├── scripts/                      gen-prices.ts, embed-template.ts, gen-fixtures.ts, check-mod.ts, sync-version.ts
│   ├── spike/                        M0 test mod
│   └── test/
│       ├── fixtures/                 synthetic histories (generated by script)
│       └── unit/  golden/  privacy/  parity/
├── report-ui/                        report interface (React + Vite). Does NOT go to the user;
│   │                                 the compiled result becomes src/report/template.generated.ts
│   ├── package.json  index.html
│   ├── src/                          main.tsx, App.tsx, sections/, components/, charts/, theme/, data/
│   └── fixtures/                     example ReportBundle for developing without measuring
├── docs/                             includes ROADMAP.md and decisions.md
├── CLAUDE.md
├── README.md                         installation and use, for the end user
└── CHANGELOG.md
```

Why the plugin is not at the root: the root has `CLAUDE.md` and the development project. Inside `plugins/claudin/` **there can be no `package.json`**: with a `package.json` and a lockfile at the plugin root, Claude Code would try to install dependencies on the user's machine **[doc]**.

Why the core lives inside the plugin folder: a mod only imports files from inside it.

No `bin/` folder (it prevents installation on other Claude surfaces **[doc]**) and no skill (each use would spend an AI turn).

Generated files that go into the repository: `prices.generated.ts`, `template.generated.ts`, `version.ts`. A test checks that they are up to date with their sources.

Outside the repository (`.gitignore`): `plugins/claudin/.claude-plugin/types/`, which Claude Code writes with the type declarations of the installed version when the plugin is loaded with `--plugin-dir` **[doc]**.

## 5. Glossary: product term → name in code

Code, identifiers, JSON keys and file names in English. Every text the user reads lives in `report/messages/pt-BR.ts` (and `en.ts`, from M3.6).

| Term on screen (pt-BR) | In code | Note |
| :- | :- | :- |
| conversa (conversation) | `session` | one main history file |
| pedido à IA (request to the AI) | `call` (`ModelCall`) | one API response, counted once |
| agente auxiliar (helper agent) | `isSubagent` | call made by a subagent |
| contexto (context) | `contextTokens` | input + cache write + cache read |
| peso de partida (starting weight) | `baseContext` | context of the first call of a new conversation |
| releitura depois de pausa (reread after a pause) | `coldResume` | call that rewrites more than half the context into the cache |
| custo equivalente (equivalent cost) | `costUsd` | tokens × API list price; it is not the bill |
| atividade (activity) | `activity` | what the AI was doing |
| entrega (delivery) | `delivery` | a publication identified in git |
| retrabalho (rework) | `rework` | a fix made up to 48 h after a delivery |
| modo de permissão (permission mode) | `permissionMode` | how the AI asks (or does not ask) for confirmation |
| regra ampla (broad rule) | `broadAllowRule` | rule that allows a whole program without asking |
| trava (guard) | `guard` | a deny or ask rule, or sandbox turned on |
| extensão (extension) | `extension` | MCP server, plugin, skill or third-party hook |
| pilar (pillar) | `pillar` | `spend`, `performance` (on screen: Pace), `safety` |
| nota (rating) | `rating` | `green`, `yellow`, `red`, `unrated` |
| régua (scale) | `thresholds` | limits that become a rating |
| ação (action) | `action` | recommendation with step by step |
| registro do dia (day record) | `DayRecord` | stored summary of one day |
| período (period) | `period` | `7d`, `30d` or custom |
| não verificado (not checked) | `notVerified` | what the program cannot check |

## 6. Common model (`src/model/types.ts`)

Reference types. The builder may add fields; removing a field or changing its meaning requires updating this document.

```ts
export type Pillar = 'spend' | 'performance' | 'safety';
export type Rating = 'green' | 'yellow' | 'red' | 'unrated';

/** Activity categories, in evaluation order (the first one that matches wins). */
export type Activity =
  | 'publish'      // publishing: git push, deploy, open or merge a PR
  | 'remote'       // remote server: ssh, remote database, cloud
  | 'web'          // web request and search
  | 'test-build'   // tests, build, lint, type checking
  | 'wait'         // waiting: sleep, following a background run
  | 'browser'      // automated browser
  | 'docs'         // reading and writing documents
  | 'code'         // reading, searching and editing code; local git
  | 'agent'        // subagents, skills, tool search, task list
  | 'mcp'          // external MCP tool that did not fall into another category
  | 'script'       // standalone script
  | 'conversation' // call with no tool at all
  | 'other';       // what is left (goal: less than 10% of the cost)

export interface TokenCounts {
  input: number;         // input that neither came from the cache nor was written to it
  cacheWrite5m: number;  // cache write valid for 5 minutes
  cacheWrite1h: number;  // cache write valid for 1 hour
  cacheRead: number;     // cache read
  output: number;        // output, including reasoning
}

export interface ShellCommand {
  /** First useful program of the command: "git", "curl", "rm". Never the whole line. */
  program: string;
  activity: Activity;
  risk: {
    destructive: boolean;
    remote: 'none' | 'read' | 'change' | 'unknown';
    sendsData: boolean;
    /** Changes a database structurally: migration, reset, DROP, ALTER. */
    databaseChange: boolean;
  };
}

/** Kind of sensitive file touched by an editing tool. Never the path. */
export type SensitiveFileKind =
  | 'env' | 'ai-permissions' | 'ai-hooks' | 'ci-pipeline' | 'deploy-script' | 'database-migration';

export interface ToolUse {
  id: string;
  /** Raw tool name ("Bash", "Edit", "mcp__server__tool"). */
  name: string;
  activity: Activity;
  startedAt: number;              // epoch in ms
  /** null when there is no paired result or when it ran in the background. */
  endedAt: number | null;
  background: boolean;
  /** true when the result came marked as an error; null if the history does not say. */
  failed: boolean | null;
  /** Filled in only for terminal tools. One item per command in the line. */
  shell: ShellCommand[] | null;
  /** Filled in only for file editing tools. */
  sensitiveFile: SensitiveFileKind | null;
}

export interface ModelCall {
  sessionId: string;
  /** Unique identifier of the call (message.id). */
  callId: string;
  at: number;                      // epoch in ms of the end of the response
  requestedAt: number | null;      // event that triggered the call, when it can be known
  /** What triggered it: a user request, a tool result, or Claude itself in the background. */
  trigger: 'user' | 'tool' | 'background' | 'unknown';
  model: string;                   // raw identifier, as it is in the history
  /** Effort level, if the history records it. */
  effort: string | null;
  tokens: TokenCounts;
  contextTokens: number;           // input + cacheWrite5m + cacheWrite1h + cacheRead
  isSubagent: boolean;
  /** Which extension the call can be attributed to, if the history allows. */
  attributedTo: { kind: 'skill' | 'plugin' | 'mcp-server' | 'subagent-type'; name: string } | null;
  speed: 'standard' | 'fast' | 'unknown';
  toolUses: ToolUse[];
}

export type TimelineEventKind = 'user-prompt' | 'assistant' | 'tool-result' | 'compaction' | 'interruption';

export interface TimelineEvent { at: number; kind: TimelineEventKind; }

export interface Session {
  id: string;
  projectPath: string;             // predominant working folder
  startedAt: number;               // first event of the file; may be before the window
  startedInWindow: boolean;
  calls: ModelCall[];              // only those in the window, each counted once
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  compactions: number;
}

export interface PermissionRule {
  list: 'allow' | 'ask' | 'deny';
  rule: string;                    // rule text, e.g. "Bash(git push *)". Not a secret
  origin: string;                  // file it came from, relative to the user's home or to the project
  broad: boolean;
}

export interface Extension {
  kind: 'mcp-server' | 'plugin' | 'skill' | 'hook';
  name: string;
  origin: 'vendor' | 'third-party' | 'own' | 'unknown';
  /** true when it receives the data of each tool use. */
  seesToolData: boolean;
}

export interface SafetyConfig {
  rules: PermissionRule[];
  guards: { kind: 'deny-rule' | 'ask-rule' | 'sandbox'; description: string }[];
  extensions: Extension[];
  defaultMode: string | null;
}

/** What is left of a conversation file after reading it. It is what goes into the cache. No content. */
export interface FileRecords {
  schemaVersion: 1;
  sessionId: string;
  isSubagentFile: boolean;
  calls: ModelCall[];              // not yet deduplicated across files
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  cwdCounts: Record<string, number>;
  compactions: number;
  /** Likely secrets seen during the read: only type and day. */
  secretsSeen: { type: string; day: string; likely: boolean }[];
  counters: { invalidLines: number; unknownLineTypes: Record<string, number>; unknownTools: Record<string, number>; unpairedToolUses: number };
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
  /** true when the sync has not finished yet. */
  syncIncomplete: boolean;
  notes: string[];
}
```

Model rules:

- **Time in epoch ms.** Conversion to local day happens only in the metrics and in the report, with `utcOffsetMinutes` from the context (section 7).
- **`ShellCommand` does not keep arguments; `sensitiveFile` does not keep a path; `FileRecords` does not keep text.** The reader extracts the signal and discards the line.
- **One call, once.** Deduplication applies to the whole set of files.
- The fields `failed`, `trigger`, `effort` and `attributedTo` depend on the probe (`03-data-sources.md`, Q20 to Q23). If the history does not say, they stay `null` or `'unknown'` and the corresponding insight disappears from the screen.

## 7. Host contract

### 7.1 `Host`: the subset of `$` the product uses (`src/host/types.ts`)

Same names as the real `$`. Shapes checked in the documentation on 14/12/2026; **M0 aligns this file with the type declarations of the installed version** and adds a compile test that proves the real `$` fits where `Host` is required.

```ts
export interface Host {
  fs: {
    exists(path: string): Promise<boolean>;
    stat(path: string): Promise<{ size: number; mtimeMs: number }>;
    /** One folder, no recursion. mtimeMs is 0 for what is not a file. */
    list(path: string): Promise<{ name: string; kind: string; size: number; isLink: boolean; mtimeMs: number }[]>;
    /** Up to 4 MiB per call. offset and length in bytes (version 2.1.326 or newer). Returns text. */
    read(path: string, range?: { offset: number; length: number }): Promise<string>;
    /** Not atomic. */
    write(path: string, text: string): Promise<void>;
  };
  process: {
    /** Argument list, no shell. Rejects if the program does not start or times out (30 s by default). */
    run(argv: string[], init?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
  clock: {
    now(): Promise<number>;
    after(ms: number, fn: () => void | Promise<void>): { cancel(): void };
  };
  env: { get(name: string): Promise<string | undefined> };
  session: {
    /** Context window usage and plan limits. Exact shape: probe Q24. */
    usage(): Promise<unknown>;
  };
  settings: { read(opts?: { source?: string; key?: string }): Promise<unknown> };
  model: {
    /** Isolated request to the user's Claude, billed to their plan. No tools, no open conversation. */
    complete(req: {
      model: string;
      system?: string;
      prompt: string | { text: string; cache?: boolean }[];
      maxTokens?: number;
      timeoutMs?: number;
    }): Promise<{
      isAnswered: boolean;
      text?: string;
      reason?: string;
      usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number };
    }>;
  };
  ui: {
    status(text: string): void;
    toast(text: string): void;
    /** Discreet line in the conversation, which Claude does not read. */
    log(text: string): void;
    /** Opens a pane. focus, closeOnEscape and holdToasts only accept true; to not use them, omit them. */
    open(def: { id: string; title?: string; focus?: true; closeOnEscape?: true; holdToasts?: true; rows?: number }):
      Promise<{ isPlaced: boolean; reason?: string }>;
    close(def: { id: string }): Promise<void>;
    /** Returns the elements the current surface knows how to draw (Box, Text, Button...). */
    resolve(e: unknown): Record<string, (props: Record<string, unknown>) => unknown>;
    invalidate(what: 'ui.render'): void;
  };
  command: { register(def: { name: string; description: string; argumentHint?: string }): Promise<void> };
}
```

Anything outside this interface is forbidden in the product. In particular: `$.http.*` (the product makes no network calls), `$.model.fork` (it would send the whole open conversation), `$.prompt.*`, `$.session.messages`, `$.session.send`, `$.tool.*`, `$.mcp.*`, `$.agent.*`, `$.env.set`, `$.process.spawn`, `$.process.open`, `$.store.*`. Acceptance checks this in the output of `claude plugin validate` (`08-security-and-privacy.md`, section 6).

### 7.2 Context for pure functions

What the pure functions need to know about the environment arrives in a plain object, built by `app/`:

```ts
export interface RunContext {
  now: number;                                   // epoch ms
  /** How much to add to UTC to get local time, in minutes. Negative to the west: Brasília = -180. */
  utcOffsetMinutes(at: number): number;          // in the hosts: -new Date(at).getTimezoneOffset()
  home: string;
  claudeDir: string;                             // CLAUDE_CONFIG_DIR or <home>/.claude
  dataDir: string;                               // CLAUDIN_HOME or <home>/.claudin
  platform: 'darwin' | 'win32' | 'linux';
  surface: string;                               // 'terminal', 'desktop'... coming from session.start
  isInteractive: boolean;                        // false in `claude -p`
  toolVersion: string;
}
```

In tests, `utcOffsetMinutes` and `now` are fixed.

### 7.3 Details that change the code

- **Platform.** There is no `process.platform` in the mod. Windows: `$.env.get('OS')` equal to `Windows_NT`. Otherwise, `$.process.run(['uname', '-s'])` returns `Darwin` or `Linux`.
- **User folder.** `$.env.get('HOME')`; on Windows, `$.env.get('USERPROFILE')`.
- **Paths.** Always absolute, built by `io/paths.ts`. In the mod, a relative path resolves against the session's working folder, so never use relative paths. Confirm whether `/` works as a separator on Windows **[confirm]** (Q27).
- **Creating a folder.** `$.fs.write` creates the missing folders (seen in M0, Q27); the alternative below stays only as a record. If it does not create them: `mkdir -p` via `$.process.run` on macOS and Linux, `cmd /c mkdir` on Windows.
- **Git in another folder.** `git -C <folder> ...`, with a `timeoutMs` of 5,000.
- **Clock.** `Date.now()` and `getTimezoneOffset()` are standard JavaScript; they exist in the mod (seen in M0, Q27). On a machine set to UTC, `getTimezoneOffset()` gives 0, which does not tell "the person is in UTC" apart from "the machine is in UTC".
- **Every `$` call is an event** that another mod (for example, an organization's) can observe, change or refuse **[doc]**. A refused call becomes a handled error, with an honest sentence on screen.
- **Reading in parts and accented characters.** `offset` and `length` are in bytes and the return is text: a cut may fall in the middle of an accented character. Algorithm and test in `03-data-sources.md`, section 1.7.

### 7.4 The Node substitute (`dev/node-host/shim.ts`)

Implements `Host` with `node:fs/promises`, `child_process.execFile` and environment variables. `ui.status`, `ui.toast` and `ui.log` write to standard error; `ui.open` returns `{ isPlaced: false }`; `session.usage` returns `null`; `command.register` does nothing; `model.complete` answers through the fake model (`fake-model.ts`), without network. It serves three things: tests with real files, Test 2 acceptance and fast development. **It is not delivered to the user.**

Parity test (`dev/test/parity/`): the same small synthetic history generates the same `ReportBundle`, byte for byte, through the Node substitute and through the tests in the mod's real environment.

## 8. `/claudin` flow

1. `register.ts` receives `command.run` and calls `app/generate.ts`, passing `$` and the typed text. (The license check that used to come first was removed when ClaudIn went free and open source; see `docs/15-open-source.md`.)
2. `io/` builds the `RunContext`. Scope (`13-project-scope.md`): without `global`, `io/project-root.ts` takes the session's folder (`$.session.cwd()`), finds the git root and the working copies; the home folder or the disk root return the warning and stop before reading. Done in M3.5.
3. **Sync** (section 12): `io/history-files.ts` lists the conversation files; `store/file-index.ts` says which ones changed; for each one, `io/read-lines.ts` hands lines to `parse/file-records.ts`, and the result is written to `cache/files/`.
4. `parse/assemble.ts` builds the conversations of the periods from the cache; `model/scope.ts` keeps only those in scope (predominant folder equal to a root or below it). A project with no conversation in any period: only the warning, no report.
5. `io/settings-files.ts` and `io/git.ts` read settings and projects; `parse/safety-config.ts` and `project/*` interpret them.
6. `io/claude-own.ts` reads what Claude itself keeps (statistics, `/insights` data, plan limits); `parse/claude-stats.ts` and `parse/insights-data.ts` interpret them.
7. `metrics/*` and `insights/*` compute per period.
8. `store/days.ts` returns the daily records to rewrite and the ones that close; `io/data-dir.ts` writes them.
9. `scale/*` gives the ratings and chooses the actions.
10. (Removed: license check.)
11. `report/bundle.ts` builds the `ReportBundle`, which goes through `privacy/output-guard.ts`.
12. `report/html.ts` injects the bundle into the template; `io/data-dir.ts` writes `report.html` and `last.json` (project: in `projects/<id>/`; global: at the root of `~/.claudin/`).
13. `io/open-report.ts` opens the file in the browser (`open` on macOS, `cmd /c start "" <file>` on Windows, `xdg-open` on Linux).
14. The hook returns the summary from `report/summary.ts`.

After the numbers are stored (`12-ai-analyses.md`, section 3.1, decision D38):

15. Under "ask" (and always for `/claudin period …`, except under "never"), `app/panel.ts` opens the question with the program's estimate (`ai/estimate.ts`) and the days read (`ai/labels.ts`, `aiWindowOf`). The page opens on the answer.
16. With a "yes", `app/analyze.ts` writes the loading page to `report.html` and runs in scheduled steps: `ai/excerpts.ts` takes the excerpts of what the user typed, `ai/redact.ts` cleans them, `io/model.ts` asks the model, `ai/validate.ts` checks, and the labels are written; the loading page is rewritten after each batch. Then `ai/catalog.ts` builds the analyses for the period.
17. The full report takes the loading page's place, which picks it up on its next reload.
18. (Removed: periodic license revalidation.)

## 9. Commands

There is **one** command, `/claudin`, with arguments. In Portuguese, with an English alias.

| Typed | Does |
| :- | :- |
| `/claudin` | syncs, generates the report for the default scope (the project of the session's folder, unless changed in settings) for the last 7 and 30 days and opens it in the browser, if the setting allows |
| `/claudin global` | the same, with all projects together and what belongs to the whole machine (`13`, section 3.3). May come before `period` |
| `/claudin project` | the folder's project, even with the default scope set to all projects |
| `/claudin period YYYY-MM-DD YYYY-MM-DD` | adds a custom period to the report, from the start of the first day to the end of the second, in local time |
| `/claudin config` | settings pane: language, open the page by itself, default scope, default period; in M8, the AI analyses (`14`, section 3.4) |
| `/claudin anon` | generates the report with "project 1", "project 2" in place of the names, for sharing |
| `/claudin done <n>` | records that action n was applied today, for the before and after |
| `/claudin hide <code>` | hides a finding from the AI analyses |
| `/claudin ai on`, `ai off`, `ai delete`, `ai on <I1…I10>`, `ai off <I1…I10>` | turns the AI analyses on (counts as consent); turns them off; deletes what the AI wrote and turns them off; turns one kind of analysis on or off |
| `/claudin help` | lists these commands, in the person's language |

(The `activate`, `deactivate` and `license` commands were removed when ClaudIn went free and open source; see `docs/15-open-source.md`.)

Commands are always in English; the texts, in the chosen language (`docs/14`). An unknown word, including the old Portuguese names, shows the help.

How this is done in the mod **[doc]**:

- Registration in `session.start`: `$.command.register({ name: 'claudin', description, argumentHint })`. Claude Code waits for this hook before the first request, so it **only registers the command**, stores `surface` and `isInteractive` from the event and returns `next(e)`. Registration throws if the name is taken; that is why it sits inside `try`.
- Execution in `on('command.run', { command: 'claudin' }, ...)`. The text typed after the name arrives in `e.args` (empty string when there is nothing).
- The hook returns `{ text, isTextDisplayOnly: true }` **without calling `next`** and the command is registered **without `immediate`**: this way the summary appears in the conversation and Claude does not read it, so it does not enter the context. This requires version 2.1.326 or newer; before it, Claude reads the text.
- Claude Code puts the plugin's name in front of the text (`claudin: ...`). The summary does not repeat the name.
- A third hook, `on('ui.render', { component: 'Pane' }, ...)`, draws ClaudIn's own panes (consent, settings). It checks `e.requestId` and returns `next(e)` for any pane that is not ours.
- The mod registers **only** these three hooks. Nothing in `tool.call`, `http.fetch`, `turn.step`, `telemetry.log` or messages.

Skeleton of `hooks/register.ts`:

```ts
import { generate } from '../src/app/generate.ts';
import { isOurPane, renderPane } from '../src/app/panes.ts';

let surface = 'terminal';
let isInteractive = true;

export function register(on) {
  on('session.start', async ($, e, next) => {
    surface = e.surface ?? surface;
    isInteractive = e.isInteractive ?? isInteractive;
    try {
      await $.command.register({
        name: 'claudin',
        description: 'Relatório do seu trabalho com o Claude: gasto, ritmo e segurança',
        argumentHint: ARGUMENT_HINT, // '[global|project] [period YYYY-MM-DD YYYY-MM-DD] | config | help' (docs/14)
      });
    } catch {
      // name taken or registration refused: the command does not show up; nothing more to do here
    }
    return next(e);
  });

  on('command.run', { command: 'claudin' }, async ($, e) => {
    const text = await generate($, { args: e.args, surface, isInteractive });
    return { text, isTextDisplayOnly: true };
  });

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isOurPane(e.requestId)) return next(e);
    return renderPane($, e);
  });
}
```

**Without opening a conversation** **[doc]**: `claude -p "/claudin"` in the terminal runs the command and prints the summary. That is how people who prefer the terminal use it, and that is how the end-to-end tests run. In this mode there is no timer after the command ends: the sync does what fits in the time and says to run again if something is left (section 12).

**Development command line** (`dev/node-host/main.ts`, through the Node substitute):

```text
npx tsx dev/node-host/main.ts <command> [options]

  report      generates the report (default)     --from <date>  --to <date>  --anon  --no-open
  json        prints the ReportBundle            --exclude-session <id>
  sync        only syncs
  probe       inventory of the real format, no content (M0)
  done <n> · help
  --home <folder>  --utc-offset <minutes>  --now <instant>  --profile
```

`--from` and `--to` accept a date (`YYYY-MM-DD`) or a full instant with time zone; that is what the Test 2 acceptance uses. A date without a time in `--to` means the end of that day, like the `period` command. `--exclude-session` leaves one conversation out and is only for development (for example, taking out of the count the conversation in which ClaudIn itself is being built). **Acceptance runs without this option.** In the mod, the ongoing conversation is part of the measurement: the command does not take a turn in the conversation, so it is real work. If the requests ClaudIn itself makes to the model show up in the history (Q33), the reader recognizes them and handles them separately (`12-ai-analyses.md`, section 7.1).

Internal error: a one-line message in Portuguese ("O ClaudIn encontrou um erro e parou. Nada foi alterado na sua máquina. Código: CL-xxx." — "ClaudIn ran into an error and stopped. Nothing was changed on your machine. Code: CL-xxx."), technical detail in `~/.claudin/errors.log`, with no conversation content at all.

## 10. What the report receives: `ReportBundle`

Contract between the core and the interface. `schemaVersion` changes when a field is removed or changes meaning.

```ts
export interface ReportBundle {
  schemaVersion: 1;
  tool: { name: 'claudin'; version: string };
  generatedAt: string;
  locale: 'pt-BR';
  anonymous: boolean;
  /** The session's project or everything (`13`). No path: identifier and folder name. */
  scope: { kind: 'project'; id: string; name: string } | { kind: 'global' };
  /** '7d' always; '30d' always; 'custom' when requested. */
  periods: PeriodReport[];
  /** Up to 400 days, for the Over time section. */
  days: DayRecord[];
  claude: ClaudeOwnData;
  /** AI analyses. Defined in 12-ai-analyses.md, section 11. */
  ai: AiBundle;
  /** Actions marked with `/claudin done`, with the before and after of 7 days on each side (`05`, section 6). */
  actionsLog: { id: string; markedDoneOn: string; comparison: Comparison }[];
  prices: { verifiedAt: string };
  notVerified: string[];
  diagnostics: Diagnostics;
}

export interface PeriodReport {
  id: '7d' | '30d' | 'custom';
  window: { from: string; to: string; days: number; activeDays: number };
  sessions: number;
  calls: number;
  spend: SpendMetrics;
  performance: PerformanceMetrics;
  safety: SafetyMetrics;
  insights: OwnInsights;
  /** `ratings` per project (N7): only for a project with 20 requests or more in the period; otherwise null. */
  projects: (ProjectReport & { ratings: Record<Pillar, RatingResult> | null })[];
  ratings: Record<Pillar, RatingResult>;
  /** All triggered actions, already in order: the first three are the ones on Home. */
  actions: SelectedAction[];
}

export interface RatingResult {
  rating: Rating;
  /** Up to two sentences (sentence id and the numbers that go into it), in priority order. */
  headlines: { id: string; values: Record<string, number | string> }[];
  /** Ids of the scale findings that triggered, for auditing. */
  findings: string[];
}

export interface ActionGain { kind: 'at-least' | 'up-to' | 'per-10k-base'; pct: number; }

export interface SelectedAction {
  n: number;                                   // number shown
  id: string;                                  // stable identifier in the catalog
  pillar: Pillar;
  scope: 'claude-code' | 'project';
  risk: 'low' | 'medium' | 'assisted';
  gain: ActionGain | null;
  values: Record<string, number | string>;     // numbers that go into the text; `variant` picks the finding's text
  /** Marked as done less than 14 days ago: left out of the numbering (n = 0) and shown under "being followed". */
  following: boolean;
}

export type Comparison =
  | { state: 'early'; daysLeft: number }
  | { state: 'compared'; before: number | null; after: number | null;
      direction: 'better' | 'worse' | 'same' | 'unknown'; thresholdsChanged: boolean };

export interface DayRecord {
  schemaVersion: 1;
  day: string;                                 // YYYY-MM-DD, local day
  /** true when the day has already left Claude's history and will no longer be recomputed. */
  closed: boolean;
  /** 'measured' = computed from the conversations; 'claude-stats' = only the totals Claude keeps. */
  origin: 'measured' | 'claude-stats';
  /** Claude's own counts for the day, when they exist (03, section 2.1). The only data on a 'claude-stats' day. */
  claudeStats: { messages: number; sessions: number; toolCalls: number } | null;
  /** Empty on a day with origin 'claude-stats'. */
  byProject: {
    projectId: string;
    calls: number;
    sessions: number;
    costUsd: number | null;
    tokens: TokenCounts;
    byModel: { model: string; calls: number; costUsd: number | null }[];
    longContextCostUsd: number | null;         // calls with context above 150 thousand
    rereadExtraCostUsd: number | null;         // G6
    helperCostUsd: number | null;              // helper agents
    activeMinutes: number | null;
    waitingMinutes: number | null;             // N10
    userPrompts: number;
    deliveries: number;
    reworks: number;
    publishes: number;
    publishesWithoutCheck: number;
    highImpact: { kind: HighImpactKind; count: number; inUnattendedMode: number }[];
    sensitiveFileEdits: number;
    toolResults: number;
    toolFailures: number | null;
  }[];
  sessionsStarted: number;
  startingWeightMedian: number | null;
  sessionsByMode: Record<string, number>;
  overlappingPublishes: number;                // N13
  /** Snapshot of the settings and the projects, written only on a day when there was a measurement. */
  snapshot: {
    guards: number; broadRules: number; thirdPartyExtensions: number;
    envFilesTracked: number; secretsLikely: number; thresholdsVersion: number;
  } | null;
  /** Last reading of the plan limit on the day. */
  planLimits: PlanLimits | null;
  /** Version of the scale the day was measured with; the before and after warns when it changes between the two sides. */
  thresholdsVersion: number;
}
```

How it stood in M7:

- `locale` is `'pt-BR' | 'en'` (M3.6).
- A day **closes** when the history read finished completely and the day is 2 days old or more (`CLOSE_AFTER_DAYS`). Today and yesterday are measured again on every run. A closed day is never replaced; an open day is replaced by the new measurement, but the old `snapshot` and `planLimits` stay when the new run does not have them.
- `snapshot` is only written in a **global** run: in project scope the snapshot would only cover part of it. The `claude-stats` days only go in where there is no record.
- In project scope, `days` carries only the project's part of each day.

`SpendMetrics`, `PerformanceMetrics`, `SafetyMetrics`, `ProjectReport`, `OwnInsights`, `ClaudeOwnData`, `PlanLimits` and `HighImpactKind` are in `04-metrics.md`, next to each metric. `AiBundle` is in `12-ai-analyses.md`.

The daily record keeps only what is needed for the Over time section and for the before and after of actions (`05-scale-wording-actions.md`, section 6). A metric that is not in it has no history beyond what Claude still keeps.

The interface never computes a metric. It only adds up daily records for the evolution charts and chooses which `PeriodReport` to show.

## 11. Local storage

The only folder the product writes to: `~/.claudin/` (Windows: `%USERPROFILE%\.claudin\`). The `CLAUDIN_HOME` variable changes the location.

```text
~/.claudin/
├── report.html                 latest report
├── last.json                   latest ReportBundle
├── days/YYYY-MM-DD.json        one DayRecord per day; keeps the 400 most recent
├── index.json                  conversation files already read: path, size, date, hash
├── cache/files/<hash>.json     FileRecords of each conversation file that still exists
├── projects.json               projects found and the name the user gave each one
├── report-anonimo.html         report from /claudin anon (the usual report.html does not change)
├── actions.json                actions marked as done, with the date
├── settings.json               language, open the page, default scope and period (M3.6); AI consent, tier, kinds turned off, limits (M8)
├── ai/                         labels, topics, results, translations, hidden findings, usage
└── errors.log
```

Rules:

- **Outside the `ai/` folder**, nothing here has conversation text, code, a command line or a secret value. The `ai/` folder keeps what the AI wrote about the user's work and has its own rules (`12-ai-analyses.md`, section 9). `last.json` and `report.html` carry those texts when the analyses are on.
- (The `license.json` file and its rule were removed when ClaudIn went free and open source.)
- `cache/files/` exists only to speed things up: it can be deleted at any time. An entry for a file that disappeared from Claude's history is deleted on the next sync. The entry is deleted with `$.fs.remove`, allowed by the owner (D28) only inside `~/.claudin/`, by `io/data-dir.ts` with the path guard (`14`, section 3.5). Empty entries from old versions are still ignored.
- `days/` is the product's history. **A closed day is never recomputed or deleted** before 400 days.
- On the first run, the core writes the days that Claude's history still has (about 30) and, further back, the totals from `stats-cache.json` with origin `claude-stats` (`03-data-sources.md`, section 2.1).
- `$.fs.write` is not atomic **[doc]**. `report.html`, `last.json` and `settings.json` are written to `<name>.tmp` and swapped with `$.fs.rename` (D28, `14`, section 3.5). Even so, every file read from `~/.claudin/` goes through `JSON.parse` inside `try`, and an unreadable file is treated as missing and rebuilt.
- Every file has `schemaVersion`, for migrating later.

The mod's `$.store` is not used: the data must also work for the Node substitute and for `claude -p`.

## 12. Sync and time budget

Facts **[doc]**: a hook has a limit on **its own execution time** per event: 40 seconds from version 2.1.339 and 10 seconds before it. Time spent inside a mods API call does not count; time spent in `JSON.parse` does. A hook that exceeds the limit is discarded. `$.clock.after(ms, fn)` calls `fn` once, outside any event and without starting an AI turn; timers stop when the module reloads.

The 30-day history can be hundreds of megabytes, and the speed of the environment the mod runs in is unknown. Therefore:

1. **Incremental.** Only a new or changed file (size or date different from `index.json`) is read. A changed file is reread in full.
2. **In parts.** `io/read-lines.ts` reads each file in chunks of up to 4 MiB and hands out complete lines; a line may span several chunks.
3. **In short steps.** A step reads files until it spends **2 seconds** of wall clock and gives control back. What has already been read stays written in `cache/files/`.
4. **Two paths in an interactive session:**
   - *Little to read* (up to 20 MB pending): the `command.run` hook does everything, generates the report, opens it and returns the summary.
   - *A lot to read* (first time, or weeks without running): the hook immediately returns "Reading your history for the first time. The report opens by itself when it finishes." and the reading continues in steps scheduled with `$.clock.after`, with the progress in `$.ui.status`. When it finishes: writes the report, opens it in the browser and notifies with `$.ui.toast` and `$.ui.log`.
5. **In `claude -p`** (`isInteractive` false): the hook reads for up to 6 seconds of execution, writes, and returns the report if it finished or "Read {pct}% of the history. Run the command again to continue." if it did not.
6. **No concurrency.** A module variable marks a sync in progress; a second `/claudin` only replies with the progress.
7. **Resumable.** If the session closes in the middle, the next `/claudin` continues from where it stopped.
8. **No hidden work.** The mod reads nothing unless the user has run the command. Warming the cache at the start of each session only goes in by owner's decision (D12), if M0 shows there is no other way, and with a notice to the user.
9. **Transparent.** A report generated with an incomplete read carries `diagnostics.syncIncomplete` and the Home screen warns about it.

**The AI analyses come afterwards and delay nothing.** The report with the numbers opens first. The calls to the model run in scheduled steps, each one waiting for the response (that waiting time does not count toward the hook's limit), with the limits in `12-ai-analyses.md`, section 7. In `claude -p`, they run inside the command itself.

The Node substitute repeats the steps until done, without scheduling.

Goals: second run on the same day in under 5 s; first run over the Test 2 history in under 30 s on Node. **Measured in M0**: 131 MB/s of wall clock (250 MB/s of own execution time) reading in bytes with exact resumption, over about 732 MB; the first read of the Test 2 window fits in one hook, in under 6 s. The short steps still apply for slower machines (`observed-format/mod.md`, section 6). If the mod is too slow for a real history (more than 3 minutes the first time), the ways out are in `docs/ROADMAP.md`, M0.

Efficient reading: extract the needed fields and discard the line; never keep content in memory; only handle a giant line without a full `JSON.parse` if measurement shows the need.

## 13. Technology and build

| Item | Decision |
| :- | :- |
| Language | TypeScript, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax`. Relative imports without extension (see section 3, item 1) |
| Product | the `.ts` files in `plugins/claudin/`, loaded directly by Claude Code. **No bundler and no dependency.** Whoever installs it can read everything |
| Fallback | if M0 shows that several files do not load, or load slowly: bundle `hooks/register.ts` and `src/` into a single `hooks/register.js` (ES module, not minified) with esbuild, checking that the functions that receive `$` are still declared with `function` at the top level |
| Report interface | React and TypeScript, compiled by Vite into **one** HTML file (JavaScript and CSS embedded). Charts in our own SVG; no chart library and no animation library, unless justified in `CHANGELOG.md`. `dev/scripts/embed-template.ts` turns this HTML into `src/report/template.generated.ts` |
| Tests | vitest in `dev/` (pure logic, with the Node substitute) and `claude plugin test` in `plugins/claudin/tests/` (wiring with Claude Code, in the real environment) |
| Network | none. The product makes no network calls (`$.http.fetch` is not used). A test fails if `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource` or `sendBeacon` appears in `report-ui/src/` |
| Model | only `io/model.ts`, only with consent, only in the `fast` and `balanced` tiers. A test fails if `$.model.` appears in another file |
| Processes | only `git` (read, with a timeout), `uname`, `mkdir` and the system's file opener |
| Node | only on the development machine (version 22 or newer) |

Scripts in `dev/package.json`:

| Script | Does |
| :- | :- |
| `npm run typecheck` | `tsc --noEmit` over `plugins/claudin/` and `dev/` |
| `npm test` | vitest: unit, golden, privacy, parity, analyses with the fake model |
| `npm run test:mod` | `claude plugin test`, run from inside `plugins/claudin/` |
| `npm run validate` | `claude plugin validate ../plugins/claudin --strict` and checking the `hooks:`, `calls:` and `env reads:` lines against the allow list (`dev/scripts/check-mod.ts`) |
| `npm run build` | compiles `report-ui`, generates `template.generated.ts`, `prices.generated.ts` and `version.ts` |
| `npm run check` | typecheck + test + test:mod + validate + checking that the generated files are up to date |
| `npm run probe` | probe of the real format (M0) |
| `npm run acceptance` | Test 2 acceptance against the local sample, with the AI analyses turned off |
| `npm run eval:ai` | evaluation of the analyses with the real model, over the synthetic set (`12-ai-analyses.md`, section 13.1). **Outside `check`**: it uses the owner's plan and only runs with decision D19 |

In `report-ui/`: `npm run dev` (opens the report with an example bundle from `fixtures/`), `npm run build`, `npm test`.

The version appears in three places and must be the same: `dev/package.json`, `plugins/claudin/.claude-plugin/plugin.json` and `src/version.ts`. `dev/scripts/sync-version.ts` reads from the first and writes to the others.
