# Observed format: the mod inside Claude Code

M0 proof, done on 2026-12-14 with the test mod `dev/spike/` (`claudin-spike`), loaded only with `--plugin-dir`. Claude Code 2.1.346, Linux (Ubuntu, kernel 6.8), a machine with no display (no `DISPLAY`, no browser). Nothing was installed in the user profile and Claude's settings were not changed. Everything the mod wrote stayed in `~/.claudin/spike/`.

> `dev/spike/` was archived outside the repository in A4 (`docs/15-open-source.md`). Its paths are kept here as a record of the proof.

Legend: **proven** (ran in a probe run), **not proven here** (depends on a display or on the owner; script in section 9), **divergence** (the machine contradicts the documents; the fix was recorded in the project log, now `CHANGELOG.md`).

## 1. Loading and validation

| Item | Result |
| :- | :- |
| Several `.ts` files with relative `import` | **proven**. 12 files, three folder levels. |
| `export function f($)` in another file, and `f` passing `$` on to a third one, in another file | **proven**. Validation accepts it and shows the chain: `$.fs.read (via readBench, listHistory, …)`. |
| `claude plugin validate` lists hooks and calls | **proven**. The notes carry `hooks:`, `calls:`, `env reads:` and `env writes:` per module file. `--json` gives the same thing in `contents[].notes`. |
| Extension in the `import` | **divergence**. Validation type-checks with its own configuration, not with the plugin's `tsconfig.json`, and reports TS5097 on every `import './x.ts'`. Without the extension (`'./x'`), there is no warning and the module loads. With `.js` it also loads. Adopted: **relative import without extension**. |
| `$.model.fork` appearing in `calls:` | **divergence**. When the request to `$.model.complete` is a variable (built earlier, passed to a helper), validation lists `$.model.fork` among the calls. With the literal object written inside `$.model.complete({ … })`, the list shows only `$.model.complete`. This becomes a rule for `io/model.ts` and is checked by the allowlist. |
| Type of the `on` parameter | Without `import type { On } from 'claude-code'`, validation reports TS7006. With it, zero type warnings. |
| `--strict` | With the type of `on` and no extension in the `import`, `claude plugin validate --strict` passes (warnings from the plugin directory remain: README, LICENSE, icon, which belong to M12). |
| Type declarations | They are only written to `.claude-plugin/types/` in an interactive session with `--plugin-dir`. That session stopped at the folder trust question, which **was not accepted** (accepting writes settings). Used in the meantime: the public declaration (`mods/types/claude-code.d.ts` from the Claude Code repository), copied to `.claude-plugin/types/claude-code/index.d.ts`, which is in `.gitignore`. The compile test `dev/test/guards/host-compat.ts` proves that its `$` works where a `Host` is expected. **Redo with the declaration written by the machine** when the owner opens the interactive session. |
| `setTimeout` | small **divergence**: it exists inside the mod (it is a function). The rule stays: do not use it; use `$.clock.after`. |

## 2. Mod test (`claude plugin test`)

**proven**. Four tests in the test mod and two in the product skeleton, all passing.

- Stand-ins used: `on('fs.read' | 'fs.write' | 'process.run' | 'model.complete' | 'session.usage' | 'command.register', …)` returning `{ value }`; `mock.clock`; `mock.env`.
- `$.session.start(...)` in the test needs something to answer `session.start` underneath: `on('session.start', ($, e) => ({ cwd: e.cwd }))`. Without it, the test fails with "no implementation for session.start".
- `$.command.run({ command, args })` requires `origin` and `presentation` in the type. In the test, it passes with `as never`.

## 3. Command and conversation

| Item | Result |
| :- | :- |
| `/claudin-spike` with `isTextDisplayOnly: true` | **proven**. |
| `claude -p "/claudin-spike" --plugin-dir ./dev/spike` | **proven**: about 2.9 s, **zero tokens**. The session's `.jsonl` has 0 `assistant` lines, 0 lines with `usage`, and `cost-state.totalCostUSD` = 0. |
| Does the returned text enter the AI's context? | **No**. It stays only in a `system` / `local_command` line with `isDisplayOnly: true`. The session's `user` lines are `isMeta` or command tags. |
| Lines the command's session writes | `session-owner`, `derived-from`, `api-request-route` (`provider`, `credential`), `queue-operation`, `data-flow-records`, `last-prompt`, `cost-state`. New fields in the `user` line: `rowSource`, `promptId`, `sentAtMs`, `dataFlowOn`, `entrypoint`. |
| The skeleton's `/claudin` | `claude -p "/claudin" --plugin-dir ./plugins/claudin` with a test `CLAUDIN_HOME` answers "claudin: em construção…" ("under construction") and exits with 0. |

## 4. Environment inside the mod (Q27)

| Item | Result |
| :- | :- |
| `Date.now` | exists; equal to `$.clock.now()` (difference 0). |
| `getTimezoneOffset` | exists; returned 0. The machine is on UTC, and `Intl` also says UTC. **The person's time zone cannot be deduced from this alone on a UTC machine**: see `docs/02`, time zone. |
| `TextEncoder`, `TextDecoder`, `crypto.subtle`, `Uint8Array.fromBase64`, `atob` | exist. |
| `HOME` | defined. `OS` absent (Linux). `uname -s` through `$.process.run` returns `Linux`. |
| `/` as separator on Windows | **not proven** (Linux machine). |

## 5. Files (`$.fs`)

| Item | Result |
| :- | :- |
| `$.fs.write` creates missing folders | **yes**. |
| `$.fs.read` with a range that cuts a character | returns U+FFFD at the cut edge (both sides tested). No error. |
| Reading past the end | returns `""`. |
| `length` above 4 MiB (4194304) | refused ("host check"). Reading chunks are at most 4 MiB. |
| `{ as: 'bytes' }` | returns `{ base64 }`. Together with `Uint8Array.fromBase64` and `TextDecoder`, it allows resuming at the last line end **in bytes**, without the U+FFFD ambiguity. |
| `kind` in `$.fs.list` and `$.fs.stat` | `'file'`, `'dir'` or `'other'`. **Not `'directory'`**. |
| `$.fs.stat` | `{ isLink, kind, mtimeMs, size, version }`; `version` may be missing. |
| Deleting and renaming | `$.fs.remove` (file and empty folder) and `$.fs.rename` (replaces the target, creates folders) exist. **Outside the allowlist at the time**; adding them is the owner's decision (section 7). |

## 6. Reading speed

History in this probe run: 132 conversation and subagent files, 1429 MB, the largest at 172.6 MB, 43 above 4 MiB, 22 project folders. Test 2 window (files changed since 2026-12-07, 03:00 UTC): about 732 MB.

| Mode | Total time | Mod time | MB/s (total) | MB/s (mod) |
| :- | :- | :- | :- | :- |
| bytes (base64, `fromBase64`, `TextDecoder`, exact resume) | 5.6 s | 2.9 s | 131 | 250 |
| text (throughput only) | 3.8 s | 1.7 s | 192 | 438 |

61.6 thousand lines parsed with `JSON.parse`, 0 invalid, 10,730 `assistant` lines with `usage`, longest line about 2.65 million characters. **The first reading of the window fits in one hook, far below 40 s.** The staged design of `docs/02` still holds for slower machines, but it is no longer needed here.

## 7. Page reload (Q35)

Test in `dev/spike/reload/q35.ts`, with headless Chromium (Playwright, a local copy that already existed), page opened from disk with the report's isolation policy (CSP with the `sha256` of both scripts, no network).

| Item | Result |
| :- | :- |
| The page reloads by itself and sees the rewritten file | **proven**. 0 network requests, 0 policy violations. |
| Body script running before the end of the file | **divergence**: a script at the end of `<body>` runs before the reader reaches the end comment, and the page considered itself incomplete forever. Fix: the main script runs on `DOMContentLoaded` and checks that `document.lastChild` is the `CLAUDIN_END` comment. |
| File read halfway (cut at 50%, 85% and 99.9%) | **recovers**, with a guard script in the `<head>`: it schedules a reload in 1 s, and the main script cancels it when the file is complete. |
| Cut at 15% (before the guard script) | **stays stuck**. No script arrived. |
| Recommended way out | Write to a file alongside and swap with `$.fs.rename`, which is atomic: the page never sees a half file. Needs the owner's decision on the allowlist. Without it: a guard in the `<head>` as early as possible, plus the "refresh" button. |

## 8. Opening in the browser, large module and model

| Item | Result |
| :- | :- |
| Module with 250 KB of embedded text | **no measurable cost** at opening. 15 interleaved rounds: p25 of 1.684 s versus 1.696 s, and minimum of 1.661 s versus 1.652 s. |
| File opener (`xdg-open` through `$.process.run`) | The mod can call it. On this machine it exits with 3 (`www-browser` not found), because there is no display. **Not proven here that the browser opens.** In any case, the product shows the report's path when the opener fails. |
| `$.session.usage()` in `claude -p` | `rateLimits: []` before and after the model calls; `cost.usd` present. **Q32 needs an interactive session.** |
| `$.settings.read({ source: 'policy' })` (Q25) | `[]`, no keys. User settings and the merged ones: `autoMode`, `permissions`, `skipAutoPermissionPrompt`, `skipWorkflowUsageWarning`, `tui`, `voice`, `voiceEnabled` (names only). |

**Model (D19).** 5 calls, only with text made up on the spot (sentences about sunflowers and a marker `CLDPROVA7731`).

| Call | Model returned | Time | `usage` |
| :- | :- | :- | :- |
| `haiku`, text | `claude-haiku-5-5` | 1376 ms | input 38, output 76 (haiku thinks by default) |
| `haiku`, blocks with `cache`, 1st | `claude-haiku-5-5` | 1714 ms | cache creation 19,713 |
| `haiku`, blocks with `cache`, 2nd | `claude-haiku-5-5` | 2095 ms | cache read 19,713 |
| `sonnet`, text | `claude-sonnet-5-5` | 1328 ms | output 7 |
| `haiku`, `schema` and `effort: 'low'` | `claude-haiku-5-5` | — | `isSchemaApplied: true`, output 17 |

All answered, and all correctly. Cost of the five (`cost-state.modelCallCostUSD`): **US$ 0.002948**.

**Q33.** The calls **do not appear** in the conversation's `.jsonl`: 0 lines with the marker, 0 lines with `usage`. They are in `<session>/subagents/model-calls/calls.jsonl.record`, in `attachment` lines of type `model_call`, with `source: 'complete'`, the plugin name, `sent.model` and `came.usage`, `requestId` and `stop_reason`. **The request text is not recorded** (0 markers in the file). **Update, 2026-12-16 (structure only):** in newer records the answer may hang under one to three `user`/`assistant` lines, whose own `parentUuid` leads to the send (31 of 74 answers in one week). The reader climbs the `parentUuid` chain to the send; without it, the model came out `unknown` and the cost was not calculated. Conclusion: the reader must read this file to add up the usage of the analyses and show it separately in the meter, and there is no risk of counting twice.

## 9. What is left, and depends on the owner

Script for an interactive session, `claude --plugin-dir ./dev/spike`, in which **the owner** accepts the folder trust question:

1. `/claudin-spike pane` in a narrow terminal, in the app and in VS Code: does the panel appear? Do `S` and `N` respond to the key and to the click? Does `F` close it?
2. In the panel's field, paste `ZEBRA-CANARIO-7781` and press Enter. Then the build session counts, without showing anything else, how many times the marker appears in the conversation's `.jsonl` (Q34).
   **Done on 2026-12-14 in Herdr (terminal, 212 columns).** Without `autoFocus`, the keyboard stays in Claude's input box. With `Select` and `Input` marked `autoFocus`, the list moves with the arrows and selects with Enter, and the field receives the paste; the `***` mask is done by the mod (`Input` has no password mode). The marker: 0 times in the conversation's `.jsonl` and 0 in `~/.claude/history.jsonl`. Still missing: narrow terminal, app, VS Code and click.
3. Q31 and Q32 together, to fit within the D19 ceiling (5 calls made, 5 left): in a test profile (`CLAUDE_CONFIG_DIR=<new folder> claude --plugin-dir ./dev/spike`), the owner logs in and runs `/claudin-spike usage`, then `/claudin-spike model --d19` (5 calls with made-up text), then `/claudin-spike usage` again. If the test profile does not work, the same in the normal profile answers only Q32.
   **Done on 2026-12-14 in a test profile.** Login worked; the 5 calls answered correctly (1.0 to 2.0 s; cache created and read; `schema` applied; `sonnet` accepted). `rateLimits`: `five_hour` 2% and `seven_day` 35%, the same before and after, with `resetsAt`. D19 ceiling for M0 used up (10 of 10).
4. The orchestrator in use: does the mod load in it? **Herdr: yes (2026-12-14).**
5. `/config language=portuguese` and `/insights` (Q36, two minutes). **Done on 2026-12-14: with the language set to Brazilian Portuguese, the report comes out entirely in English.**
6. Where Claude Code is used and whether there is a browser there: the probe machine has none. **macOS: yes, `open` opened the page (2026-12-14).**
