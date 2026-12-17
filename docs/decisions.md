# Decision log

Every product and design decision that shaped ClaudIn. Code comments and other documents cite these IDs (for example `D34`, `D36`, or "decision 26").

There are two numbering series, both kept as they were first written:

- **Founding decisions 1 to 27.** Taken while the plan was written. Documents cite them as "decision N".
- **Owner decisions D1 to D39.** Questions put to the owner (the maintainer) and answered during the build. Code and documents cite them as `DN`. D20 to D25 were never assigned: after D19 the series jumped to D26 so that D26 would match founding decision 26.

ClaudIn was first planned as a paid product with a lifetime license. It is now **free and open source (MIT)**, with no license key and no network calls. Decisions about the license, sale, purchase provider, price or payment are marked **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source)**.

## Founding decisions (1 to 27)

| # | Decision | Why |
| :- | :- | :- |
| 1 | ClaudIn is a Claude Code plugin of the mod type. Its output is an HTML report. | It is how Claude itself delivers `/insights`. |
| 2 | Claude Code only. | Owner's choice. Other tools are in [docs/11](11-ideas-for-later.md). |
| 3 | The command takes no AI turn, and Claude never reads its output. Measuring costs nothing. | A product that teaches people to use fewer tokens cannot spend tokens to measure. |
| 4 | No Node on the user's machine: the core runs inside Claude Code. | The audience does not use a terminal, and Claude Code ships as a native program. Fallbacks are in [ROADMAP.md](ROADMAP.md), M0. |
| 5 | Every number comes from a deterministic program. The AI labels and writes; it never counts, never rates and never estimates a gain. | Measuring by asking the AI cost about 0.9 million tokens in a trial, and each answer counted differently. |
| 6 | Input and output at the edge; a pure core; `$` only in `hooks/register.ts`, `src/app/` and `src/io/`. | Claude Code's static analysis of mod code requires it, and it makes testing easy. See [docs/02](02-architecture.md), section 3. |
| 7 | TypeScript source shipped as is, with no bundler and no dependency. | Anyone who installs it can read it; Claude Code loads `.ts` directly. |
| 8 | Three hooks and a closed list of host calls, checked by a test. | A mod has no sandbox. Trust comes from promising little and proving it. |
| 9 | Local history in daily records, kept for 400 days, with no database. | Simple, readable, no content, and it powers the Over time section. Claude deletes its own history after about 30 days. |
| 10 | Only network use: the license, in one file, to one address. **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source):** the product makes no network calls. | No user data ever reaches the project. |
| 11 | The license never expires for lack of a connection. **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source).** | "Lifetime" had to be true. |
| 12 | The product does not apply actions; it shows the steps. | Changing permissions means changing a safety control. The promise is read only. |
| 13 | Plan users see the share of their plan limit, then tokens; dollars only in "see details". Changed by D34 and then D36. | Dollars feel like an extra charge to people on a monthly plan. |
| 14 | Pace is experimental and only gets a rating with enough data. | The metrics were not validated with users. |
| 15 | `/insights` data: closed-list fields translated by table; free text translated by the user's own AI, with consent (analysis I10). The first request of a conversation never goes in. | A table costs nothing and makes no mistakes; only the AI can translate free text. |
| 16 | Code and JSON keys in English; user-facing text in one catalog. Updated by decision 27: two catalogs, `en.ts` and `pt-BR.ts`, with the same keys. | Maintenance and translation. |
| 17 | No free version; without an active license the command reads nothing. **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source):** the whole product is free. | — |
| 18 | AI analyses use the user's own Claude, through `$.model.complete`. There is no project AI and no project server. | No per-report cost for the project, and no data leaves for the project. |
| 19 | One-click consent, asked once, in a panel inside Claude. What the analyses use is visible in every report. | Using someone's plan and text without asking would break trust. |
| 20 | Analyses are automatic, from a fixed catalog (I1 to I10). The user never writes a request to the AI. | The audience does not know what to ask; less friction. |
| 21 | "Don't generate again" at three levels: reuse what did not change, hide a finding, turn off a type. | Each level solves a different problem. |
| 22 | The AI reads only what the user typed (cut and cleaned), the report's numbers and the `/insights` texts. Never AI replies, tool output, files, commands or settings. | Sending little costs little and exposes little. |
| 23 | The report works without AI. Everything the AI writes is marked, can be hidden, and disappears in anonymous mode. | An organization may block the model, the limit may be near, and the AI makes mistakes. |
| 24 | Numbers first, AI later: the report opens at once and updates itself when the analyses finish. | Nobody should stare at an empty page for a minute. |
| 25 | Fast model tier by default; the strongest tier is never used. | The user's plan pays. See D7. |
| 26 | **Project scope.** `/claudin` shows the repository of the session folder (git root, subfolders and worktrees); `/claudin global` shows everything. Outside a project or with no conversations, it only says so. Machine-wide things (user rules, extensions and hooks, plan limit, `/insights`, stats) appear only in global. | The experience is to run it in a project and see that project. See [docs/13](13-project-scope.md). |
| 27 | **English commands; ClaudIn in English or Brazilian Portuguese.** The chosen language (suggested from Claude's own setting) applies to everything the person reads. `/claudin config` changes language, AI analyses, opening the page, default scope and default period. `$.fs.rename` and `$.fs.remove` allowed only inside `~/.claudin/`. Same as D29. | See [docs/14](14-language-and-settings.md). |

## Owner decisions (D1 to D39)

| ID | Title | Decision | Why |
| :- | :- | :- | :- |
| D1 | Name | Keep "ClaudIn", command `/claudin`. The name comes from "Claude", an Anthropic trademark; checking web search, domain and trademark is the owner's task. The rename milestone (A3) was skipped: the name stays for now. | Renaming before code was cheap; after publishing a plugin `name` must not change. |
| D2 | Catalog and author | Catalog `claudin` in a public repository with visible code, author Alex Santos, hosted at `github.com/devalexsantos/claudin`. The part about selling through a key is **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source)**. | Installing from the owner's own repository needs no review. |
| D3 | Visual direction | The build session proposed a reference page (colors, type, rating cards, charts, AI blocks) and showed it to the owner in M9. | The look and the experience are what the product must stand out for. |
| D4 | Acceptance sample | Yes: a sample of the maintainer's own history could be frozen outside the repository for acceptance runs, and deleted once the product is accepted. No real history ever enters the repository. | The real history expires after about 30 days, and the acceptance numbers had to stay reproducible. |
| D5 | Free version | No free version. **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source).** | — |
| D6 | How to sell and control the license | Build with a test provider and wait for the owner's choice. **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source):** the license system was removed in A2. | — |
| D7 | Default model tier | Fast (`haiku`). The balanced tier would become default only if the M8 evaluation missed its targets; it did not. | The user's plan pays for every call. |
| D8 | What "lifetime" covers | **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source).** | — |
| D9 | Machines per license | **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source).** | — |
| D10 | Price | **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source).** | — |
| D11 | Minimum Claude Code version | 2.1.326 required; 2.1.339 recommended. | Default proposed by the plan and kept by the owner. Older versions get a clear "update Claude Code" message (CL-010). |
| D12 | Read history early, at session start | No. | Measured reading speed fits inside a command hook; `session.start` must stay light. |
| D13 | Currency | First: dollars only. Changed by D34 and then D36: tokens and percentages for everyone; dollars only in "see details" of Token use and in About, as list price. | Dollars on screen feel like an extra charge. |
| D14 | English | First: later. Changed by D29: English already in version 1. | Opens the product to anyone. |
| D15 | Provisional rating scale | Accept the scale in [docs/05](05-scale-wording-actions.md); review after the pilot. | No user data yet to calibrate it. |
| D16 | Numbers from the first case study | Never used in public material without written permission from that person. The sales material it was about is **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source)**; the rule on third-party numbers stays. | They belong to a third party. |
| D17 | Pilot | The owner plus two people who do not write code. | The audience is people who have never seen code. |
| D18 | Limits for AI analyses | 12 calls per run; no analysis above 85% of the plan limit; a monthly usage warning at the equivalent of US$ 1.00. | Analyses must never weigh on the plan more than they help save. |
| D19 | Real model calls during development | Yes, only with invented text: up to 10 calls for the M0 proof and up to 60 for the M8 evaluation. Every call is counted. Day-to-day tests use the fake model. | Real calls spend the owner's plan, and real conversations must never be sent. |
| D20 to D25 | — | Not assigned. | The series jumped to D26 to match founding decision 26. |
| D26 | Project scope | Same as founding decision 26. | Owner's choice after M3. |
| D27 | Project name in the report header | Yes: only the folder name, never the path; "this project" in anonymous mode. | People need to know which project they are looking at, without exposing paths. |
| D28 | `$.fs.rename` and `$.fs.remove` | Allowed, only inside `~/.claudin/`, behind a path guard with tests. | Atomic file replacement and real deletion of the product's own data. |
| D29 | English commands and two languages | Same as founding decision 27. Replaces the original D14 answer. | Anyone can use it; commands stay the same for everyone. |
| D30 | Broad permission rule | Every terminal allow rule that ends in a wildcard counts as broad. The few that fully allow a dangerous program are tracked apart (`riskyRules`) for the scale. | The old definition missed most wildcard rules. |
| D31 | Destructive commands | Recursive `git rm` (without `--cached`) counts as destructive. | It deletes project folders. |
| D32 | Likely secrets in history (acceptance target) | Adopt 0 for the reference measurement: the manual count could not be reproduced. | Acceptance numbers are investigated, never forced. |
| D33 | Discarded secrets in tracked files (acceptance target) | Adopt 0. The generic `NAME_KEY = value` form is not counted (false alarm). | No tracked file was in a dependency or build folder, so the manual figure did not apply. |
| D34 | Plan versus pay-per-use | People on a plan see the share of their plan limit (session and week, reset time, projection) and tokens; dollars leave the main text. Plan detection: limit read now, or a daily record from the last 35 days with a limit. Later extended by D36. | Dollars felt like an extra charge to people on a monthly plan. |
| D35 | Calls made outside conversations | Calls in `subagents/model-calls/` count in token use, split by origin (ClaudIn analyses, Claude's automatic summaries, other plugins). They are not requests and do not make a work day. | They are real usage that no conversation shows. |
| D36 | Token savings as the main idea | Tokens and percentages for everyone. Dollars only in "see details" of Token use and in About, always as list price. The pillar is called "Token use". The top of Home shows possible savings (from the action that saves the most) and achieved savings (usage per work day before and after the first Token use action marked done). | Dollars on screen feel like an extra charge; saving tokens is the product's core argument. |
| D37 | First use | In an open conversation, the first `/claudin` opens a language panel (Claude's language pre-selected) and then produces the report. The second step, a license key field, is **Superseded by [docs/15-open-source.md](15-open-source.md) (free and open source)**: since A2 the first use is the language panel only. | People who do not read Portuguese need a guided first run. |
| D38 | Asking before the AI analyses, with an estimate | Built (2026-12-17), replaces the one-time consent of [docs/12](12-ai-analyses.md), section 3. Before the analyses, `/claudin` shows in the terminal the period, the number of conversations and an estimate in tokens (and an approximate share of the plan), then offers **Yes, this time / No, this time / Always yes / Never**. Plain `/claudin` reads the last 30 days and asks only while the choice is "ask"; `/claudin period …` always asks, except under "Never". The choice can be changed later in the settings. "No" gives the report without AI, saying the insights were not generated by choice. "Yes" opens a loading page that turns into the full report when the reading ends; it has no time limit, only a limit without progress (2 minutes). A custom period is read up to its last 90 days. People who already consented start at "Always yes". Extends D18: under a "Yes" with the estimate on screen, the 12 calls and 90 seconds give way to a ceiling set by the estimate. | People should see how much the analyses cost and over which period before they spend their plan, and a page that reloads while someone reads is a bad experience. |
| D39 | Every AI finding in the report, and the detail per conversation chosen by the person | Built (2026-12-17). The report no longer cuts what the AI found: each block shows the first few (5 repeated requests, 5 half-done, 3 ways of asking, 8 subjects, 8 rules…), says "Showing 5 of 23." and offers "see all (23)"; printing shows them all. The first ones follow a clear order set by the program: repeated requests by how many times (then the most expensive conversation), half-done from the most recent. The AI notes up to 3 repeated requests and 3 rules per conversation by default; `/claudin config` offers 3, 5 or 10 (`ai.perConversation`), and the blocks of repeated requests and rules say the limit and where to change it. A higher limit uses more tokens: the reply cap (350, 450 or 700 tokens per conversation), the estimate of the question and the ceiling follow it, and the next run reads again the conversations noted with a smaller limit, with the estimate shown first. With 3 the instruction to the AI is the same text as before, so nobody's notes are read again for D39. | Seeing 5 findings with no total looks like all there is, which is not transparent. Cutting at display saved no tokens; only the per-conversation limit does, so that one is the person's choice. |
