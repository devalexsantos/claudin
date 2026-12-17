# Roadmap

How ClaudIn was built, milestone by milestone, and what is left before the first public release. Decision IDs (D7, D36, "decision 26") are explained in [decisions.md](decisions.md). Release notes are in [CHANGELOG.md](../CHANGELOG.md).

ClaudIn is a Claude Code plugin (a mod). You type `/claudin` inside a project and an HTML report opens in your browser. It shows how that project uses tokens, where work slows down or repeats, and how safe the way of working is, with steps to improve. `/claudin global` shows everything together. Every number comes from a deterministic program; optional AI analyses use the person's own Claude, only with consent.

ClaudIn was first planned as a paid product with a lifetime license. It is now free and open source (MIT), with no license and no network calls. The open-source plan is in [docs/15-open-source.md](15-open-source.md).

## Status at a glance

| Milestone | Status |
| :- | :- |
| M0 to M10 | Done |
| M11 · License | Built, then removed in A2 |
| M12 · Plugin, install and README | Done (the platform walk-through is still open) |
| M13 · Final acceptance, pilot and 1.0.0 | Session part done; pilot and release folded into A7 and A8 |
| A0, A1, A2, A4 | Done |
| A3 · New name | Skipped: the name ClaudIn is kept |
| A5 · English | Done |
| A6 · Open-source structure | Done |
| A7 · Manifest and 1.0.0 | Done |
| A8 · Publish | To do (maintainer) |
| B1 · Ask before the AI analyses, with an estimate (D38) | Built, not released (2026-12-17) |
| B2 · Every AI finding and the detail per conversation (D39) | Built, not released (2026-12-17) |
| B3 · Compare two periods of the same scope (D40) | Built, not released (2026-12-17) |

## Build milestones (M0 to M13)

Each milestone ended with `npm run check` passing in `dev/`.

### M0 · Setup, format probe and mod proof

Set up the repository and the `dev/` toolchain (TypeScript, vitest, tsx), and proved with a throwaway test mod (no longer in the repository) that the design works inside Claude Code: multi-file `.ts` modules with extensionless relative imports, `$` passed to imported functions, `claude plugin validate` and `claude plugin test`, a command whose output stays out of the AI's context and costs no tokens, chunked history reading (fast enough to fit in one hook), panels with keyboard input, a report page that reloads itself, and `$.model.complete` on the fast tier (with D19, invented text only). A probe that prints only field names and counts answered the data questions Q1 to Q36; results are in [docs/observed-format/](observed-format/). Guard tests for `$` placement, Node imports and generated files were written from day one.

### M1 · End to end: reading, basic token use and a working `/claudin`

Read Claude's history in chunks, deduplicated calls globally, linked subagent calls to their parent conversation, and built the local-time period window. Added the generated price table, metrics G1 to G4, the data bundle, a provisional report page and `/claudin` working end to end in all three modes (all at once, scheduled steps, non-interactive). Added the Node host shim, the first synthetic histories with hand-computed expectations, and `npm run acceptance` against a manually measured reference period ("Test 2").

### M2 · Classification and full token use

Classified every tool call (activity, shell program, risk, sensitive files) at read time, keeping only the program name and signals, never the command line. Added G5 to G7 and the insights that do not need git (A1, N2, N3, N4, N8, N15, N16), plus compaction and multi-day counts.

### M3 · Pace

Built a per-conversation timeline and metrics P1 to P6 with insights N6, N9, N10, N13 and N17, using interval unions so parallel tools and conversations are not double-counted, and capping stalled tools. Pace stays experimental (decision 14). A stopwatch check matched the measured active time within about two seconds.

### M3.5 · Project scope

`/claudin` now shows the project of the session folder (git root, subfolders and worktrees) and `/claudin global` shows everything (decision 26). Added `$.session.cwd()` to the allowlist, project discovery through git, per-project data folders, and a `projects` synthetic history. No project path ever appears in the report or bundle.

### M3.6 · English commands, language and settings

Commands are in English for everyone. ClaudIn speaks English or Brazilian Portuguese, chosen on first run with Claude's own language suggested, and the choice applies to everything the person reads (decision 27, D29). Added the two message catalogs with a key-parity test, per-language number and date formatting, `/claudin config`, and atomic file replacement with `$.fs.rename` and `$.fs.remove`, allowed only inside `~/.claudin/` (D28).

### M4 · Safety of the way of working

Read permission rules, guards and extensions from every settings file (rules add up across files), and counted what the AI did that is hard to undo: metrics S1 to S7 and insights N11 and N12. Rule text and extension names are sanitized before display. Clarified broad rules (D30) and destructive commands (D31).

### M5 · Project: git, secrets and `.env` files

Added a hardened, read-only git wrapper with a closed list of subcommands, project grouping (including worktrees), deliveries (P7, G8, N1, N5), secret detection in tracked files and in history (type, place and date only, never the value; likely versus discarded), and tracked `.env` files (S9). Acceptance targets for secrets were settled by D32 and D33.

### M6 · What Claude already computes

Brought in what Claude itself stores: plan limits and projection (A4), "since you started" totals from `stats-cache.json` (A5), and `/insights` data (A6), using closed-list fields only, translated by table. Free text and the first request of a conversation never enter the bundle.

### M7 · Rating scale, wording, actions and daily record

Turned numbers into ratings, sentences and recommendations: thresholds as data, ratings for the three pillars and per project, a catalog of 17 actions with a stable selection order, and about 290 new message keys in both languages. Added the daily record (400 days; closed days are never recomputed), `/claudin done <n>` with before-and-after, the output guard, anonymous mode, golden tests, the canary test and Node-versus-mod parity. Acceptance closed with all checks passing.

### M8 · AI analyses: consent, labels and catalog

Connected the person's own Claude: a one-click consent panel, then ten automatic analyses (I1 to I10) with labels per conversation, a call and time budget (D18), reuse without new calls, and three ways not to see something again (decision 21). `$.model.complete` lives only in `src/io/model.ts`. Excerpts of what the person typed are cut and cleaned before they are sent. Every prompt has a golden test. A fake model drives day-to-day tests; a synthetic evaluation with the real model (D19) met its targets on the fast tier (D7).

### M9 · The report, part 1: base, Home and Actions

Replaced the provisional page with the real report: a single-file Preact build with a strict content security policy, an end marker and self-reload while analyses run, light and dark themes, the base components and AI blocks, the first charts, and the Home, Actions, Glossary and About sections. Applied D34 (plan versus pay-per-use) and D35 (calls made outside conversations count in token use). The visual direction went to the owner (D3).

### M10 · The report, part 2: remaining sections and finish

Added the Token use, Pace, Safety, Your requests, Over time and What Claude says sections with all their blocks, the nine remaining AI blocks with "don't show again" and "turn off this type", the project filter, print layout, special reading states, and automated accessibility checks in both themes. D36 followed: token savings became the headline, and dollars moved to "see details" and About.

### M11 · License (removed)

Built a lifetime license with a test provider, offline grace and a first-use panel (D37). The whole license system was removed in A2 when ClaudIn became free and open source. See [docs/15-open-source.md](15-open-source.md).

### M12 · Plugin, install and README

Made the mod allowlist exact (code and list match both ways), finalized the manifest and catalog, added the "update Claude Code" message for old versions, `npm run release` to assemble a clean publishable folder, a bilingual README with screenshots from invented data, and measured the product's own budget (no context tokens, about 50 ms extra at session start). Installing from a local catalog into a clean test profile worked. Still open: the walk-through on every surface (terminal, desktop app, VS Code, Windows).

### M13 · Final acceptance, pilot and 1.0.0

The session part is done: full acceptance passing with AI analyses off, the privacy suite green, and the price table checked against the official page. Panels were adapted to the desktop app (buttons instead of drop-down lists, click hints). The pilot and the 1.0.0 release now happen within the open-source milestones (A7 and A8); the sale part of M13 no longer applies.

## Open-source milestones (A0 to A8)

Full plan: [docs/15-open-source.md](15-open-source.md).

| Milestone | Status | What |
| :- | :- | :- |
| A0 · Owner decisions | Done | MIT license; distribution from the project's own repository (`devalexsantos/claudin`) as a self-hosted marketplace, with no submission to Anthropic's plugin directory; Portuguese documents archived outside the repository; the name ClaudIn kept for now. |
| A1 · History under the personal email | Done | Every commit's author and committer rewritten to the maintainer's personal identity. |
| A2 · Remove the license | Done | License code, commands, messages and tests removed. First use is the language panel only. `$.http` left the mod allowlist: the product makes no network calls. Old commands show the help. |
| A3 · New name | Skipped | The name ClaudIn is kept. |
| A4 · Audit before publishing | Done | Secret scan of files and history; machine-specific details, sales material and the M0 test mod moved out of the repository; only invented data in fixtures and tests. |
| A5 · English | Done (2026-12-16) | English README (with `README.pt-BR.md` as translation), documentation, `CLAUDE.md`, code comments and test names. `plan.md` and the progress log become this roadmap, [decisions.md](decisions.md) and [CHANGELOG.md](../CHANGELOG.md). Commit messages in English from now on. User-facing text stays in both languages. |
| A6 · Open-source project structure | Done (2026-12-16); the plugin-folder LICENSE, `SUPPORT.md`, demo mode and size limits were directory requirements and are not needed | `LICENSE` (root and plugin folder), `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACY.md`, `CODE_OF_CONDUCT.md`, issue and PR templates, `SUPPORT.md`, continuous integration running `npm run check`. A demo mode with built-in sample data and the plugin-folder size checks are optional now that there is no directory submission. |
| A7 · Manifest and 1.0.0 | Done (2026-12-16): `claude plugin validate --strict` and the release check pass; rehearsal from a clean clone passed. Only warning: no plugin icon (optional) | `plugin.json` and `marketplace.json` in English with author, homepage, repository, license and keywords; clean `claude plugin validate`; version 1.0.0, changelog and a local `v1.0.0` tag; install rehearsal from a clean clone. |
| A8 · Publish (owner only) | To do | Create the public GitHub repository and push; test `claude plugin marketplace add devalexsantos/claudin` and `claude plugin install claudin@claudin` on a clean profile; optional announcement. |
| B1 · Ask before the AI analyses (D38) | Built (2026-12-17), waiting for the maintainer's local test before 1.0.2 | The question with the period and the estimate (Yes this time / No this time / Always yes / Never), `/claudin period …` always asks, the loading page with no total time limit and a 2-minute limit without progress, a custom period read up to its last 90 days. Plan: [docs/12](12-ai-analyses.md), section 3.1. |
| B2 · Every AI finding (D39) | Built (2026-12-17), waiting for the maintainer's local test before 1.0.2 | No AI block cuts what was found: the first few, "Showing 5 of 23." and "see all". Detail per conversation (3, 5 or 10) in `/claudin config`, said under repeated requests and rules. [docs/12](12-ai-analyses.md), section 6. |
| B3 · Compare (D40) | Built (2026-12-17), waiting for the maintainer's local test before 1.0.2 | A "Compare" tab: the same project, or all projects, in two periods (today against yesterday, last 7 against the 7 before, last 30 against the 30 before, or any two through `/claudin compare`, one day included; a warning instead of a minimum). From the daily record, per work day, savings first. Never two projects. Plan: [docs/09](09-html-report.md), section 4.13. |

A pilot with people who do not write code can run at any point from A2 on. The question is now "would you use it and recommend it?".

## Maintenance

Claude changes its history format without notice, and each change needs a new version. The cycle is always the same: run the probe (`npm run probe`), compare with [docs/observed-format/](observed-format/), adjust `src/parse/`, add the case to the synthetic histories, release. AI prompts also age as models change: every prompt change bumps the label version and repeats the synthetic evaluation ([docs/12](12-ai-analyses.md), section 13.1).

## Ideas for later

What was left out of version 1, and what was discarded, is in [docs/11-ideas-for-later.md](11-ideas-for-later.md). New scope goes there first.
