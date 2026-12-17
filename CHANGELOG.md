# Changelog

All notable changes to ClaudIn. Versions follow [semantic versioning](https://semver.org/).

## Unreleased

- The AI insights now ask before each run (decision D38). `/claudin` shows, in a panel, the period the AI will read, how many conversations, and an estimate in tokens computed by the program (and, on a plan, about how much of the weekly limit). Answers: Yes, this time; No, this time; Always yes; Never. `/claudin period …` always asks, unless the answer is Never. Change it any time in `/claudin config`. The old one-time consent carries over: yes becomes Always yes, no becomes Never.
- After a yes, the page that opens is a loading page: an orange spinner, "Reading 8 of 10 conversations…", and a note not to close Claude Code. It moves on its own to the full report. If nothing changes for 2 minutes, it says the reading stopped and how to pick it up. The report no longer shows half-written AI blocks or reloads itself.
- After a yes, the reading is limited by the estimate plus 50%, not by 12 calls and 90 seconds, so the first reading can finish in one go. The plan limit rule (85%) is checked between batches too.
- The AI reads the last 30 days, or up to the last 90 days of a custom period, and each AI block says which days it read.
- After No, this time or Never, each AI block says why it is empty.
- Fix: the AI analyses could come back empty. Some models think even when not asked, and the thinking used up the whole reply (3,098 tokens against a cap of 1,050), so the conversations were never labeled. Calls now ask for low effort and leave room for thinking.
- When the AI cannot label a batch of conversations, `errors.log` now says why, as a code with a count and no content. Before, the failure left no trace. An API error keeps its HTTP status (`api-error 529`), apart from an empty reply.
- The notice about conversations still unread is plainer: "The AI could not read 3 of 3 conversations yet. It tries again the next time you run /claudin."
- AI insights no longer hide findings (decision D39). Each block shows the first few, then "Showing 5 of 23." with a "see all" button; printing shows all of them. Repeated requests come most repeated first; half-done work, most recent first.
- New setting in `/claudin config`: detail per conversation. The AI notes up to 3 repeated requests and 3 rules per conversation by default; choose 5 or 10 to note more. It uses more tokens, the question shows the estimate first, and the next run reads the period again with the new limit. The blocks of repeated requests and rules say the limit and where to change it.
- The plan limit block shows the current 5-hour session and the current week as two bars, each with when it resets, and the time the limit was read. It shows in any project, since the limit is the account's. The line charts of the limit on past days are gone: the limit is only known on the days a report ran, so the line drew a curve that did not happen.
- Kind of work now shows every kind with some usage, one bar each. Before, it showed only the 4 largest, so the shares did not add up to 100%.
- Every point of every chart now shows its value: hover anywhere over a line or bar chart (or tap on a phone) and the nearest day lights up with its value; on the keyboard, the arrows move along the points. Before, only the last and highest points had a number.
- Risky requests say "once" instead of "1 times", and when the same kind shows up in two projects each line says which project.
- New Compare tab (decision D40): the same project, or all projects, in two periods side by side. Ready in every report: today against yesterday, the last 7 days against the 7 before, the last 30 against the 30 before. `/claudin compare 2026-10 2026-11` compares any two months, days or ranges of dates, and the report opens on the tab. Savings first (tokens per work day, share of usage in long conversations…), then pace and safety, per work day, from the daily record; with few requests the numbers stay, with a warning that they can swing. Never two different projects, never the AI, never dollars.
- The page no longer carries the texts only the conversation and the terminal panel use, which keeps it within its 250 KB budget.
- `/claudin help` lists every command: done, anon, ai on/off/delete, turning one kind of analysis off, hide, and the new compare. The READMEs and PRIVACY.md follow the ask-first AI insights (D38): the old "at most 12 requests" is gone, replaced by the estimate plus 50%.
- README: a diagram of how ClaudIn works, with and without the AI, and new pictures: where the usage went with usage by subject, pace, requests you had to repeat and risky requests. All from made-up example data.

## 1.0.1 (2026-12-16)

- While the AI analyses run, the report reloads itself only until you start using it. After the first scroll, tap or change of section, it stays still and offers an "update the page" button instead of blinking under you.
- Fix: calls Claude Code makes outside the conversation (such as summarizing a long one) lost their model in newer records, where the answer hangs under lines in between. The model came out as `unknown` and the cost was not calculated. ClaudIn now follows the chain up to the request.
- When a record does not say the model, the notice says so plainly, instead of listing `unknown` as a model and asking to update.
- The report takes ClaudIn's look: an orange accent close to Claude's, and the name drawn as Claud**In**✦ at the top. Charts stay blue, so they never read as a rating.
- A new README, with a logo, pictures of the report and big-number cards, all from made-up example data.

## 1.0.0 (2026-12-16)

First public version, free and open source under the MIT license.

- A report of your work with Claude Code, built on your computer, in English and Brazilian Portuguese: token savings, ratings for Token use, Pace and Safety, actions with estimated savings, trends and a glossary.
- Optional AI analyses that use the person's own Claude, only with recorded consent.
- First use asks only for the language, in a panel.
- Panels work in the terminal (arrows and Enter) and in the desktop app and IDE extensions (one button per option).
- No network calls: the license-key system planned for a paid version was removed before release.
