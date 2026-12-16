# 06 · Plugin and distribution

> **English commands, language and settings (decision 27, 14/12/2026):** commands are in English and ClaudIn speaks English or Brazilian Portuguese. Where this document disagrees, `docs/14-language-and-settings.md` prevails.

> **Project scope (14/12/2026):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document speaks of "everything" as the default or of a project as a filter, `docs/13-project-scope.md` prevails. Each milestone corrects this text when it touches it.

> **Free and open source (16/12/2026):** ClaudIn is no longer sold. The license key, the license service and all network use were removed (milestone A2). Distribution is the self-hosted marketplace in the GitHub repository `devalexsantos/claudin`. See `docs/15-open-source.md`.

How ClaudIn reaches the user: a Claude Code plugin of the **mod** type, installed from a catalog (marketplace) in a git repository.

Source markers are the same as in `03-data-sources.md`. Facts about mods were checked on 14/12/2026; those about plugins and catalogs, on 13/12/2026.

## 1. What is delivered

| Piece | What it is |
| :- | :- |
| `plugins/claudin/` | the plugin: manifest, `hooks/hooks.json`, `hooks/register.ts`, the core in `src/` and the tests in `tests/` |
| `.claude-plugin/marketplace.json` | catalog that points to the plugin |
| `README.md` | installation and usage |

Not delivered: `dev/`, `report-ui/`, `docs/`. The catalog points to the plugin's subfolder and only that folder is copied to the user's machine **[doc]**.

Why a mod and not the alternatives:

| Alternative | Why not |
| :- | :- |
| Skill that tells the AI to run a program | each use spends an AI turn and rereads the whole conversation; requires Node installed; the skill's description takes up context in every conversation. It is exactly the weight the product teaches people to cut |
| MCP server | the tool descriptions take up context in every conversation; requires a running process |
| Standalone terminal program | the audience does not use a terminal and may not have Node (Claude Code is distributed as a native program) |
| Desktop app | ruled out by the owner on 14/12/2026 |

The mod runs inside Claude Code, registers a command that **does not go through the conversation with the AI** and adds no tool to the context. The AI analyses are isolated requests the plugin makes to the user's Claude, after the user authorizes them (`12-ai-analyses.md`); they do not enter the open conversation either.

## 2. What the user needs

| Requirement | Detail |
| :- | :- |
| Claude Code **2.1.326 or newer** | below that there is no chunked file reading and no command text hidden from the AI **[doc]** |
| Recommended: 2.1.339 or newer | hook time limit of 40 s instead of 10 s **[doc]** |
| A browser | to open the report |
| For the AI analyses | an account that allows Claude's fast model. Without it the report works, just without them |
| Nothing else | no Node, no account, no terminal |

Where the mod does **not** run **[doc]**, and what the README says in each case:

| Situation | What happens |
| :- | :- |
| Claude Code opened with `--safe-mode` or `--bare`, or with `disableAllHooks` on | the `/claudin` command does not appear |
| Organization that blocks user-installed mods (Team and Enterprise plans can load a guard) | the command does not appear or reads are refused; ClaudIn shows the error sentence and does not insist |
| Desktop app session over WSL or SSH | mods do not run |
| Cloud session | there is no local history to read |
| Old Claude Code version | the command does not appear, or it appears and answers "Update Claude Code: ClaudIn needs version 2.1.326 or newer" |

How ClaudIn knows the version is old: the first chunked read of a file larger than 4 MiB fails. That error becomes the sentence above (code `CL-010`).

Where it runs: terminal (2.1.287 or newer), Code tab of the desktop app (2.1.286) and VS Code extension (2.1.299) **[doc]**. Confirm in milestone M0 that it runs **inside the orchestrator the owner uses**.

## 3. Plugin files

`plugins/claudin/.claude-plugin/plugin.json` (text from milestone M12, with the argument of decision D36; milestone A7 turns it into English and fills in `author`, `homepage`, `repository` and `license`, see `docs/15-open-source.md`):

```json
{
  "name": "claudin",
  "displayName": "ClaudIn",
  "version": "0.1.0",
  "description": "Relatório do seu trabalho com o Claude Code, feito na sua máquina: quanto dá para economizar de tokens, como o trabalho rende e que risco corre. Em português e inglês.",
  "author": { "name": "A DEFINIR" },
  "keywords": ["tokens", "economia", "relatorio", "seguranca", "vibe-coding"]
}
```

`plugins/claudin/hooks/hooks.json`:

```json
{
  "description": "ClaudIn: registers the /claudin command",
  "modules": ["./register.ts"]
}
```

`.claude-plugin/marketplace.json`:

```json
{
  "name": "claudin",
  "description": "ClaudIn: relatório do seu trabalho com o Claude Code, com foco em economia de tokens",
  "owner": { "name": "A DEFINIR" },
  "plugins": [
    {
      "name": "claudin",
      "source": "./plugins/claudin",
      "description": "Relatório do seu trabalho com o Claude Code: economia de tokens, ritmo e segurança. Feito na sua máquina."
    }
  ]
}
```

Rules **[doc]** ([create a plugin](https://code.claude.com/docs/en/plugins/create.md), [manifest](https://code.claude.com/docs/en/plugins/manifest-reference.md), [create a marketplace](https://code.claude.com/docs/en/plugins/create-marketplace.md), [mods reference](https://code.claude.com/docs/en/plugins/mods/reference.md)):

- Only the manifest goes inside `.claude-plugin/`. Everything else stays at the plugin root.
- `hooks/hooks.json` with the `modules` key is what makes the plugin a mod. The list has **one** path, relative to the `hooks.json` itself. The module exports `register(on, options)`.
- The plugin `name` is lowercase with hyphens, no spaces. It cannot start with `claude-`, `anthropic-`, `anthropics-` or `cc-plugin-`.
- Command name: letters, digits, `_` and `-`, up to 64 characters, and it cannot be the name of a built-in command.
- The name of the catalog entry must equal the `name` in the plugin manifest.
- A relative `source` starts with `./` and is counted from the catalog root.
- Catalog name: something another author would hardly choose. The official names (list in `03-data-sources.md`) and names that imitate an official catalog are refused. The catalog is `claudin`. Because the name resembles "claude", **test by actually adding the catalog** (`claude plugin marketplace add ./`) and not only by validating: some names pass validation and are refused when added.
- `version` in the manifest pins the user to that version until the number changes. Bump the version on every release. Do not also put `version` in the catalog entry.
- Do not use the manifest's `engines` and `network` fields: old Claude Code versions reject them or warn. **Seen in milestone M12:** validation in 2.1.347 suggests declaring in `network.hosts` the addresses the plugin reaches. ClaudIn reaches no address, so there is nothing to declare.
- **No `package.json` at the plugin root** (Claude Code would try to install dependencies), no `CLAUDE.md` (it is not loaded and causes a warning), no `bin/` folder.
- A catalog plugin is **copied** to `~/.claude/plugins/cache/<catalog>/<plugin>/<version>/`. Files outside the plugin folder do not go along.
- The manifest can declare `userConfig`; the values arrive in the `options` of `register`. It is not used: settings live in `~/.claudin/settings.json`.

## 4. How the user installs

ClaudIn is distributed from its own GitHub repository, `devalexsantos/claudin`, which carries the catalog. There is no submission to Anthropic's directory (`docs/15-open-source.md`).

From a terminal **[doc]** ([install plugins](https://code.claude.com/docs/en/plugins/install.md)):

```bash
claude plugin marketplace add devalexsantos/claudin
claude plugin install claudin@claudin
```

Or inside a Claude Code conversation:

```text
/plugin marketplace add devalexsantos/claudin
/plugin install claudin@claudin
```

Or in a single command (Claude Code 2.1.275 or newer):

```text
/plugin install claudin --marketplace devalexsantos/claudin
```

Then, in any conversation: `/claudin`.

What to know:

- The command is `/claudin`, with no prefix: a command registered by a mod appears in the list under the name it was given **[doc]**.
- Installation shows a standard warning that plugins can run code on the machine. The README explains what ClaudIn does and does not do, and how to check it (section 6).
- A third-party catalog **does not update on its own** by default. To update: `/plugin marketplace update claudin`, or turn on automatic updates in `/plugin`, Marketplaces tab. The README asks users to turn it on, because Claude changes the history format without notice and ClaudIn has to keep up.
- Updates reach users when the `version` in the plugin manifest is bumped (section 3).
- A private repository requires the user's machine to already have git credentials for it. That does not work for a product for non-developers: the catalog is public (decision D2).
- For a single person (pilot): send the plugin folder or a `.zip` of it, and open it with `claude --plugin-dir <folder>`.

## 5. Development

Commands **[doc]** ([plugin commands](https://code.claude.com/docs/en/plugins/cli-reference.md), [create a mod](https://code.claude.com/docs/en/plugins/mods/create.md), [test a mod](https://code.claude.com/docs/en/plugins/mods/test.md)):

```bash
# loads the plugin for this session only, without installing. In an interactive session it reloads
# on its own when a module file changes and writes the type declarations to .claude-plugin/types/
claude --plugin-dir ./plugins/claudin

# runs the command without opening a conversation and prints the summary
claude -p "/claudin" --plugin-dir ./plugins/claudin

# validates the manifest and does the same code analysis Claude Code does on load
claude plugin validate ./plugins/claudin --strict
claude plugin validate .

# runs the plugin's *.test.ts tests, with no session, no login and no network
cd plugins/claudin && claude plugin test

# what the plugin adds to the context of every conversation
claude --plugin-dir ./plugins/claudin plugin details claudin

# install from the local catalog, as a user would (a relative path must start with ./)
claude plugin marketplace add ./
claude plugin install claudin@claudin
claude plugin list

# undo the test
claude plugin marketplace remove claudin
```

Cautions:

- `--plugin-dir` points to a protected folder: in the `default` and `acceptEdits` modes, Claude Code asks for approval on every edit the AI makes to the mod's files **[doc]**. That is the desired behavior.
- The install test from the local catalog writes to the plugin settings of the machine's user. Do it in a test profile (the `CLAUDE_CONFIG_DIR` variable pointing to an empty folder) or undo it right after. Do not leave the development plugin installed in the owner's profile without the owner knowing.
- Each reload runs `register` again: module variables go back to their initial value.
- `claude plugin validate` accepts `--json` from version 2.1.259. If `--strict` fails only because of missing metadata (`author`, for example), fill in the field instead of dropping `--strict`.
- Validation does not catch every typo in an event name. After validating, check that `/claudin` appears in the list when you type `/`.

### 5.1 Tests in the mod's real environment

Files `plugins/claudin/tests/*.test.ts`, with the `claude-code/testing` kit **[doc]**:

- `test(name, async ($, on) => { ... })`. The test's `$` **plays the role of Claude Code**: `$.command.run({ command: 'claudin', args: '' })` fires the event and returns what the hook returned.
- `on('fs.read', ($, e) => ({ value: ... }))` answers in place of Claude Code for each call the mod makes. `e.path` arrives as an absolute path. For `process.run`, `e.argv` and `e.init`.
- Answer to an API call: `{ value: ... }`; to make the call fail: `{ deny: 'reason' }`.
- `mock.clock(on)` returns a clock the test advances (`clock.advance(ms)`, `clock.settle()`); without it, `$.clock.now()` fails. `mock.env(on, { HOME: '/home' })` answers `$.env.get`.
- Model: `on('model.complete', () => ({ value: { isAnswered: true, text: '...', usage } }))`. No real model runs in tests.
- Panels: `const ui = await $.ui.mount({ plugin, component: 'Pane', requestId, surface, viewport, props })` draws the panel through the `ui.render` hook; `ui.press({ key })` presses a button, `ui.input({ key, text })` types into a field, `ui.find(...)` looks for an element.
- **Register all stand-ins before the first call on `$`.**
- `session.start` does not run on its own: to test command registration, fire `$.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })` with stand-ins for `session.start` and `command.register`.
- Limit of 5 seconds per test, adjustable with `{ timeoutMs }`.
- A call without a stand-in fails with `no implementation for <name>` and the hook is skipped; **the test may pass anyway**. That is why every test checks a positive result, never just the absence of an error.
- A test file can import the plugin's own files, so pure functions can also be tested here.

What to test here is in `07-testing-and-acceptance.md`, section 6.

## 6. What validation must show

`claude plugin validate ./plugins/claudin` prints, among others, `hooks:`, `calls:` and `env reads:` lines with everything the analysis found in the code **[doc]**. For ClaudIn, the expected result is exactly (the same list as `dev/mod-allowlist.json`):

| Line | Expected content |
| :- | :- |
| `hooks:` | `session.start`, `command.run{command=claudin}`, `ui.render{component=Pane}` |
| `calls:` | `$.command.register`, `$.fs.exists`, `$.fs.stat`, `$.fs.list`, `$.fs.read`, `$.fs.write`, `$.fs.rename` and `$.fs.remove` (only in `src/io/data-dir.ts`, with the path lock inside `~/.claudin/`: decision D28, `docs/14`, section 3.5), `$.process.run`, `$.clock.now`, `$.clock.after`, `$.env.get`, `$.model.complete`, `$.session.usage`, `$.session.cwd` (the session folder, for project scope: `docs/13`), `$.session.surfaces` (which screens the session draws on at the time of the command: the app and the extension run through the SDK and reach `session.start` like a `-p`; M13), `$.settings.read`, `$.ui.status`, `$.ui.toast`, `$.ui.log`, `$.ui.open`, `$.ui.close`, `$.ui.resolve`, `$.ui.invalidate` |
| `env reads:` | `HOME`, `USERPROFILE`, `CLAUDE_CONFIG_DIR`, `CLAUDIN_HOME`, `OS` |
| `env writes:` | line absent |

There is no `$.http.fetch`: ClaudIn makes no network calls.

**Seen in milestone M0:** the lists come out in the notes of each module file (`./register.ts calls: …`, with `(via …)` when the call comes from an imported function) and also in `--json`, in `contents[].notes`. Without environment calls, the line says `nothing`. `--strict` passes with a typed `on` (`import type { On } from 'claude-code'`) and `import` without extension; before milestone M12 only the plugin directory warnings remain (README, LICENSE, icon).

`dev/scripts/check-mod.ts` runs the validation and compares it with `dev/mod-allowlist.json`. During construction, what validation finds had to be **contained** in the list (for example, `$.model.complete` and the panels only appear in milestone M8). From milestone M12 on, it must be **equal**. Any call outside the list makes `npm run check` fail until the list is updated on purpose, with the justification recorded in `CHANGELOG.md`.

This is also the trust argument for the user: the README teaches how to run the command and read the three lines.

## 7. User README

One page, in this order:

1. What it is, in two sentences, and an image of the report.
2. What it reads and what it does not do: it only reads; nothing goes through us; the numbers come from a program; the AI analyses use your own Claude, only after you authorize them, read only what you typed and show how much they used; the product makes no network calls.
3. Requirement: Claude Code version. How to check (`claude --version`) and how to update.
4. Installation (two commands) and how to turn on automatic updates.
5. Usage: `/claudin`, `/claudin done`, `/claudin config`, `/claudin anon`. How to turn on, turn off and delete the AI analyses.
6. How to read the report: the three grades, what equivalent cost is, what "not checked" means.
7. Limits: only Claude Code and only this machine; about 30 days of detail; pace is experimental; it is not a code audit.
8. "The command does not appear": old version, safe mode, organization that blocks it.
9. How to check what the plugin does (`claude plugin validate`) and where the code is.
10. How to uninstall and where the data lives (`~/.claudin/`).
11. License: MIT (`docs/15-open-source.md`). The purchase and license-key part was removed when ClaudIn went free and open source.

## 8. Release

Checklist. Items marked **(owner)** are not done by the building session: it prepares the commands and stops.

1. `npm run check` passes in `dev/` and `npm test` passes in `report-ui/`.
2. New version in `dev/package.json`; `sync-version` propagates it.
3. Price table checked against the official page; `verifiedAt` updated.
4. `CHANGELOG.md` updated.
5. Plugin and catalog validation with `--strict`; allowed list of section 6 checked.
6. Manual test with `--plugin-dir` on macOS and Windows, in the terminal and in the app.
7. Budget of section 9 measured and recorded.
8. Privacy tests pass (`07-testing-and-acceptance.md`).
9. Local commit and `vX.Y.Z` tag.
10. **(owner)** Push the code to the public repository `devalexsantos/claudin`.
11. **(owner)** Install from the repository on a clean machine (`claude plugin marketplace add devalexsantos/claudin`, then `claude plugin install claudin@claudin`) and run it.
12. The code license is MIT (`LICENSE`, `docs/15-open-source.md`). The sale terms and the purchase test were removed when ClaudIn went free and open source.

**How it stands (`dev/scripts/release.ts`):**
- **`npm run release`** (in `dev/`) assembles the publishable folder, `release/` by default and outside git. It takes the catalog, `README.md` and `README.en.md` with `assets/`, `LICENSE` and `CHANGELOG.md`, and from the plugin only the manifest, `hooks/` and `src/`. Left out: `tests/`, `tsconfig.json` and the generated types.
- **Before assembling, the script refuses while there is a blocker:** the author missing from `plugin.json` or the owner missing from `marketplace.json` (D2, still "A DEFINIR"), no `LICENSE` file (MIT), or no `README.md`. After assembling, it checks that no test, package, `CLAUDE.md`, `bin/`, `tsconfig.json` or generated types went along, that the plugin folder is at most 2 MB, and runs `claude plugin validate --strict` on the folder and on the plugin. `npm run release -- --dry-run` assembles even with blockers, marked "do not publish".
- The script publishes nothing: pushing to the remote repository is the owner's task.

## 9. The product's own budget

A product that tells people to slim down has to be light.

| Measure | How to measure | Limit |
| :- | :- | :- |
| Always-present context | `Always-on` line of `claude plugin details claudin` | zero, or only the command description (up to 40 tokens) |
| Tokens per use, without the AI analyses | check in the history that `/claudin` generated no model call | zero |
| Usage of the AI analyses | meter from `12-ai-analyses.md`, section 7.1, over a real week of the owner's | record it; the goal is to stay at one or two US cents per report in the fast tier, and zero on the second run of the same day |
| Extra time to open a session | measure with and without the plugin, ten times | up to 150 ms |
| Size of the plugin folder | sum of the files | up to 2 MB |
| Size of the report | `report.html` with 400 days | up to 1.5 MB |
| Summary in the conversation | count characters | up to 400 characters |

**Measured in milestone M12 (15/12/2026, Claude Code 2.1.347):**
- **Always-present context:** `~0 tok`.
- **Plugin folder:** 1.2 MB in the versioned files; without the tests, even less.
- **Report with 400 days of daily records:** 675 KB.
- **Summary in the conversation:** 347 characters in the `high-impact` example.
- **Extra time to open a session:** about 50 ms. It is the difference between the medians of 10 runs of `claude -p` against a minimal mod (5.17 s against 5.12 s), within the noise.
- **Usage of the AI analyses over a real week:** left to the owner (M13).

If the opening time goes over the limit because of the embedded report template, the way out is the fallback in `02-architecture.md`, section 13.

## 10. Checked facts and minimum versions

| Fact | Minimum Claude Code version | Source |
| :- | :- | :- |
| Mods in the terminal | 2.1.287 | [create](https://code.claude.com/docs/en/plugins/mods/create.md) |
| Mods in the app's Code tab | 2.1.286 | [interface](https://code.claude.com/docs/en/plugins/mods/interface.md) |
| Mods in the VS Code extension | 2.1.299 | same |
| Passing `$` to a function imported from another file | 2.1.299 | [create](https://code.claude.com/docs/en/plugins/mods/create.md) |
| `$.settings.read` with `{ key }` | 2.1.304 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| Chunked `$.fs.read`, with `offset` and `length` | 2.1.326 | [reference](https://code.claude.com/docs/en/plugins/mods/reference.md) |
| Command text Claude does not read (`isTextDisplayOnly`) | 2.1.326 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| 40 s limit of own execution per hook | 2.1.339 | [reference](https://code.claude.com/docs/en/plugins/mods/reference.md) |
| `$.model.complete` with `prompt` in blocks and cache marker | 2.1.292 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| Panel opened by a user command appears at any width | — | [interface](https://code.claude.com/docs/en/plugins/mods/interface.md) |
| `Box`, `Text` and `Button` on all surfaces; `Input` and `Select` in the terminal, the app and VS Code | — | same |
| `claude plugin validate` with `--strict` | — | [cli-reference](https://code.claude.com/docs/en/plugins/cli-reference.md) |
| `claude plugin validate --json` | 2.1.259 | same |
| `--plugin-dir` with a folder or `.zip` | — | [create](https://code.claude.com/docs/en/plugins/create.md) |
| `/plugin install <plugin> --marketplace <source>` in the conversation | 2.1.275 | [install](https://code.claude.com/docs/en/plugins/install.md) |
| `claude plugin install <plugin> --marketplace <source>` in the terminal | 2.1.292 | same |
| `/plugin install plugin@catalog` installs in user scope with no confirmation step | 2.1.339 | same |
| Third-party catalog with automatic updates off by default | — | [host-marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md) |
| Plugin copied to `~/.claude/plugins/cache/…`; old version deleted 14 days later | — | [loading](https://code.claude.com/docs/en/plugins/loading.md) |
| Node dependencies are only installed if the plugin root has `package.json` and a lockfile | — | same |
| A `bin/` folder in the plugin prevents installation in claude.ai and Cowork | — | [components](https://code.claude.com/docs/en/plugins/components.md) |
| `claude plugin details` shows `Always-on` and `on-invoke` cost | — | [measure](https://code.claude.com/docs/en/plugins/measure.md) |

The machine where this plan was written had Claude Code 2.1.346. Check the version of the development machine (`claude --version`) and the pilot's before depending on any item with a minimum version.
