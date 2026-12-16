# 08 · Security and privacy

Mandatory rules. They apply to the product and to the session that builds it. Where this document and another disagree, this one prevails.

> **Free and open source (16/12/2026):** the license key, the license service and all network use were removed (milestone A2). The product makes no network calls. See `docs/15-open-source.md`.

ClaudIn reads the user's conversation history, which contains code, client data and, sometimes, passwords. It runs as a mod, **without isolation**, with the same permissions as whoever uses Claude Code. And it uses the user's own Claude for the analyses. That is why what it promises is little, verifiable and tested.

The product has two parts with different rules:

- **The deterministic core** reads everything it needs to count and never puts content in any output.
- **The AI analyses layer** reads a small slice of the content (what the user typed), only with consent, sends it to the user's Claude and stores what the AI wrote.

## 1. The seven promises to the user

They are in the README and each one has a test that backs it.

| # | Promise | Test |
| :- | :- | :- |
| 1 | **It only reads.** It does not change the history, Claude's configuration, projects or repositories. It only writes to its own folder, `~/.claudin/` | read-only (`07`, 5.4) |
| 2 | **Nothing goes through us.** There is no server of ours that receives your data. No telemetry, no update check. The product makes no network calls | network (`07`, 5.3) |
| 3 | **The AI is yours, and only with your yes.** The analyses use your own Claude, through your account. The product asks once, shows how much it used and works without it | consent and meter (`12`, section 13) |
| 4 | **The AI reads little.** Only what you typed in the conversations and the report's numbers. It does not read code, AI answers, files or commands. Whatever looks like a password is removed first | what goes to the model (`07`, 5.8) |
| 5 | **The numbers do not come from the AI.** Every number comes from a program, the same every time. The AI names the topics and writes explanations, always marked | number check (`12`, 6.1); golden tests |
| 6 | **It does not show secrets.** Not the value, not a piece of it, not its length | canary and output guard (`07`, 5.1 and 5.2) |
| 7 | **It does only what it says.** Three hooks, a closed list of calls, readable code | allowed list (`07`, 5.7) |

An eighth rule is about language: the product **never says something is safe**. It says what it checked, what it found and what it did not check.

"Nothing leaves the machine" is **not** a promise of the product: with the analyses on, what the user typed goes to their AI provider. What is a promise, and is true, is that nothing goes to us.

## 2. What may appear, and where

### 2.1 Deterministic core

Applies to: the summary in the conversation, notices on Claude's screen, panels, daily records, read cache, index, error messages, `errors.log`, and every part of the report that is not inside an AI block.

| May | May not |
| :- | :- |
| aggregate numbers | text of a user request or of an AI answer |
| model and tool name | file content, command output |
| program name of a command (`git`, `curl`) | command arguments, addresses, headers |
| type of sensitive file changed ("password file") | the path of the changed file |
| project folder name (disappears in anonymous mode) | full path outside the project |
| relative path and line of a probable secret (disappears in anonymous mode) | the secret's value, part of it, its length, its cryptographic hash |
| type of the secret ("API key of provider X") | commit subject, branch name, git file name |
| name of a versioned `.env` file | content of `.env` |
| permission rule text, sanitized | values of `env` blocks or configuration headers |
| extension name, sanitized | person's name, email, account identifier |
| closed-list labels from the `/insights` data | free text from the `/insights` data, first request of a conversation |

### 2.2 AI analyses layer

| | May | May not |
| :- | :- | :- |
| **Goes to the model** | what the user typed, cut and cleaned (`12`, section 4); numbers and sentences from the report; the free texts of `/insights`, for translation | AI answers, tool output, file content, commands, configuration, real project name, path, the first request stored by `/insights`, anything the secret detector flags |
| **Comes back from the model and is stored** | topic, kind of work, summary of a repeated request, rule, pending item, a better way to ask, the week's reading, the translation | a number the program did not send; text longer than each field's limit |
| **Where it stays** | `~/.claudin/ai/`, `last.json` and, inside marked blocks, `report.html` | summary in the conversation, notices, panels, daily records, read cache, `errors.log`, anonymous report |

Without consent, nothing in this table happens.

### 2.3 Text that comes from outside

Folder names, permission rule text and extension names come from files that a cloned repository can control. What the AI returns is also outside text. Rules:

1. Before entering the `ReportBundle`, everything goes through `privacy/sanitize.ts`: no control characters or line breaks; cut at the field's limit, with an ellipsis.
2. **The summary that appears in the conversation never contains outside text or AI text.** Only grades, numbers and the title of an action, all from the catalog. So even in an old version of Claude Code, where the conversation's AI reads the summary, nothing malicious reaches it.
3. In the report, always as text, never as markup. The bundle is embedded with escaping and the page has a policy that blocks any script other than the report's own (`09-html-report.md`, sections 9.2 and 9.3).
4. In panels, always as a child of a `Text` element, never as `Markdown`.

## 3. What the program may read

| May open | Does not open |
| :- | :- |
| Claude Code conversation and helper-agent files | `history.jsonl`, `tool-results/`, `file-history/`, `paste-cache/` |
| configuration files for permissions, plugins and extensions | credential files (`.credentials.json`, system keychain) |
| `stats-cache.json` and the `usage-data/` files | Claude's `report.html` (it only checks whether it exists and its date) |
| versioned files of the projects Claude worked on, to look for secrets | unversioned project files, except to list `.env*` names |
| git metadata through read commands | personal folders unrelated to Claude or to the projects |

Limits on the secret scan: skip files larger than 1 MB, skip binaries, do not follow a symbolic link outside the project root, stop at 20,000 files per project and give notice.

Reading a conversation file: the line is parsed, the needed fields are extracted and the line is discarded. The core does not store content. The AI layer keeps the user's excerpts **in memory only**, for the duration of one call.

## 4. Git with care

Running `git` inside a repository executes whatever that repository's configuration says. Rules of `io/git.ts`:

1. Only the subcommands `rev-parse`, `symbolic-ref`, `log`, `ls-files`, `check-ignore` and `worktree list` (the last one since milestone M3.5, for project scope). Everything goes through `src/io/git.ts`; a test fails if another file runs `git`.
2. Never `fetch`, `pull`, `push`, `ls-remote`, `clone`, `gc`, nor anything that writes.
3. Every call with: `--no-pager`, `--no-optional-locks`, `-c core.fsmonitor=false`, `-c core.hooksPath=` pointing to a folder that does not exist, `-c core.pager=cat`, `-c core.sshCommand=false`, `-c diff.external=`, `-c log.showSignature=false`, `-c gpg.program=false`, `-c protocol.allow=never`, `-c credential.helper=`, `-c core.untrackedCache=false`; on `log`, `--no-ext-diff` and `--no-textconv` (milestone M5, `SAFE_CONFIG` in `io/git.ts`). Read-only test: no repository file changes after a run.
4. `GIT_TERMINAL_PROMPT=0` and `GIT_OPTIONAL_LOCKS=0`: a mod does not set environment variables (the product does not use `$.env.set`). Use the equivalent command-line options; confirm in milestone M0 that they are enough.
5. Time limit of 5 s per call.
6. Arguments passed as a list, never through a shell.
7. If `git` does not exist, the project metrics stay empty and the report says so.

## 5. What the program may write and run

Write: only inside the data folder (`~/.claudin/` or `CLAUDIN_HOME`). Nowhere else, ever. That includes not creating a temporary file inside a project and not touching `.gitignore`.

Run: `git` (section 4), `uname` (to know the system), `mkdir` (only for the data folder, if needed) and the system's file opener, which only receives the report's path.

## 6. The mod

A mod has no isolation: it could, in theory, observe every request, every tool and every answer. ClaudIn limits itself by design and proves it:

1. **Three hooks**: `session.start` (registers the command), `command.run` filtered to `claudin`, and `ui.render` filtered to `Pane` (draws only ClaudIn's own panels). No hook on tools, requests, turns, messages, network or telemetry.
2. **Allowed calls**: the twenty-four listed in `06-plugin-and-distribution.md`, section 6 (`dev/mod-allowlist.json`).
3. **Forbidden calls**: `$.model.fork` (it would send the whole open conversation to the model), `$.http.*` (the product makes no network calls), `$.prompt.*`, `$.session.messages`, `$.session.send`, `$.tool.*`, `$.mcp.*`, `$.agent.*`, `$.env.set`, `$.process.spawn`, `$.process.open`, `$.store.*`.
4. **`$.model.complete` in a single file** (`io/model.ts`), only with recorded consent, only in the fast and balanced tiers.
5. **Checkable by anyone**: `claude plugin validate` prints the hooks and calls it found in the code. The README teaches how to run it.
6. **Nothing happens without the user asking.** The mod does not read history or call the model when the session opens or in the background; only after `/claudin`.
7. **Readable code.** The plugin ships the source files, unminified, including the instructions the AI receives. Only the report template is a compiled artifact, and its code is in the repository.

Known limit: every call a mod makes is an event that another mod installed earlier in the chain can observe, change or refuse. That is how an organization restricts mods. This includes the requests to the model: **another mod can read what ClaudIn sends to the AI**, and what the user types into a panel field. ClaudIn does not try to get around this; if a call is refused, it says so and stops.

## 7. Network and model

- **No network.** ClaudIn makes no network calls of its own: no file calls the network, and `$.http.*` appears nowhere in the code. The license check that used to be the only exception was removed when ClaudIn went free and open source.
- **Model.** Requests to the AI are not network calls by ClaudIn: they are made by Claude Code, with the user's account, to the provider the user already uses. ClaudIn neither knows nor chooses the address.
- The report makes no request.
- No check for a new version: the plugin is updated by Claude Code's own mechanism.

## 8. Supply chain

- The plugin has no dependencies: no package is installed on the user's machine.
- What is **embedded** in the report template (the interface library) is pinned by a lockfile in `report-ui/` and listed in the README with version and license.
- Reproducible build: running the build twice generates the same files. A test ensures that the generated files in the repository are the ones the source code generates.
- No secrets in the repository: no private signing key, no history sample.

## 9. Rules for the building session

You, the session that will write the code, work on a machine with real conversations, including client projects. Rules:

1. **Do not print real conversation content** in the development conversation, in a log or in a file. To understand the format, use the probe, which only shows field names, types and counts. To debug a real case, print only identifiers, counts and field names.
2. **What the AI writes about real history is also content.** Topic, repeated request, example, week's reading: none of it is printed in the development conversation. Whoever evaluates the analyses on real data is the owner, looking at their own report (`12`, section 13.1). You see only counts and valid-answer rates.
3. **Do not send real history to the model on your own.** During development, real calls use the synthetic set. Running the analyses over real history is the owner's act, on their machine, after answering the consent panel.
4. **Do not spend the owner's plan without them knowing.** A call to the real model only with decision D19 recorded, and noting how many there were.
5. **No line of real history enters the repository.** Test histories are fabricated.
6. **The Test 2 sample** is only copied with the owner's authorization, stays outside the repository and is deleted when the product is accepted.
7. **If you come across a real secret** during development, do not repeat the value. Tell the owner the type and the place.
8. **Do not change the Claude configuration of this machine** to make the work easier: no broad permission rules, no change of permission mode, no turning off hooks or checks. The mod folder is protected and Claude Code asks for approval on every edit; that is how it should be.
9. **Do not leave the development plugin installed** in the owner's profile without them knowing. Use `--plugin-dir` or a test profile.
10. **Do not run network commands in the owner's repositories**: no `git push`, `fetch` or `pull` in any project other than this one.
11. **Do not publish anything.** Creating the remote repository, pushing code and submitting to a directory are the owner's decisions and actions. Prepare the commands and stop.
12. **Do not touch money or secrets.** Do not create accounts, do not accept terms, do not make purchases, do not ask for or receive a platform API key or a private key. What only the owner has, only the owner types, outside the conversation.
13. **Third-party data** (numbers from the first case or from the pilot) only enters any file with the authorization of whoever owns it, and without names.
14. **Do not install a new dependency** without recording the reason in `CHANGELOG.md`.
15. **When in doubt between showing and hiding, hide** and record the doubt.

## 10. Threats considered

| Threat | Response |
| :- | :- |
| Malicious text inside a conversation tries to manipulate the analysis | the core does not interpret text. In the AI layer, the excerpt goes as data, the model called has no tools, and the answer is only accepted if it fits the format and the limits. The worst damage is a wrong label or paragraph |
| The AI invents a number | every number in the text must exist in the input; otherwise the text is discarded (`12`, 6.1) |
| The AI writes a client's name in a topic | the instructions forbid it; the text stays only in `~/.claudin/ai/` and in the user's own report; anonymous mode removes all of it |
| A password pasted into a request goes to the model again | cleaning before sending (`12`, 4.3) |
| The plugin spends the plan of someone already out of limit | it does not run above 85% of the limit; cap on calls per run; meter in plain sight |
| The plugin uses the AI without the person knowing | one-click consent, recorded; without it, no call; tested |
| A folder name, rule or extension carries an instruction for the conversation's AI | the conversation summary carries no outside text; Claude does not read the summary in the supported versions |
| A folder name, extension name or AI text tries to inject a script into the report | escaping of the bundle, text never treated as markup, a policy that only accepts the report's own script |
| Repository with a hostile git configuration | hardened git (section 4) |
| A huge file or a looping symbolic link stalls the scan | limits on size, count and time |
| A shared report leaks a client's name | anonymous mode, which also removes everything the AI wrote; notice in the About section |
| A file in `~/.claudin/` becomes a source of leaks | outside `ai/`, only aggregates; `ai/`, `last.json` and `report.html` hold what the AI wrote, and one command deletes that content from all three |
| Compromised dependency | plugin without dependencies; what is embedded is pinned and listed |
| Tampered copy of the plugin distributed by third parties | out of reach of the first version; the README says to install only from the official catalog (`devalexsantos/claudin`) |
| Another mod observes the reads and the requests to the model | known platform limit; documented in section 6 and in the README |

The threats about the license (a key from another product unlocking ClaudIn, someone swapping the license service address) were removed with the license.

## 11. Personal data

The plugin sends no personal data to us, and makes no network calls.

With the analyses on, what the user typed goes to their AI provider, through their account and under the terms they already accepted with that provider. ClaudIn is not a recipient of that data. Even so, the README says this in plain words, because what the person types may talk about their clients.

The purchase data and the sale page privacy notice were removed when ClaudIn went free and open source (`docs/15-open-source.md`).

## 12. Provider terms of use

The mods API offers `$.model.complete` officially, billing the user's account. Before release, **the owner checks** in Anthropic's terms for plugins and for the plugin directory that a plugin may make this use. It is the owner's task (`docs/ROADMAP.md`).

## 13. If a leak is found

1. Stop distributing the version.
2. Write the canary case that reproduces it.
3. Fix it, release, and note clearly in `CHANGELOG.md` what was leaking and since which version.
4. Notify whoever installed it, through whatever channels exist.
