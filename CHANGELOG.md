# Changelog

All notable changes to ClaudIn are written here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html): a **patch** (1.0.x) fixes and improves without changing how you use ClaudIn, a **minor** (1.x.0) adds features, a **major** (x.0.0) changes something you rely on.

To update an installed copy: `claude plugin update claudin@claudin`.

## [Unreleased]

## [1.0.2] - 2026-12-17

The AI insights now ask before every reading and show everything they find. A new **Compare** tab answers "am I saving more than before?". Every chart point shows its value.

### Added

- **Compare tab** (decision D40). It puts the same project, or all projects together, side by side in two periods. Never two different projects.
  - Ready in every report: today against yesterday, the last 7 days against the 7 before, and the last 30 days against the 30 before.
  - `/claudin compare 2026-10 2026-11` compares any two months, two days or two ranges of dates, and the report opens on the tab.
  - Savings come first (tokens per work day, share of usage in long conversations), then pace and safety. Values are per work day, from the daily record.
  - A period with few requests keeps its numbers and gets a warning that they can swing. A day still under way is marked as such. An action you marked done in between is stated as a fact, never as the cause.
- **The AI asks before each reading** (decision D38). A panel shows the days the AI will read, how many conversations, and an estimate in tokens computed by the program (on a plan, also about how much of the weekly limit). Answers: *Yes, this time*, *No, this time*, *Always yes*, *Never*. Change it any time in `/claudin config`.
- **Loading page.** After a yes, the page that opens shows "Reading 8 of 10 conversations…" and moves on its own to the full report. If nothing changes for 2 minutes, it says the reading stopped and how to pick it up.
- **Detail per conversation**, in `/claudin config`. The AI notes up to 3 repeated requests and 3 rules per conversation; choose 5 or 10 for more. The question shows the extra tokens first.
- **"Showing 5 of 23" and "see all"** in every AI block (decision D39). Nothing the AI found is hidden; printing shows everything.
- **Every chart point shows its value**: hover anywhere over a chart, tap on a phone, or move with the arrow keys.
- Each AI block says which days the AI read and, after *No* or *Never*, why it is empty.
- `/claudin help` lists every command.
- README: a diagram of how ClaudIn works, with and without the AI, and new pictures of where the usage went, pace, repeated requests and risky requests. All of them use made-up example data.

### Changed

- The AI reads the last 30 days, or up to the last 90 days of a custom period.
- The reading is capped at the estimate plus 50% (it used to be 12 calls and 90 seconds), so a first reading can finish in one go. It still stops if your plan's limit goes above 85%.
- The old one-time consent carries over: *yes* becomes *Always yes*, *no* becomes *Never*. `/claudin ai on` now means *Always yes* and `/claudin ai off` means *Never*.
- **Plan limit** shows the current 5-hour session and the current week as two bars, each with when it resets, and the time it was read. It shows in any project, since the limit is the account's.
- **Kind of work** shows every kind with some usage, one bar each. It used to show only the 4 largest, so the shares did not add up to 100%.
- **Risky requests** say "once" instead of "1 times". When the same kind shows up in two projects, each line names its project.
- Repeated requests come most repeated first; half-done work comes most recent first.
- The notice about conversations not read yet is plainer: "The AI could not read 3 of 3 conversations yet. It tries again the next time you run /claudin."
- The page leaves out the texts only the conversation and the terminal use, so it stays under its 250 KB budget.

### Fixed

- **The AI analyses could come back empty.** Some models think even when not asked, and the thinking used up the whole reply (3,098 tokens against a cap of 1,050), so no conversation got labeled. Calls now ask for low effort and leave room for thinking.
- When the AI cannot label a batch of conversations, `errors.log` now records why, as a code and a count with no content. An API error keeps its HTTP status (`api-error 529`), so it can be told apart from an empty reply.
- The logo on the loading page is centered.

### Removed

- The line charts of the plan limit on past days. The limit is only known on days a report ran, so the line drew a curve that never happened.

## [1.0.1] - 2026-12-16

A new look and a fix for calls whose model came out as `unknown`.

### Changed

- **A new look**: an orange accent close to Claude's, and the name drawn as Claud**In**✦ at the top. Charts stay blue, so they never read as a rating.
- While the AI analyses run, the report reloads itself only until you start using it. After the first scroll, tap or change of section, it stays still and offers an "update the page" button.
- A new README, with a logo, pictures of the report and big-number cards, all made from made-up example data.

### Fixed

- Calls Claude Code makes outside the conversation (such as summarizing a long one) lost their model in newer records, so the cost was not calculated. ClaudIn now follows the chain back to the request.
- When a record does not say the model, the notice says so plainly, instead of listing `unknown` as a model and asking you to update.

## [1.0.0] - 2026-12-16

First public version, free and open source under the MIT license.

### Added

- A report on your work with Claude Code, built on your computer, in English and Brazilian Portuguese. It covers token savings, ratings for Token use, Pace and Safety, actions with estimated savings, trends and a glossary.
- Optional AI analyses that use your own Claude, only with your consent.
- First use asks only for the language, in a panel.
- Panels work in the terminal (arrows and Enter) and in the desktop app and IDE extensions (one button per option).

### Removed

- The license-key system planned for a paid version, before release. ClaudIn makes no network calls.

[Unreleased]: https://github.com/devalexsantos/claudin/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/devalexsantos/claudin/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/devalexsantos/claudin/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/devalexsantos/claudin/releases/tag/v1.0.0
