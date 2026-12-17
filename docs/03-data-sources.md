# 03 · Data sources

Where ClaudIn takes each piece of data from, what is already confirmed and what needs to be confirmed on the machine before it becomes code. There is only one AI: Claude Code.

## How to read the marks

| Mark | Means |
| :- | :- |
| **[doc]** | Read in the official documentation on 13 or 14/12/2026. Link next to it. |
| **[teste2]** | Observed on the product owner's machine during Test 2 (window from 07/12 to 13/12/2026, Claude Code with the Opus 5.5 model). |
| **[terceiros]** | Described by third parties who studied the files. Format not documented by the vendor; it may have changed. |
| **[hipótese]** | A reasonable assumption, with no source. |
| **[confirmar]** | Depends on a test on the machine in M0. |

Everything that is **[terceiros]**, **[hipótese]** or **[confirmar]** goes through the probe (section 5) before it becomes code. The history format is not a public contract: it changes without notice between versions. That is why the reader counts what it did not recognize instead of failing.

The sources are of three kinds:

1. **Conversation history** (section 1): the basis of almost everything. ClaudIn recomputes from it.
2. **What Claude itself already computes and stores** (section 2): statistics, `/insights` data, plan limits. ClaudIn rereads and presents them.
3. **The project** (section 4): git, `.env` files and secrets.

The deterministic core uses all three and never stores content. The AI analyses layer uses one more slice of the history, **what the user typed** (section 1.8), only with consent, and sends it to the user's own Claude (`12-ai-analyses.md`).

---

## 1. Claude Code conversation history

### 1.1 Where it is

| Item | Path | Source |
| :- | :- | :- |
| Configuration folder | `~/.claude` (Windows: `%USERPROFILE%\.claude`) | **[doc]** [claude-directory](https://code.claude.com/docs/en/claude-directory.md) |
| Relocation | the `CLAUDE_CONFIG_DIR` variable changes the configuration, history and plugins folder | **[doc]** same |
| Conversation | `projects/<project>/<session>.jsonl` | **[doc]** same |
| Subagents | `projects/<project>/<session>/subagents/` (same format as the conversation) | **[doc]** same |
| Large tool outputs | `projects/<project>/<session>/tool-results/` | **[doc]** same |
| Conversations set aside | `<session>.orphaned-<date>-<suffix>.jsonl` and `<session>.jsonl.superseded-<date>` | **[doc]** same |
| Typed prompts | `history.jsonl` | **[doc]** same |
| Usage totals | `stats-cache.json` | **[doc]** same |
| `/insights` data | `usage-data/` | **[doc]** [commands](https://code.claude.com/docs/en/commands) for `report.html`; the rest **[terceiros]** |
| State and personal MCP servers | `~/.claude.json` | **[doc]** same |
| Plugins | `plugins/installed_plugins.json`, `plugins/known_marketplaces.json`, `plugins/cache/<marketplace>/<plugin>/<version>/` | **[doc]** [plugins/loading](https://code.claude.com/docs/en/plugins/loading.md) |

Retention **[doc]**: conversation files are deleted when they get older than `cleanupPeriodDays` (default 30 days, minimum 1). Measurement only sees what is still on disk. That is why ClaudIn keeps its own daily record (`02-architecture.md`, section 11).

Plain text **[doc]**: the history is not encrypted. Everything that went through a tool is there, including the contents of a `.env` file the AI may have read. That is why the reader never copies content out of the process.

The name of the `<project>` folder is the working path with the separators replaced by hyphens (example from the documentation: `/home/user/work/my-repo` becomes `-home-user-work-my-repo`). The replacement loses information. **Do not try to rebuild the path from the folder name**; use the working folder field recorded inside the lines.

### 1.2 Which files to open

1. Root: `CLAUDE_CONFIG_DIR` if it exists, otherwise `<home>/.claude`.
2. Conversations: `projects/*/*.jsonl`. Ignore names that contain `.orphaned-` or `.superseded-`.
3. Subagents: `projects/*/*/subagents/**/*.jsonl`.
4. Listing is done folder by folder: `$.fs.list` is not recursive.
5. Open only files that are new or changed since the last sync (`02-architecture.md`, section 12).
6. Do not open `tool-results/`, `history.jsonl`, `file-history/` or `paste-cache/`: they have no token counts and they have content.

### 1.3 Line format

Each line is a JSON object. What is known:

| Fact | Mark |
| :- | :- |
| The same model call appears in several lines with the same `message.id`; it must be counted once per `message.id`. In Test 2 there were 314 duplicated lines for 341 calls. | **[teste2]** |
| Subagent files are kept separate from the conversation file. | **[teste2]** **[doc]** |
| There is a usable `permissionMode` field to know the permission mode of the sessions. | **[teste2]** |
| A tool request and its result are linked by `tool_use_id`. In Test 2, 8 requests had no result. | **[teste2]** |
| A terminal command is in `input.command` of the `Bash` tool. | **[teste2]** |
| A background command only records the launch; there is no valid duration. | **[teste2]** |
| Possible permission mode values: `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`. | **[doc]** [permission-modes](https://code.claude.com/docs/en/permission-modes.md) |
| Common line fields: `type`, `uuid`, `parentUuid`, `timestamp` (ISO 8601 in UTC), `sessionId`, `cwd`, `gitBranch`, `version`, `isSidechain`. | **[terceiros]** |
| Conversation line types: `user`, `assistant`, `system`, `attachment`. Control types: `mode`, `last-prompt`, `ai-title`, `file-history-snapshot`, `permission-mode`, among others. | **[terceiros]** |
| An `assistant` line wraps the API response in `message`: `message.id`, `message.model`, `message.content[]` (`text`, `thinking`, `tool_use` blocks), `message.usage`. | **[terceiros]** |
| `message.usage` has `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`, and a `cache_creation` object with `ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`; also `service_tier` and `speed`. | **[terceiros]** |
| `requestId` identifies the API call and is `null` in synthetic error lines (`isApiErrorMessage`). | **[terceiros]** |
| `isSidechain: true` in every line of a subagent file; absent in the main files. Subagent path: `<session>/subagents/agent-<name>-<hash>.jsonl`, with an `agent-*.meta.json` next to it. | **[terceiros]** |
| Compaction: a `system` line with `subtype: "compact_boundary"` and `compactMetadata` (`preTokens`, `postTokens`, `durationMs`, `trigger`), followed by a `user` line with `isCompactSummary`. | **[terceiros]** |
| A `system` line with `subtype: "turn_duration"` and `durationMs` closes a turn, but appears in few files. | **[terceiros]** |
| Tool result: a `user` line with a `tool_result` block (with `tool_use_id` and, when it fails, `is_error`) and a sibling field `toolUseResult` with the structured output. | **[terceiros]** |

Source of the **[terceiros]** items: an analysis of 1,107 transcripts from versions 2.1.168 to 2.1.197 published at [lamhiep.com](https://lamhiep.com/posts/claude-code-transcript-anatomy/), and schema descriptions at [claude-dev.tools](https://claude-dev.tools/docs/jsonl-format). The development machine uses a newer version; confirm.

### 1.4 Reading rules

1. **One call, once.** Deduplication key: `message.id`. It applies to all files together, because a resumed conversation can repeat old lines in a new file. When there is more than one line with the same `message.id`:
   - join the `tool_use` blocks from all the lines (each line usually carries one block);
   - for `usage`, use the largest value of each field among the lines (partial lines may carry a smaller output). The probe says whether the values differ; if they never differ, simplify to "first occurrence";
   - instant of the call (`at`): the largest `timestamp` among the lines.
2. **Only counts as a call** an `assistant` line that has `message.usage` and is not a synthetic error. API error lines are not calls.
3. **Subagent**: a call coming from a file in `subagents/` or with `isSidechain: true`. It belongs to the parent conversation (the `<session>` folder above `subagents/`).
4. **Window**: the call goes in if `at` is inside the window. The conversation appears in the period if it has at least one call in it.
5. **Ongoing conversation**: it goes into the measurement. Only the conversation given in `--exclude-session`, a development option of the Node substitute, is left out. The Test 2 acceptance runs without it.
6. **Tool pairing**: a `tool_use.id → result` map. The end of the tool is the `timestamp` of the result line. No result: `endedAt = null` and it adds to `diagnostics.unpairedToolUses`. `failed` comes from the result's error mark, if it exists (Q20).
7. **Background**: if `input.run_in_background` is true, `background = true` and `endedAt = null`.
8. **Permission mode**: record each value observed per conversation. Exactly where the field appears is a probe question (Q3).
9. **Invalid line or unknown type**: count it in `diagnostics` and move on. Never interrupt the reading. The last line of a file in use may be half-written: ignore it without counting it as invalid.
10. **Normalized tokens**:
    - `input = usage.input_tokens`
    - `cacheRead = usage.cache_read_input_tokens`
    - if `usage.cache_creation` exists: `cacheWrite5m = ephemeral_5m_input_tokens`, `cacheWrite1h = ephemeral_1h_input_tokens`
    - if it does not exist: `cacheWrite5m = usage.cache_creation_input_tokens`, `cacheWrite1h = 0`, and a note in `diagnostics.notes` saying that the cache validity could not be separated
    - `output = usage.output_tokens`
11. **Edited file**: from an editing tool (`Edit`, `Write`, `MultiEdit`, `NotebookEdit`), read the path only to classify its kind (`04-metrics.md`, section 6.4) and discard it.

### 1.5 Permission settings

Files and precedence **[doc]** ([settings](https://code.claude.com/docs/en/settings.md)):

| Scope | File |
| :- | :- |
| User | `~/.claude/settings.json` |
| Shared project | `<working folder>/.claude/settings.json` |
| Local project | `.claude/settings.local.json` |
| Managed by the organization | varies by system. It is not read from the files; inside Claude Code, `$.settings.read({ source: 'policy' })` returns whatever is in force (section 2.4) |

Points that change the reading **[doc]**:

- **Lists add up.** `permissions.allow`, `permissions.ask` and `permissions.deny` from all files apply together. The reader joins the lists and keeps the origin of each rule.
- **Where the local file lives.** Since version 2.1.211, inside a git repository `settings.local.json` is read and written at the repository root (in a worktree, at the root of the main checkout). It sits next to `settings.json` when the folder is not a git repository, when the repository root is the user's home folder, and on Windows. Read both possible places and join them.
- **Default mode.** `permissions.defaultMode` with the value `auto` or `bypassPermissions` only applies in user or managed settings; in a project file it is ignored.
- **Evaluation order** ([permissions](https://code.claude.com/docs/en/permissions.md)): deny, then ask, then allow. An ask rule that matches makes the AI ask even if there is a more specific allow rule, including in auto mode.
- **Syntax.** `Tool` or `Tool(content)`, for example `Bash(git push *)`. The `:*` suffix is equivalent to a wildcard at the end.
- **A rule is not a security barrier.** The documentation itself warns that a rule covers the usual form of the command; variations such as `/bin/rm` or `git -C . push` slip through. The product never calls a rule "guaranteed protection".

Broad rule (`broad = true`, decision D30 of 14/12/2026): a rule in `allow`, for a terminal tool (`Bash`, `PowerShell`), whose content ends in a wildcard (`Bash(npm run *)`, `Bash(git add:*)`, `Bash(ls:*)`), or the whole tool (`Bash`, `Bash(*)`). In Test 2 this gives 20 of the 59 rules, the same as the manual count.

Broad and dangerous rule (`risky = true`, kept separately for the scale): allows a whole program with any argument (`Bash(rm *)`, `Bash(rm:*)`) or the whole tool, when the program is in this list: `rm`, `git`, `python`, `python3`, `node`, `bash`, `sh`, `zsh`, `curl`, `wget`, `docker`, `sudo`, `ssh`, `scp`, `npx`, `pnpm`, `npm`, `yarn`, `bun`, `chmod`, `chown`, `mv`, `dd`, `kubectl`, `aws`, `gcloud`, `psql`, `supabase`. In Test 2 there are 4.

A rule's program name is only kept if it is in the dangerous list or in the list of known programs (`KNOWN_PROGRAMS`); the rest becomes `(outro)`, because a custom script may carry a client's name. The local file is read next to `settings.json` and at the root of the git repository (the folder above that has `.git`), and each file goes in only once, even with several conversations in the same repository.

Guards counted: deny rules, ask rules and `sandbox.enabled` true. `PreToolUse` hooks do **not** count as a guard, because the program has no way to know whether the hook blocks anything; they go in as an extension that sees tool data (section 1.6). In Test 2 the guard count was zero even with third-party hooks installed.

### 1.6 Extensions

| Kind | Where to look | Mark |
| :- | :- | :- |
| Personal MCP servers | `~/.claude.json` | **[doc]** location; exact keys **[hipótese]** (`mcpServers` at the top and inside each project) |
| Project MCP servers | `<project>/.mcp.json` | **[doc]** |
| Installed plugins | `plugins/installed_plugins.json` (each installation with `scope`, `installPath`, `version`) and `enabledPlugins` in the settings files, in the format `"<plugin>@<marketplace>": true` | **[doc]** |
| Personal and project skills | `~/.claude/skills/<name>/SKILL.md`, `<project>/.claude/skills/<name>/SKILL.md` | **[doc]** |
| Hooks | the `hooks` key in the settings files (event → list of `matcher` + `hooks[]`), and `hooks/hooks.json` inside each enabled plugin (which can also declare a mod, in the `modules` key) | **[doc]** [hooks](https://code.claude.com/docs/en/hooks.md) |

Origin (`Extension.origin`):

- `vendor`: a plugin whose marketplace has one of the official names (`claude-plugins-official`, `claude-code-marketplace`, `claude-code-plugins`, `anthropic-marketplace`, `anthropic-plugins`, `agent-skills`, `anthropic-agent-skills`, `life-sciences`, `knowledge-work-plugins`, `claude-for-legal`, `claude-for-financial-services`, `financial-services-plugins`, `first-party-plugins`, `claude-tag-plugins`) **[doc]** [plugins/security](https://code.claude.com/docs/en/plugins/security.md).
- `own`: a skill or hook defined inside the project itself (there is no way to prove authorship; use `own` only for what is in `<project>/.claude/` and `unknown` for the rest).
- `third-party`: every plugin from another marketplace, every MCP server that is not the vendor's, every hook whose command points to another tool's folder.

`seesToolData = true` for a hook registered on a tool event (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`) and for **every plugin that declares a mod**: a mod runs without isolation and can observe every request **[doc]**. ClaudIn itself is a mod; it appears in the list with the sentence "this is this report" and does not go into the third-party count.

Count of third-party extensions (rule that matched the machine in M4, 14/12/2026): one item per MCP server (from the top of `~/.claude.json`, from the ones it ties to the folders of the period's conversations, and from the project's `.mcp.json`), one per plugin outside the vendor's catalog, one per standalone skill and one per set of hooks. Hooks are grouped by the first-level folder in the home folder that the command mentions (`~/.tool/...`, `$HOME/.tool`, absolute path in the home folder); those that mention no folder at all (commands written directly in the settings, such as a system notification) form **one** single item, with no name, with origin `unknown`. In Test 2: 4 MCP servers, no third-party plugin (the two installed are from the vendor's catalog), 1 skill and 2 sets of hooks = 7. The manual report counted 6 (three servers and one plugin); the difference is in how servers and plugins are counted, not in the total's band.

Never print values from `~/.claude.json`, from `.mcp.json` or from `env` blocks: that is where API keys usually live. Only server names.

### 1.7 Reading in parts inside the mod

In the mod, `$.fs.read(path, { offset, length })` reads at most 4 MiB per call, with `offset` and `length` in **bytes**, and returns **text** **[doc]**. A conversation file easily exceeds 4 MiB and a single line can be several megabytes.

Recommended algorithm (`io/read-lines.ts`, with the pure part in `util/lines.ts`), the same in Claude Code and in the Node substitute:

1. Read fixed-size chunks at fixed positions: `0`, `4 MiB`, `8 MiB`, and so on, up to the size reported by `stat`.
2. Join the text left over from the previous chunk with the new chunk, split by `\n`, hand out all lines but the last, and keep the last one as leftover.
3. At the end of the file, the leftover is the last line: hand it out if it is valid JSON; otherwise ignore it.
4. The leftover lives only in memory and is never written.

Why fixed positions: it does not require counting bytes of already decoded text. The cost is that the cut may fall in the middle of a multi-byte character (accented letter, emoji). This only spoils one character **inside a text** of the line; the JSON structure is all ASCII and stays valid, and the fields ClaudIn uses (identifiers, instants, model and tool names) are ASCII. The only field that may have an accent is the working folder, and the conversation uses the predominant folder, so a spoiled value does not create a new project: a path containing the replacement character (U+FFFD) is ignored in the choice.

**Seen in M0** (Q27): a cut in the middle of a character returns U+FFFD at the edge, with no error; the algorithm above holds. An alternative also proven: read with `{ as: 'bytes' }` (returns `{ base64 }`), decode with `Uint8Array.fromBase64` and `TextDecoder`, and start the next chunk right after the last `\n` **in bytes**, which removes the spoiled character. A `length` above 4 MiB is refused.

Mandatory test: a synthetic file with a line larger than a chunk, with accented characters exactly at the boundaries, read with 64-byte chunks to force the case.

### 1.8 What the user typed

Only the AI analyses layer uses this (`12-ai-analyses.md`, section 4). It is the text the person wrote to Claude: a conversation line of type `user` whose content is their text.

What is **not** a user request, even though it also appears in a `user` line **[terceiros]**:

| Case | Reported signal |
| :- | :- |
| Tool result | content with a `tool_result` block |
| Compaction summary | `isCompactSummary` |
| System or support line | `isMeta` |
| Command typed with `/` and its output | text wrapped in command tags |
| Text injected by a hook or by Claude Code itself | system reminder tags |
| Line from a helper agent file | `isSidechain` |

**Seen in M0** (Q30, `observed-format/claude-code.md`, section 10): the `user` line carries `origin.kind` (`human`, `peer`, `task-notification`, `coordinator`, `auto-continuation`) and `promptSource` (`typed`, `suggestion_accepted`, `queued`, `system`). The text typed by the person is the `user` line of a main file with `origin.kind` = `human` and `promptSource` = `typed` or `queued`, without `isMeta`, without `isCompactSummary` and without a `tool_result` block; only `text` blocks count. `suggestion_accepted` is a suggestion written by Claude that the person accepted: it is **left out** by default, because they did not type it. A line without `origin` is not a request. The cases in the table above remain excluded.

All of this is **[terceiros]** and decides whether the analysis is any good: if a tool result or injected text passes as a user request, the model receives content it should not. That is why question Q30 requires a count of each case, and **without a clear answer the labels step does not go in**.

Reading rules:

1. The text is extracted in memory by `ai/excerpts.ts`, already with the size cuts from `12`, section 4.2.
2. It does not go into `FileRecords`, into the read cache or into any file.
3. The deterministic core still keeps only the **instant** of each request (`TimelineEvent`), as before.

---

## 2. What Claude itself already computes

General rule: **ClaudIn never runs a Claude command on the user's behalf nor calls the AI.** It reads what is already recorded. When data is missing (for example, the user never ran `/insights`), the report explains how to generate it and goes on without the section.

### 2.1 Usage totals: `stats-cache.json`

It exists and is cited in the documentation as the source of the totals **[doc]**. Fields **[terceiros]**, to be confirmed (Q26):

| Field | Reported content |
| :- | :- |
| `version`, `lastComputedDate` | format version and up to which day it was computed |
| `totalSessions`, `totalMessages`, `firstSessionDate` | totals since first use |
| `longestSession` | the longest conversation |
| `hourCounts` | how many conversations started in each hour of the day |
| `dailyActivity[]` | per day: `date`, `messageCount`, `sessionCount`, `toolCallCount` |
| `dailyModelTokens[]` | per day and per model, one aggregated token number |
| `modelUsage{}` | per model: `inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `webSearchRequests`, `costUSD`, `contextWindow` |

Uses:

1. **Evolution before ClaudIn.** On the first run, the days before the history that still exists become daily records with origin `claude-stats`, only with the counts of messages, conversations and tools. No cost and no split by project: the file does not have that.
2. **"Since you started".** Date of first use, total conversations, most used time of day.
3. **Cross-check.** Compare the count of conversations per day with ClaudIn's measurement and note any large difference in `diagnostics.notes`.

Checked on the Mac in M6: version 2, the fields above plus `totalSpeculationTimeSavedMs`; `lastComputedDate` stuck in February, with 20 days before the history that still exists. Read in `parse/claude-stats.ts`: a field of the wrong type counts as null; `hourCounts` only with hours from 0 to 23.

Cautions: it is reported that the file survives the 30-day cleanup, but it may be out of date (`lastComputedDate`) or be rebuilt, losing the past. Treat it as an approximation, always labeled on screen as "Claude's own count". Never derive cost from `dailyModelTokens`: it does not separate token types.

### 2.2 `/insights` data: `usage-data/`

What the documentation guarantees **[doc]**: `/insights` generates an HTML report about the way of working (projects, friction points, suggestions), analyzes up to 200 conversations, writes to `~/.claude/usage-data/report.html` and to dated copies, uses tokens from the plan, does not run in a cloud session and is deleted along with the rest of the history.

What third parties describe **[terceiros]**, to be confirmed (Q17 to Q19):

| File | Reported content |
| :- | :- |
| `usage-data/session-meta/<session>.json` | numbers per conversation, computed without AI: start, duration, number of messages, usage per tool, languages, commits and pushes, lines added and removed, files changed, user interruptions, user response times, tool errors by category, use of subagents, MCP and web. It also carries the conversation's first request, which is **content** |
| `usage-data/facets/<session>.json` | what Claude's AI concluded about the conversation, stored so it is not recomputed. **Closed-list** fields: goal categories, outcome (achieved, partly, not achieved), Claude's helpfulness, session type, satisfaction, friction types, main success. **Free-text** fields: goal, friction detail, summary |
| `usage-data/report.html` | the assembled report, in English |

How ClaudIn uses it, in the "What Claude says" section:

1. **Closed-list fields**: translated by a fixed table (`report/messages/`, in both languages) and shown in charts: what you asked for most, how it ended, where it got stuck, how much Claude helped. A value that is not in the table shows up as "other" and is counted in `diagnostics`.
2. **`session-meta` numbers**: serve as a cross-check and complement for our own insights (interruptions, tool errors, lines written) when the raw history of that conversation has already been deleted. **Version 1 (M6): not read.** The file carries the conversation's first request and the project path, and ClaudIn does not use its numbers yet; reading only the numeric fields is left for when an insight needs it.
3. **Free text**: with consent for the AI analyses, the user's own Claude translates and simplifies these texts (analysis I10 of `12-ai-analyses.md`). Each text is translated once. Without consent, the free text stays out, and the section shows the date of Claude's last report and a button to open the original. The translated text talks about the user's work and may mention a client: it disappears in anonymous mode.
4. **The conversation's first request**: never read from here. What the user typed comes from the history, with the cuts and cleanup of `12`, section 4.
5. **No data**: the section teaches how to run `/insights` once and explains that it uses a little of the plan.

The `report.html` is not interpreted: its structure can change in any version.

### 2.3 Plan limits

`$.session.usage()` returns the context window usage and the plan limits **[doc]** ([mods API](https://code.claude.com/docs/en/plugins/mods/api.md)). Checked shape (Q24, M6): `rateLimits: [{ kind, percentUsed, resetsAt? }]`, with `kind` equal to `five_hour`, `seven_day` or `spend_limit`. It comes empty in `claude -p` and outside a subscription. It is Claude Code that answers; ClaudIn does not talk to Anthropic.

Use: "Plan limit" block in the Token use section (insight A4). If the call fails or comes back empty, the block disappears and the `plan-limits` item goes into "not checked".

Each reading is stored in the day record (percent used and time of the reading), so the Over time section can show how the limit moved.

### 2.4 Settings in force

`$.settings.read()` returns the settings from all sources already combined; with `{ source }` it returns one source (`user`, `project`, `local`, `flag`, `policy`); with `{ key }`, one top-level key (version 2.1.304 or newer) **[doc]**.

Use: read `policy` to know whether there are rules imposed by an organization (it takes the `managed-settings` item out of "not checked") and check the default mode in force. **The main source of the rules is still reading the files** (section 1.5): it applies to all projects in the period, not only the one in the open session, and gives the same number in Claude Code and in the tests.

### 2.5 Claude's screens and ClaudIn's reinterpretation

Checked in the documentation on 14/12/2026 ([costs](https://code.claude.com/docs/en/costs), [commands](https://code.claude.com/docs/en/commands)).

| Claude screen | What it shows | In ClaudIn |
| :- | :- | :- |
| `/usage` (aliases `/cost` and `/stats`) | estimated session cost; plan limit bars; activity statistics; "what weighs most" by skill, subagent, plugin and MCP server, with one tip per line; looping tasks; 24-hour or 7-day view; the `f` key that applies part of the tips | **recomputes** the same subjects from the history (the screen does not save the result), in money and as a share of cost: A1, A2, A3, A5. Plan limit through 2.3 |
| `/insights` | HTML report about the way of working. It comes out in English even with another language configured, according to user requests from 2026; they are listed as closed and it was not possible to confirm whether this changed (Q36) | the "What Claude says" section (2.2), with the labels translated by table and the texts by the user's AI |
| `/context` | grid of what takes up the context right now, with suggestions | "starting weight" of each new conversation (G5, N15); the action says to run `/context` to see the composition |
| `/doctor` (alias `/checkup`) | check of the installation, with fixes applied after confirmation | becomes an action step when the starting weight is high or there is an unused extension |
| `/security-review` | reviews the changes on the current branch looking for flaws | cited under "not checked": ClaudIn does not look at the code |
| `/permissions` | allow, ask and deny rules | source of the safety metrics and destination of the action steps |

Watch out for the `/usage` trap: each line of "what weighs most" says what share of usage the tip applies to, not how much it saves, and the shares overlap (they may add up to more than 100%) **[doc]**. In Test 2 the screen showed 64% next to subagents and direct measurement gave 7.6%. **ClaudIn never copies a number from that screen.**

---

## 3. Questions the probe needs to answer

| # | Question | Decides |
| :- | :- | :- |
| Q1 | Do lines with the same `message.id` carry the same `usage`? In how many cases does it differ? | deduplication rule |
| Q2 | Do `usage.cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens` exist? | cost precision |
| Q3 | Where is the permission mode: a line field (in which type) or a `permission-mode` control line? | S1 |
| Q4 | Real path of the subagent files and presence of `isSidechain`. | G3 |
| Q5 | How compaction appears and what fields it has. | G6, P5 |
| Q6 | How often does `turn_duration` exist? | P1, P2 |
| Q7 | Input fields of the `Bash` tool (`command`, `run_in_background`, `timeout`) and keys of `toolUseResult` per tool. | P4, S4 to S6 |
| Q8 | Does each content block become a line with its own `timestamp`? | model time |
| Q9 | Are there `assistant` lines without `usage` or with a synthetic model? How many? | call count |
| Q10 | Is the file name equal to the `sessionId`? Does a resumed conversation duplicate `message.id` in another file? | global deduplication |
| Q11 | Keys of `~/.claude.json` that store MCP servers (key names only). | S7 |
| Q12 | Shape of `installed_plugins.json` (key names only). | S7 |
| Q13 | Shape of the `hooks` key in the settings files. | S7 |
| Q14 | What the `session-owner` field seen in Test 2 is. | curiosity; may help in S1 |
| Q15 | Model names that appear in `message.model`. | price table |
| Q16 | List of the most frequent tool names (names only). | classification table |
| Q17 | What exists in `usage-data/`: folder and file names, quantity, dates. | 2.2 |
| Q18 | Keys and types of a `session-meta/*.json`. Is the file name the conversation identifier? | A6, N5, N6, N9 |
| Q19 | Keys and types of a `facets/*.json`. For the closed-list fields, the distinct values. For free text, only type and size range. | A6 |
| Q20 | Does the tool result carry an error mark? In what share of the results? | N9 |
| Q21 | How does a user interruption (Esc key, stop) appear? | interruption count, as a complement to N5 and N6 |
| Q22 | Does the history record the effort or reasoning level of the request? In which field? | N8 |
| Q23 | Can a call be attributed to a skill, a plugin or an MCP server? And can one know that a call was made by Claude itself in the background (summary, title, suggestion, compaction)? | A2, N14 |
| Q24 | Shape of `$.session.usage()`: names and types of the plan limit fields (session, week, per model, reset time). | A4 |
| Q25 | `$.settings.read({ source: 'policy' })` on this machine: key names only. | S, "not checked" |
| Q26 | `stats-cache.json`: keys, `lastComputedDate`, how far back `dailyActivity` goes, and whether it survives the cleanup. | Over time |
| Q27 | Inside the mod: megabytes per second reading and interpreting the sample; behavior of `$.fs.read` in the middle of a character; whether `Date.now`, `getTimezoneOffset` and `TextEncoder` exist; whether `/` works as a separator on Windows; whether `$.fs.write` creates the missing folders; whether there is a way to delete a file; whether the file opener works; how long Claude Code takes to load the mod with all the files and with the report template embedded; whether `claude -p "/claudin-spike"` runs without spending tokens. | 02, sections 3, 7, 11 and 12 |
| Q28 | Is there an identifiable loop or scheduled task line (`/loop`, routine) in the history? | A3 |
| Q29 | In a conversation with several agents at the same time, can one know how many ran in parallel (overlapping instants across files)? | N13 |
| Q30 | How to separate what the user typed from everything else that appears in a `user` line (section 1.8)? Count of each case, with field names only. | labels step of the AI analyses |
| Q31 | `$.model.complete` with the `haiku` model: does it answer? How fast? Does it return `usage`? Does it accept `prompt` in blocks with `cache`? Is the value `sonnet` accepted? And does it work in a test profile (its own `CLAUDE_CONFIG_DIR`) after the owner logs into it? **With invented text, never with real history, and only with decision D19.** | `12`, sections 2 and 13.1 |
| Q32 | How much one call weighs on the plan limit: read `$.session.usage()` before and after five calls with invented text. | meter and notice to the user |
| Q33 | Do the calls the mod makes to the model appear in the conversation history (`.jsonl` file)? | avoid counting the usage twice |
| Q34 | A pane opened by a command: does it appear in a narrow terminal, in the app and in VS Code? Do buttons respond to keys and clicks? Does a text field accept a paste? Does what is typed in the field stay out of the conversation file (test with invented text and search for it)? | consent, settings (the license key pane was removed when ClaudIn went free and open source) |
| Q35 | Can a page opened from disk reload itself under the report's isolation policy? | the loading page (D38); until 1.0.1, the "analyzing" blocks |
| Q36 | With `/config language=portuguese`, does `/insights` start writing in Portuguese? A two-minute test, done by the owner. | if so, translation (I10) is only needed for old texts |

---

## 4. Projects and worktrees

The report's "project" unit is the repository, not the conversation's working folder. Reason: orchestrators that run several agents create one worktree per agent from the same repository; grouping by working folder would spread one project across dozens of "projects".

Rule (`io/git.ts` for the calls, `store/projects.ts` for the logic):

1. Gather the distinct working folders of all conversations in the periods.
2. For each folder that still exists, ask git what the repository's common directory is (`git -C <folder> rev-parse --git-common-dir`) and use the folder that contains that directory as the project's identity. Worktrees of the same repository fall into the same project.
3. A folder that no longer exists or is not a repository: the project is the folder itself.
4. Displayed name: whatever is in `projects.json` (the user can rename by editing the file; the report explains how); otherwise, the last segment of the path. In anonymous mode: "project 1", "project 2", in order of cost.
5. `projectId`: `projectIdOf` (8 characters of the short hash of the identity path, the same as the scope in `docs/13`). The identity uses the real path that git returns; the session's folder written through a shortcut (`/var` → `/private/var` on macOS) also goes into the scope (M5). It is what goes into the daily records. The full path stays only in `projects.json`.
6. Always run `git` with a short timeout (5 s) and without any network operation (`fetch`, `pull`, `push` and `ls-remote` are forbidden).

What is read per project, without depending on the history: deliveries and rework through `git log`, secrets in tracked files and tracked `.env` files. Details in `04-metrics.md`.

---

## 5. Probe

It is the project's first code task (M0). It has two parts.

**a) `probe`, through the Node substitute** (`npm run probe` in `dev/`). Answers Q1 to Q23, Q26 and Q28 to Q30 without showing content. Output: `docs/observed-format/claude-code.md`, which may go into the repository. Strict rules:

1. **Only names, types and counts.** For each line type: how many lines, the set of top-level keys, and for relevant nested keys (`message`, `message.usage`, `usage.cache_creation`, `toolUseResult`), the set of keys.
2. **Values only from closed-list fields.** Listing the distinct values of these fields is allowed: `type`, `subtype`, `permissionMode`, `message.model`, `version`, `stop_reason`, `service_tier`, `speed`, `userType`, `isSidechain`, tool names (`message.content[].name`), content block types and the closed-list fields of the facets. For any other text field, only the type and size ranges.
3. **Nothing from `~/.claude.json`, `.mcp.json` or settings beyond key names.**
4. **Limited sample.** The 20 most recent conversation files, plus those in the Test 2 window; up to 20 `session-meta` and `facets` files.
5. **Direct answers.** The file ends with the table of questions answered with numbers.

**b) Test mod** (`dev/spike/`). A minimal mod, outside the final plugin, with a `/claudin-spike` command that answers Q24, Q25, Q27 and Q31 to Q35 and writes the result to `docs/observed-format/mod.md`: only numbers, key names and yes or no. Q36 is answered by the owner, looking at their own report. It also proves the design of `02-architecture.md`, section 3: several `.ts` files, `$` passed to an imported function, and the output of `claude plugin validate`.

Before saving either file, read what was generated and confirm there is no client name, conversation excerpt, path that identifies a client or any secret value. Project folder paths must be replaced by `<projeto-1>`, `<projeto-2>`.

---

## 6. Retention and frozen sample

The Test 2 acceptance numbers come from conversations from 07/12 to 13/12/2026. With the default 30-day retention, these files start being deleted around **06/01/2027**.

For acceptance to stay reproducible:

1. Ask the product owner for permission (decision D4). The sample contains work conversations, including from a client project.
2. With permission, copy the conversation and subagent files modified since 07/12/2026 to `~/.claudin-dev/amostras/teste2/`, keeping the `projects/…` structure. That folder stays **outside** the repository.
3. Acceptance runs with `--home` pointing to a folder that has `.claude/projects` linked to the sample.
4. The sample is never copied into the repository, never attached to anything and never leaves the machine. When the product is accepted, delete the sample and record it in `CHANGELOG.md`.

If permission does not come, run acceptance directly over `~/.claude` before 06/01/2027 and keep only the resulting `ReportBundle`.

---

## 7. What is not a source

- **Other AIs** (Codex, Gemini, Cursor and others): they are neither read nor detected. They are in `11-ideas-for-later.md`.
- **Usage outside this machine** (chat, phone, another computer, cloud session): it leaves no history here. The report says so under "not checked".
- **The real bill**: ClaudIn does not know how much the user pays. It shows equivalent cost at list price and the plan limit, when available.
- **The network**: no data source comes from the internet. The price table is embedded and dated.
