# 13 · Project scope

> Implemented in M3.5 (2026-12-14): `model/scope.ts`, `io/project-root.ts`, the `global` argument, files in `projects/<id>/`. Sections 3.2 (what is global only), 3.4 (daily record and analyses per scope) and 3.5 come in the milestones that build those parts.

Decision by the owner on 2026-12-14, after M3. **This document prevails over the others** wherever they speak of "everything" or of "project" as a filter. Each milestone, when reading its documents, applies what is here and fixes the document it touches.

## 1. The change

Before: `/claudin` measured every conversation on the machine, and project was a report filter (M9, M10) and an extra score (N7).

Now: **`/claudin` is about the project the person is in.** Run inside a project, it shows how **that project** uses tokens, where it gets slow or repeats itself, and how safety looks when developing in it, with tips and actions for it. The view of everything still exists, but only when the person asks for it.

The experience the owner wants: open Claude in the project, run `/claudin` and see that project.

"Safety" is still about the way of working with the AI (what it did without asking, publishing, sensitive files, secrets in the history), not about the application's security.

## 2. The owner's answers

| Question | Answer |
| :- | :- |
| How to choose between project and everything | **Project by default.** `/claudin` shows the project of the session's folder; `/claudin global` shows everything |
| What "the project" is | **The whole repository**: the git root and everything under it, including subfolders and the working copies (worktrees) of the same repository. Without git: the session's folder and its subfolders |
| Outside a project, or a project with no conversations | **Just say so**: it says it found no conversations for this project and teaches `/claudin global`. It reads and writes nothing beyond what is needed to find that out |
| What belongs to the whole machine | **Global only**: the user's permission rules, extensions installed by the user, the user's hooks, the plan limit, data from `/insights` and `/stats`. The project report shows only what belongs to the project |

## 3. Rules

### 3.1 Which project it is

1. Session folder: `$.session.cwd()` at the time of the command (a new call in the allowlist, read-only).
2. Root: `git rev-parse --show-toplevel` in that folder. Working copies: `git worktree list --porcelain` (paths only). Without git, or if `git` fails: the folder itself.
3. A conversation belongs to the project when its predominant folder (`Session.projectPath`) is the root, a subfolder of the root, or a working copy of the same repository and its subfolders.
4. The user's home folder (`~`) and the root of the disk are never a project: the command says so and teaches `/claudin global`.
5. The project's identifier in the report, in the bundle and in the folder name in `~/.claudin/projects/` is the short hash of the root (`projectIdOf`). The path never goes into the report or the bundle. The internal reading cache keeps each conversation's folder (`cwdCounts`, `docs/02`), as it already did: that is what ties the conversation to the project.
6. Name shown: the name of the root folder, at the top of the report and in the summary (**confirmed by the owner on 2026-12-14**). Never the path. In anonymous mode, "this project".

### 3.2 What goes into the project report

| Pillar | Project | Global only |
| :- | :- | :- |
| Token usage | G1 to G8, A1, N1 to N4, N8, N15 to N17, with the project's conversations only | A4 (plan limit), A5 (`stats-cache.json`), A6 (`/insights`), comparison between projects |
| Pace | P1 to P7, N5, N6, N9, N10, N13 (parallel work between conversations of the same project) | — |
| Safety | S1 (mode of the project's conversations), S2 and S7 **only the project's own rules and extensions** (the repository's `.claude/settings.json` and `.mcp.json`), S4 to S6, S8 (secrets in the history of the project's conversations), S9, N11, N12 | the user's rules, extensions and hooks (`~/.claude/`), S3 (the user's locks) |
| AI analyses | the catalog runs only on what was typed in the project's conversations | I10 (texts from `/insights`) |

Starting weight (G5, N15) is still per project conversation, even if part of the weight comes from the user's settings: the number is measured, not attributed.

### 3.3 Global

`/claudin global` is today's report: every conversation, plus what is global only. It also shows the breakdown by project (identifier and, on screen, the folder name).

### 3.4 Files in `~/.claudin/`

- Project: `~/.claudin/projects/<id>/report.html` and `last.json`.
- Global: `~/.claudin/report.html` and `last.json`, as today.
- Reading cache: **a single one**, shared. Reading the history is the same; only the filter applied afterwards changes.
- Daily record (M7): one line per day **per project** and one global, so that Progress works in both.
- AI analyses (`~/.claudin/ai/`): separated by scope, so that "do not generate again" holds per project.

### 3.5 Minimum sample

A project has less data than the whole machine, and will fall into "not enough data" more often. The minimum samples of `docs/04` stay as they are; the project screen needs a well-crafted empty state ("still little use in this project") and shows whatever there is.

## 4. Acceptance

Test 2 has the numbers per conversation: "project A" (230 calls, 37.93 M tokens, maximum context 290 thousand) and "project B" (107 calls, 16.65 M, 270 thousand). The acceptance check groups by project and confirms that there are projects with those numbers, without names: `projeto-1` and `projeto-2`. **Result on a real history (2026-12-14):** the measuring conversation belongs to the same repository as project A: projeto-1 = 234 calls and 38.18 M (37.93 + 0.25); projeto-2 = 107 and 16.65 M.

## 5. Impact on the plan

- New milestone **M3.5 · Project scope**, before M4 (`docs/ROADMAP.md`).
- M4 and M5 measure safety and project already within the project scope; what belongs to the user goes to global.
- M6 (what Claude itself calculates) becomes almost entirely global.
- M7: the score of the project report **is** the project's score (N7 is no longer an extra).
- M8: the analyses run per scope.
- M9 and M10: the report opens on the project; the project selector becomes the switch between "this project" and "global" (by command, not by page: each scope has its own page).
- Texts: sentences and actions say "in this project" (`docs/05`).
