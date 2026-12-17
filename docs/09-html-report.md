# 09 · The HTML report

> **Commands in English, language and settings (founding decision 27 in `docs/decisions.md`, 2026-12-14):** commands are now in English and ClaudIn speaks English or Brazilian Portuguese. Where this document disagrees, `docs/14-language-and-settings.md` wins.

> **Project scope (14/12/2026):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document speaks of "everything" as the default or of a project as a filter, `docs/13-project-scope.md` wins. Each milestone corrects this text when it touches it.

The report is the product. It is what the user sees and what they show to someone else. This document defines what the report contains, how it behaves and how it is built. The wording comes from `05-scale-wording-actions.md`; the numbers, from `04-metrics.md`; the AI analyses, from `12-ai-analyses.md`; the data contract (`ReportBundle`), from `02-architecture.md`, section 10.

## 1. What has to be true

1. **Someone who has never seen code understands** the first screen in under a minute, without help. This is an acceptance criterion (`07-testing-and-acceptance.md`, section 10).
2. **It is beautiful and calm.** It looks like a report made by a careful person, not a monitoring dashboard.
3. **It navigates like a small website**: sections, back, a direct link to a block.
4. **It has light motion**, which helps reading and never slows it down.
5. **It is a single file**, opens from disk, works without internet and makes no network request.
6. **Content only inside the AI blocks.** Outside them, no conversation text, code, command or secret value. Inside them, only what the user's own AI wrote, always marked.
7. **It opens right away.** The numbers appear first; the AI analyses arrive later, without the user doing anything.

## 2. Experience principles

1. **Three questions, in this order, in every section**: how am I doing, why, what do I do.
2. **One idea per block.** Each block has a title in plain language, a sentence with the main number, a chart (at most one) and, if there is one, the action linked to it.
3. **Detail behind "see details".** Tokens, model names, full tables and definitions stay collapsed.
4. **The rating is always written.** GREEN, YELLOW, RED, NO RATING in text; color only reinforces.
5. **Sentence before the chart.** The chart confirms what the sentence said. No chart needs a color legend to be understood.
6. **Empty with an explanation.** A block without enough data says why and what is missing. A block whose data does not exist on this machine disappears entirely.
7. **No blame.** The report describes what happened; it does not call the user careless.
8. **Every command and every ready-made sentence has a copy button.**

## 3. Structure and navigation

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  ClaudIn      [ 7 days | 30 days | custom ]          [ All projects ▾ ]    │  fixed bar
├───────────────┬────────────────────────────────────────────────────────────┤
│  Home         │                                                            │
│  Spend        │   section content                                          │
│  Pace         │                                                            │
│  Safety       │                                                            │
│  Your requests│                                                            │
│  Over time    │                                                            │
│  Actions  3   │                                                            │
│  What Claude  │                                                            │
│  says         │                                                            │
│  Glossary     │                                                            │
│               │                                                            │
│  About        │                                                            │
└───────────────┴────────────────────────────────────────────────────────────┘
```

- **Wide screen** (960 px and up): menu on the left, fixed. **Narrow screen**: the menu becomes a scrollable bar at the top.
- **Period**: 7 days (default), 30 days, and custom when it exists in the bundle. It applies to every section except Over time (which has its own scale) and "What Claude says".
- **Project**: "All projects" or one project. With a project chosen, the sections show only the blocks that exist per project (list in section 4.10); the others say "this block applies to all projects".
- **Address**: the section, the period and the project live in the address (`#gasto?p=30d&proj=ab12`). Opening, going back, reloading and printing keep what was on screen. Nothing is stored in the browser: a page opened from disk has no reliable storage.
- **Keyboard**: Tab moves through the menu, selectors and blocks; Enter opens "see details"; focus always visible.
- **Numbers in the menu**: number of open actions; a colored dot and the rating word next to Spend, Pace and Safety.

## 4. Sections

For each block: what it shows, where it comes from (id in `04-metrics.md`) and the chart.

### 4.1 Home

The screen that answers everything at a glance.

**Decision D36 (15/12/2026):** the top of Home is the **"Token savings"** block, before the three cards: in large type, "You can save up to X% of your usage" (from the open action that saves the most, from 5% up, with the link "see the action"); below it, after the first usage action marked as done, "Since the first action marked as done, usage per work day dropped Y%: from A to B tokens" (or that it did not drop, or that the result shows up 5 days later). The numbers come from `report/savings.ts`. The "Spend" pillar is now called **"Token use"**, and every number in the report is in tokens and percentages, for everyone; dollars stay only in "see details" of Token use and in About. Where the drawing below shows dollars, read tokens.

```text
7 to 13 December · 5 work days · numbers measured on this machine

┌─ SPEND ─────────────┐ ┌─ PACE ──────────────┐ ┌─ SAFETY ────────────┐
│ YELLOW              │ │ NO RATING           │ │ YELLOW              │
│ US$ 33 in 7 days    │ │ too few deliveries  │ │ the AI works        │
│ US$ 6.60 per work   │ │ in the period to    │ │ without asking and  │
│ day                 │ │ give a rating       │ │ nothing asks for    │
│ 70% of spend in     │ │ 2 conversations     │ │ confirmation before │
│ long conversations  │ │ used over several   │ │ publishing          │
│ ▁▇▁▃▂▁▁             │ │ days                │ │ rm, git and python3 │
│                     │ │                     │ │ allowed             │
│ see spend →         │ │ see pace →          │ │ see safety →        │
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘

THE WEEK IN A FEW LINES                                              written by AI
You worked 5 days and spent US$ 33. Tuesday took two thirds of the spend, almost all
of it in one conversation about the reports screen. ...

DO FIRST
1  One conversation per task               low risk · gain: at least 7% of spend   open →
2  Ask before publishing and deleting      low risk                                open →
3  Take the .env files out of git          with follow-up                          open →

WHAT WAS NOT CHECKED
database backup · use in the chat and on other devices · flaws in the code · ...
```

**Plan or pay-per-use (decision D34, 15/12/2026).** The drawing above is for someone who pays per use. For someone on a plan (`bundle.billing.kind` equal to `plan`, `docs/04`, section 0.1), the Spend card opens with the share of the weekly limit ("62% of the weekly limit already used, now · resets Fri, 2 pm"), a progress bar with the projection mark and, below, the tokens for the period ("41 million tokens in 7 days", with "tokens" linked to the glossary). The mini-chart shows tokens per day. If no limit was read in this run, the card opens with the tokens. No dollars on the Home screen for someone on a plan; The week in a few lines does not mention dollars either.

Blocks: header with the period, work days and the source sentence; three cards (rating, up to two sentences, mini-chart of cost per day on the Spend card, link to the section); "The week in a few lines" (analysis I1, AI block); "Do first" (the three actions); "Being followed" (actions marked as done, with the state of the indicator); "What was not checked"; state notices (`05`, section 8).

### 4.2 Token use (formerly "Spend")

| Block | Content | Chart |
| :- | :- | :- |
| How much it cost (pay-per-use) · How much you used (on a plan) | cost for the period, per work day, per work hour (N17); for someone on a plan, the same numbers in tokens | bars per day |
| Plan limit | A4, as Claude reported it when the report was made: "Current session (5 hours)" and "Current week", each with how much is used and when it resets; the week also with the pace projection. Below, "Read on 17/12, 14h32."; in a one-project report, also "It applies to your whole account, not just this project." For someone on a plan, it is the first block of the section, in any project. No history (2026-12-17): the limit is only known on the days a report ran, so a line between them drew a curve that did not happen | two progress bars, the week's with the projection mark |
| Where it went | A1 | one bar split into four slices, with the values written |
| Cost by subject | I2 (AI block) | horizontal bars: the subject name comes from the AI, the value comes from the program |
| What kind of work the spend went to | I3 (AI block) | one horizontal bar per kind with any usage, all of them (D39: the split bar had 4 colors and showed only the 4 largest) |
| New work and rereading | N3 | one bar split in three |
| Most expensive conversations | N2 | three cards side by side |
| Starting weight | N15, G5 | large number and trend |
| Cost per delivery | N1 | number and bars per project |
| Week map | N4 | grid of 7 days by 4 parts of the day |
| Model and effort | N8 | bars per model tier |
| Extensions that weigh the most | A2 | horizontal bars, five largest |
| What the AI spent on | G7 | horizontal bars per activity, with translated names |
| See details | tokens by type, by model, context bands, date of the price table. For someone on a plan, this is where the equivalent cost in dollars lives, with the title "list price, which you do not pay on the plan" | tables |

### 4.3 Pace

| Block | Content | Chart |
| :- | :- | :- |
| Your usage pace | A5, N16 | calendar of active days; bars per hour of the day |
| Work time | P1, P2 | split bar: AI thinking, commands running, you |
| Time waiting | N10 | bars per kind of wait |
| A long conversation answers more slowly | P3 | line: response time by conversation size |
| Deliveries and rework | P7, N5 | bars per week, with fixes marked |
| Requests you had to repeat | I4 (AI block) | list, each item with how many times and the day |
| "That is not it" | I5 (AI block) | number and bars per subject |
| What was left half done | I6 (AI block) | list |
| Publishing without testing | P6 | number and sentence |
| Errors and new attempts | N9 | number and sentence |
| Time without you | N6 | number and sentence |
| Parallel work | N13 | number and sentence |
| See details | slowest programs (P4), multi-day conversations (P5) | tables |

Fixed band at the top of the section: "This part is still experimental: the numbers are right, but we are still learning what is good and what is bad."

### 4.4 Safety

| Block | Content | Chart |
| :- | :- | :- |
| What the AI can do without asking | S1, S2, S3 | three numbers: conversations in no-ask mode, allowed programs, locks |
| What the AI did that is hard to undo | N11 | bars by kind, with the "in no-ask mode" part highlighted |
| Sensitive files changed by the AI | N12 | list by kind, with count |
| Risky requests | I9 (AI block) | list by kind, with count |
| Who else sees what the AI does | S7 | list of extensions with the question "do you recognize it?" |
| Passwords and keys | S8, S9 | list: kind, file and line; never the value |
| On servers and outward | S4, S5, S6 | three numbers |
| What was not checked | `notVerified`, spelled out | list |

Each finding carries the sentence, the written color and the link to the matching action. Fixed footer of the section: "Nothing here guarantees that your system is safe. We show what was found in the items checked."

### 4.5 Over time (Evolution)

| Block | Content | Chart |
| :- | :- | :- |
| Cost per work day | week by week, up to 400 days | line, with marks at actions done |
| Long conversations | share of spend, week by week | line |
| Locks and rules allowed | on the measured days | step line |
| Deliveries | per week | bars |
| Subjects over time | cost per subject, month by month (`ai.topicTrend`; part of analysis I2; AI block) | stacked bars, up to 5 subjects and "others" |
| Before ClaudIn | days from the `claude-stats` source: conversations and messages per week, labeled "Claude's own count" | bars in a neutral tone |
| Actions being followed | before and after each action marked done (`05`, section 6) | two numbers and an arrow |

Its own selector: 3 months, 6 months, all. With fewer than 14 days of log: an explanation that the charts grow with use.

### 4.6 Actions

All triggered actions, numbered. The first three open; the rest collapsed. Each one with the five blocks, risk, gain and the command `/claudin done <n>` to copy. Filter by pillar. Actions "with follow-up" have a highlighted notice and no ready-made sentence.

### 4.7 What Claude says

A6 and I10. Date of Claude's last report; "what you asked for most", "how it ended", "where it got stuck", "how much Claude helped", in horizontal bars with labels translated by table; the texts Claude wrote about the latest conversations, translated and simplified by the user's AI (AI block, up to 10 at a time); button "open Claude's original report" (link to the local file; absent in anonymous mode). No data: how to generate it.

Fixed band: "This is what Claude itself concluded from reading your conversations. ClaudIn organized and translated the labels; the texts, when they appear, were translated by your Claude."

### 4.8 Glossary

The terms from `05`, section 7, in a list with simple text search. Every term used in another section links here.

### 4.9 About

ClaudIn version, date and time of the measurement, date of the price table, equivalent-cost notice (for someone on a plan: "the dollar values, in 'see details', are list price, which you do not pay on the plan"), the way of paying ClaudIn inferred and from where (limit read now, in an earlier report or never), the state of the AI analyses (on or not, how many conversations have been read, how much of Claude they used this time and this month, and the command `/claudin config` with a copy button), "this file was generated on your machine and was not sent anywhere" (with analyses on, it adds: "for the analyses, your Claude read what you typed in your conversations, through your account"), how to generate the version for sharing (`/claudin anon`), `diagnostics` counts in "see details" and how to check what the plugin does.

(The license state that used to be listed here was removed when ClaudIn went free and open source; see `docs/15-open-source.md`.)

### 4.10 What exists per project

With a project chosen: cost, cost per delivery, most expensive conversations, week map, deliveries and rework, high-impact actions, sensitive files, passwords and keys, the three ratings (N7) and, from the AI analyses, cost by subject, repeated requests, "that is not it" and risky requests. The rest applies to all projects.

### 4.11 AI analysis blocks

All content that comes from `12-ai-analyses.md` appears inside a single component, `AiBlock`, so the user learns to recognize it.

- **Mark.** A "written by AI" badge in the corner of the block, with the explanation on hover and on focus (`ai.badge-tip`). A frame slightly different from that of the number blocks.
- **The number belongs to the program.** Inside the block, money values, percentages and counts have the same style as in other blocks; what the AI wrote (subject, summary, rule) appears in plain text.
- **Never on a rating card.** No AI block shows GREEN, YELLOW or RED.
- **Finding menu.** Each item that can be hidden has "do not show again", which copies `/claudin hide <code>`. Each block has "turn off this kind of analysis", which copies `/claudin ai off <I…>`. After copying: "copied; paste it into Claude".
- **Came back.** A finding that had been hidden and reappeared carries the tag "happened again".
- **Reading (D38).** The report never shows half-written AI blocks. While the AI reads, `report.html` is a separate loading page (`LoadingPage`, when `ai.progress` is set): the brand, the orange spinner, "Reading 8 of 10 conversations…" (then "Writing the insights…"), and below it, smaller, "Do not close Claude Code meanwhile. You can keep using it as usual.", plus the days being read ("Conversations from 15/11 to 14/12."). The plugin rewrites it after each batch; the page reloads itself every 4 seconds with no total time limit. It compares the time of the plugin's last write (`ai.progress.updatedAt`) with the computer's clock: after 2 minutes with no new write it shows "The reading stopped. Claude Code may have been closed. Run /claudin again: it picks up where it stopped." and stops reloading. At the end the plugin writes the full report in its place. Until version 1.0.1 the report itself showed "analyzing" skeletons and reloaded; that is gone (`12-ai-analyses.md`, section 3.1.5).
- **Every finding (D39).** No AI block cuts what was found. A block with more than its first few (5 repeated requests, 5 half-done, 3 examples, 8 subjects, 8 rules) says "Showing 5 of 23." with a "see all (23)" button that becomes "show fewer"; printing shows them all. Under repeated requests and under rules, a small line says the per-conversation limit and where to change it: "The AI notes up to 3 repeated requests per conversation. To note more, change it in /claudin config."
- **Said no (D38).** After "No, this time" each AI block keeps its title and badge and shows only "AI insights not generated this time, by your choice."; under "Never", "AI insights turned off. To turn them on: /claudin config.". The "turn off this kind" row is left out.
- **Days read.** Each AI block with a finding ends with "The AI read the conversations from 15/11 to 14/12." (`ai.window`), so a one-year report never suggests the AI read the whole year.
- **No finding, no block.** An analysis with state `no-finding`, `off` or `not-enough-data` takes up no space.
- **Period.** Blocks that are sums of labels follow the period chosen in the bar. The week in a few lines, the unfinished items, the repeated rules and the translation have their own period, written in the block (`12-ai-analyses.md`, section 6).
- **Overall state.** Partial, no limit left, blocked or failed: a single band, at the top of the first section that would have an AI block, with the sentence from `05`, section 3.3. "No, this time" and "Never" have no band: each block carries the note.
- **Usage.** Below The week in a few lines, a discreet line with `ai.usage` (for someone on a plan, `ai.usage.plan`, in tokens).

The loading page's reload uses `location.reload()`, which rereads the file from disk and makes no network request. Since writing the file is not atomic, the template ends with the marker `<!--CLAUDIN_END-->`: a short script in the `<head>` checks, after loading, whether the marker exists; if it does not, the file was read halfway and the page reloads in 1 second.

**Seen in milestone M0** (Q35, `observed-format/mod.md`, section 7). What worked: the guard script in the `<head>` schedules `location.reload()` for 1 s; the main script runs on `DOMContentLoaded` (not earlier: a script at the end of the body runs before the reader reaches the marker), checks that `document.lastChild` is the `CLAUDIN_END` comment and only then cancels the guard. It recovered cuts at 50%, 85% and 99.9%, with 0 network requests and 0 policy violations. **A cut before the guard script (15%) stays stuck.** That is why the guard script comes as early as possible in the `<head>`, and the atomic swap through `$.fs.rename` (owner's decision, `06`, section 6) removes the case. Without it, the "refresh" button stays in the AI blocks.

**Provisional page of milestone M8.** Until the real report (M9), the provisional page lists the `ai` field as text, with the "written by AI" badge, and reloads with `<meta http-equiv="refresh" content="5">` while `ai.state` is `running`, without a script (the provisional page's policy has no script). The end-marker guard described above comes in M9; until then, `report.html` and `last.json` are swapped in one go by `$.fs.rename`, which already removes the half-read case.

### 4.12 Your requests

A new section, only with AI analyses, between Safety and Over time. It is the report's "coach": how the person asks and what they repeat.

| Block | Content | Form |
| :- | :- | :- |
| How you ask | I7: the share of vague requests and the real examples (the first 3, then "see all") | each example in two columns, "how you asked" and "a way to ask", with the why below and a copy button on the suggested way |
| Rules you repeat | I8: each rule with the number of conversations in which it was said | list, and at the end the ready-made sentence to paste into Claude, with a copy button |

Fixed band at the top: "This was written by your Claude, reading only what you typed. It is a suggestion; you are the one who knows your product."

Without consent, the section appears in the menu and explains in two lines what it would show and how to turn it on.

### 4.13 Compare (D40)

**Decided and built 2026-12-17.** A tab that answers "am I saving more than before?" by putting two periods of **the same scope** side by side. Never two different projects: they do different work, and the comparison would mislead.

**Where.** A new tab in the menu, "Compare" / "Comparar", between Over time and Actions. Route `#compare`, with the period and project in the `#` as in the other tabs.

**Scope.** It follows the report. In a one-project report, that project in both periods. In the all-projects report, the total in both periods, or the project picked in the existing project selector, in both periods. There is no control that puts two projects side by side, and the bundle has no comparison between projects.

**Which periods.** The page computes no numbers (section 9), so the plugin writes the comparisons ready in the bundle:

1. **Ready in every report:** today against yesterday, the last 7 local days (today included) against the 7 before them, and the last 30 against the 30 before. A selector at the top of the tab switches between them; it opens on 7 days.
2. **Any two periods, by command**, in the same form as `/claudin period`:
   - `/claudin compare 2026-10 2026-11`: one month against the other (whole calendar months, local time);
   - `/claudin compare 2026-12-16 2026-12-17`: one day against the other;
   - `/claudin compare 2026-11-01 2026-11-15 2026-11-16 2026-11-30`: two ranges of dates, inclusive;
   - `global` in front, as with `period`, for all projects.

   The report opens on the Compare tab with this comparison selected, next to the ready ones. Like a custom period, it lasts until the next plain `/claudin`. Any length is accepted, a single day included; the two ranges may have different lengths and may touch. The command's usage line, with no report, answers dates it does not understand, a range that ends before it starts, two ranges that overlap, and a second range that starts after today. A range that reaches past today counts only up to today.

**Where the numbers come from.** Only the daily record (`store/days.ts`, up to 400 days, per day and per project). A day with no conversation has no record, so a missing day inside the record means no use. Days before the first day this machine ever measured are not known: Claude deletes conversations after `cleanupPeriodDays` (30 by default), and the tab says so ("No record for 12 of these 30 days."). A gap in the middle of the record (no run for more than 30 days) reads as no use; the record cannot tell the two apart.

**What it shows.** One row per indicator, "before → after" and the change, in this order and, within each group, from the largest change to the smallest:

| Group | Indicator | From `DayProject` | Shown as |
| :- | :- | :- | :- |
| Savings | Tokens per work day | `tokens`, work days | tokens; change in % |
| Savings | Usage in long conversations | `longContextCostUsd ÷ costUsd` | share of usage, both sides |
| Savings | Storing again after a pause | `rereadExtraCostUsd ÷ costUsd` | share of usage |
| Savings | Helper agents | `helperCostUsd ÷ costUsd` | share of usage |
| Savings | Requests per work day | `userPrompts`, work days | number |
| Pace | Work time per work day | `activeMinutes` | minutes |
| Pace | Time waiting per work day | `waitingMinutes` | minutes |
| Pace | Deliveries per work day | `deliveries` | number |
| Pace | Commands that failed | `toolFailures ÷ toolResults` | share |
| Safety | Publishes without checking | `publishesWithoutCheck` | count, whole period |
| Safety | Hard-to-undo actions in the no-ask mode | `highImpact[].inUnattendedMode` | count, whole period |
| Safety | Changes to sensitive files | `sensitiveFileEdits` | count, whole period |

Shares use the same definitions as "Where it went" (section 4.2), so the numbers agree with the rest of the report. A work day is a day with at least one request to the AI in the scope. The safety snapshot (broad rules, guards, likely keys) is left out: it is taken only on days `/claudin` ran, and it belongs to the machine, not to a period.

**How a row reads.** "Tokens per work day · 310K → 225K · down 27%". Shares go "62% → 41% · down"; the word says the direction and the numbers say the rest (no "percentage points", a term readers do not know). Up and down are written in words and with an arrow; the three rating colors stay reserved for ratings, and no row is called good or bad. The headline of the tab is the change in tokens per work day: "Tokens per work day went down 27% compared with the 30 days before."

**No minimum, a warning instead (D40).** Any comparison is shown, even one day against another: the person chose it and sees the numbers. What the tab does is say when they may mislead:
- **Little use.** A side with fewer than 3 work days or fewer than 20 requests to the AI keeps its rows and gets one line above them: "Few requests in this period: the numbers can change a lot from one day to the next." With little use a single long conversation moves a share from 0% to 90%, and readers do not know that a small sample swings.
- **No use.** Only what does not exist is left out: a side with no use in the scope shows "no use in this period" in each row, with no share and no change. A share whose base is zero on one side does the same for that row.
- **Today is not over.** When a side includes today, one line says "Today is still under way." next to that side, so that a morning compared with a whole day is not read as a drop. Today's daily record is the one measured in this run.
- **Unpriced days** (unknown model) leave the shares out and keep tokens.

**Actions between the two periods.** If an action was marked done (`/claudin done N`) after the first period started and before the second ended, one line says so: "You marked 'One conversation per task' as done on 11/12." A fact, never a cause: the tab never says the change happened because of it.

**Out of it.** AI analyses (labels last 90 days and depend on each reading); the plan limit (known only on days the report ran); dollars (D36); any comparison between projects.

**Where it is computed.** Like Over time, by a pure core function, `report/compare.ts` (`comparePeriods`, `readyRanges`, `compareRanges`), that the page calls on `days` and `actionsLog`, which the bundle already carries. The bundle only gains `compare?: { custom: { a: DayRange; b: DayRange } | null }`, present after `/claudin compare`. The page computes no number of its own: it picks the comparison and the project and shows what the function returns. The conversation summary uses the same function for its line (`summary.compare`), and `report/compare-text.ts` holds the words both share. In anonymous mode the tab stays (it has no content). Above 10 times, a change is written in words ("went up more than 10 times") instead of a percentage nobody can read.

**Texts.** New keys in `en.ts` and `pt-BR.ts` (`ui.compare.*`, `compare.*`, `summary.compare`, `summary.badCompare`), the tab's name in the menu, and the command in the help and the README. "Work day" is already in the glossary. The summary in the conversation after `/claudin compare` has one line with the headline and the report path, nothing else.

**Tests.**
- Unit, `report/compare.ts`: ready ranges (today/yesterday, 7 and 30 days) at the edges of a day and of a month; per-work-day normalization; shares equal to "Where it went" for the same days; the few-use warning at its edges (2 and 3 work days, 19 and 20 requests); no use on one side; a share with a zero base; today under way; gaps in the record; unpriced days; actions done in between; the order of the rows; never a row whose scope differs between the two sides.
- Arguments: `compare` with two months, two days, four dates, `global`, and the invalid cases (future, overlap, end before start, no record).
- Golden: the `compare` field in the bundle.
- Interface: the tab renders in every fixture (light and dark, phone width), the selector switches comparisons (today, 7 and 30 days), the few-use warning, "no use in this period", "Today is still under way.", the actions line, no network, no literal text; a new fixture `compare.json` with a clear before and after (made-up history).
- Mod: `/claudin compare …` writes the report and opens it on the tab; plain `/claudin` drops the custom comparison.

## 5. Charts

All in SVG, drawn by our own components in `report-ui/src/charts/`. No chart library.

| Component | Use |
| :- | :- |
| `SplitBar` | a 100% bar split into slices, with value and name written in each slice or just below |
| `DayBars` | bars per day or per week, with today and the days without use visible |
| `HBars` | sorted horizontal bars, label on the left and value on the right |
| `WeekGrid` | 7 by 4 grid with intensity; the value appears on hover and on focus |
| `Trend` | line or steps over time, with vertical marks at actions done |
| `Progress` | limit bar with projection mark |
| `Spark` | mini-chart without axes, inside a card |
| `DayCalendar` | small squares for active days |

Rules:

1. Value written on the chart itself whenever it fits, and **every point** shows its value as a tip (`charts/tip.tsx`, 2026-12-17). Lines, bars and the mini chart: the pointer anywhere over the chart picks the nearest point (a dashed line and a larger dot, or the other bars dimmed), a tap does the same on a phone, and on the keyboard the chart takes focus (starting at the last point) and the arrows, Home and End move along it; the tip is also read out by screen readers. Week grid, day squares and stacked rows: the tip follows the cell under the pointer or in focus. Horizontal and split bars already write every value. Printing leaves the tip out. Before this, only the browser's own tooltip on a 4-pixel dot, slow and hard to hit.
2. Color is never the only way to tell things apart: slices have labels, lines have markers.
3. Each chart has a title that is a sentence ("Thursday night was the most expensive period") and an equivalent table for screen readers and for printing.
4. A money axis starts at zero.
5. A palette with enough contrast in light and dark and distinguishable for color-blind people. The three rating colors appear **only** in ratings and findings; quantity charts use shades of one neutral color.
6. Dates, currency and decimal separator in the Brazilian format (`Intl.NumberFormat('pt-BR')` and `Intl.DateTimeFormat('pt-BR')`, which exist in the browser).

**How it turned out in milestone M10.** Besides the eight components, `StackRows` (100% stacked bars, one per month, for subjects over time: 4 subjects and "others") and `Stats` (large numbers with what they count written below). `HBars` is made of boxes, not SVG, so the text does not shrink on a phone. Sentences, totals, Over time series and state bands come from pure core functions (`report/insight-lines.ts`, `report/evolution.ts`, `report/states.ts`). When printing, the page lays out all sections in sequence (except the Glossary) and hides buttons and selectors. With a project chosen, the AI blocks do not appear: the analysis items do not store the project yet (`docs/ROADMAP.md`, divergences).

## 6. Look

The build session defines the visual direction in milestone M9 and **shows it to the owner before building the sections** (decision D3): a reference page in `report-ui` with colors, type, a rating card, a block with a chart and an open action.

Fixed requirements, whatever the direction:

- Light and dark theme, following the system, with a button to switch.
- System font (no external font file); body text 16 px or larger; large numbers in highlights.
- Lots of white space; cards with soft corners; at most three levels of emphasis per screen.
- Limited reading width (about 72 characters per line in body text).
- No emoji. Simple SVG icons, always with text next to them.
- Readable on a 13-inch laptop and on a phone.

Starting reference: the comparison board made on 14/12/2026 (three boards: Claude's `/usage` screen annotated, a dashboard and a report). It uses sample data and the product's old name, and **was not validated by the owner**. It serves as a talking point, not as a specification.

## 7. Motion

| Where | What | Duration |
| :- | :- | :- |
| Section change | the new content comes in with a slight rise and fade | up to 200 ms |
| Highlight numbers | count from zero to the value the first time they appear | up to 600 ms |
| Bars and slices | grow from the base, in a short sequence | up to 400 ms |
| Lines | draw from left to right | up to 600 ms |
| "See details" | opens with animated height | up to 200 ms |
| Copy button | switches to "copied" for 2 seconds | |
| Rating card | soft highlight on hover | up to 150 ms |

Rules: only CSS transitions and the browser's animation API, no library; nothing in a loop; nothing that moves after it appears; nothing that delays reading (the text is already visible while the chart animates); with `prefers-reduced-motion`, everything appears ready.

## 8. License inside the report

Removed when ClaudIn went free and open source; see `docs/15-open-source.md`. The report is always complete: there is no locked block, preview or purchase link in it.

## 9. Build

### 9.1 Technology

| Item | Decision |
| :- | :- |
| Code | React with TypeScript, in `report-ui/src/` |
| Bundling | Vite, output in **one** HTML file with JavaScript and CSS inlined and minified |
| Size | template up to 250 KB. The page's copy of the catalog leaves out the texts only the conversation and the terminal panel use (`report-ui/page-catalog.ts`; a test checks the page names none of them). To fit, use Preact with the compatibility layer instead of React (a one-line change in the Vite config; the component code does not change). If an incompatibility shows up, go back to React and record the new size |
| Style | our own CSS with variables; no runtime CSS framework |
| State | in memory and in the address. No `localStorage`, no `sessionStorage`, no cookies |
| Data | read once from `<script type="application/json" id="claudin-data">` |
| Text | the same catalog as the core (`plugins/claudin/src/report/messages/`: `en.ts` and `pt-BR.ts`, `docs/14`), imported at build time. One source, two uses: the conversation summary and the report |
| Tests | vitest with a component testing library; screenshots with Playwright only in development |

### 9.2 How the core assembles the file

1. The Vite build generates `report-ui/dist/index.html` with a `<!--CLAUDIN_DATA-->` marker inside the data block and the `<!--CLAUDIN_END-->` marker as the last thing in the file (section 4.11).
2. `dev/scripts/embed-template.ts` turns that HTML into `plugins/claudin/src/report/template.generated.ts` (`export const TEMPLATE = "..."`).
3. At run time, `report/html.ts` replaces the marker with the `ReportBundle` as JSON, **escaped**: `<` becomes `<`, `>` becomes `>`, `&` becomes `&`, and the line separators U+2028 and U+2029 become ` ` and ` ` (the backslash and the letter u written out: six characters each). That way no text in the bundle can close the block or open a tag, and the JSON stays valid.
4. The result is written to `~/.claudin/report.html`.

### 9.3 Isolating the file

In the `<head>`, a content security policy that blocks any external request:

```html
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'sha256-HASH_DO_SCRIPT'; style-src 'sha256-HASH_DO_CSS';
           img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'">
```

- The two hashes are computed at build time from the exact content of the `<script>` and the `<style>`.
- The data block is `application/json`: it is not executed and does not fall under the script rule.
- Styles are applied through classes and CSS variables set by the script; **no `style` attribute in the HTML**.
- No external link in the report, without exception.
- The automatic reload of section 4.11 rereads the file itself; it is not a network request and the policy does not block it. Confirm in milestone M0 (Q35).
- A test opens the file in a test browser, with the network blocked, and fails if there is any request attempt.

### 9.4 Code structure

```text
report-ui/src/
├── main.tsx            reads the data block, validates schemaVersion, mounts the App
├── App.tsx             bar, menu, address-based router
├── data/               ReportBundle types (imported from the core), selectors by period and project
├── sections/           Home, Spend, Rhythm, Safety, YourRequests, Evolution, Actions, ClaudeSays, Glossary, About
├── components/         RatingCard, Block, AiBlock, AiBadge, Details, ActionCard, CopyButton, EmptyState,
│                       Banner, AutoReload
├── charts/             the components from section 5
├── theme/              color and spacing variables, light and dark
└── i18n/               bridge to the message catalog and pt-BR formatters
```

Rules: the interface **does not compute metrics**; it sums daily logs for Over time and formats. If the bundle's `schemaVersion` is higher than the one it knows, it shows "this report was generated by a newer version" instead of breaking.

### 9.5 Sample data

`report-ui/fixtures/` has a `ReportBundle` for each state, to develop and test without measuring anything:

| File | State |
| :- | :- |
| `full.json` | complete, 90 days, everything filled in |
| `first-run.json` | one day of log, no `/insights` data, no plan limit |
| `few-calls.json` | fewer than 20 calls |
| `empty.json` | no conversations |
| `syncing.json` | incomplete read |
| `red.json` | red findings in all three pillars |
| `long-history.json` | 400 days |
| `anonymous.json` | anonymous mode |
| `unknown-format.json` | models without a price and unrecognized lines |
| `ai-loading.json` | the loading page while the AI reads (D38) |
| `ai-skipped.json` | "No, this time": each AI block with the note (D38) |
| `ai-off.json` | "Never": each AI block with the note |
| `ai-partial.json` | part of the conversations read; a finding that came back; month usage above the warning |
| `ai-blocked.json` | model refused by the organization |

All synthetic, generated by `dev/scripts/gen-fixtures.ts` from the synthetic histories. No real data.

## 10. Anonymous mode

`/claudin anon` generates the same report without what identifies the user or the projects (`privacy/anonymize.ts`):

| Data | In anonymous mode |
| :- | :- |
| Project name | "project 1", "project 2", in order of cost |
| File and line of a likely secret | only kind and count |
| Names of `.env` files | only the count |
| Extension names | "extension 1" and the kind |
| Permission rule text | only the program name |
| Path to Claude's report | removed |
| Everything the AI wrote | removed: no AI block, no subject, no example. In place of the "Your requests" section, one line: "AI analyses are not included in the version for sharing." |

The file is written as `report-anonimo.html` and carries a "version for sharing" band.

## 11. Printing and PDF

Print stylesheet: menu and selectors disappear; the sections come out in sequence, each on a new page; "see details" comes out closed; charts without animation and with the equivalent table hidden; minimal background colors. The About section explains how to save as PDF from the browser.

## 12. Accessibility

- `lang="pt-BR"`, headings in order, one main region, labeled menu.
- Text contrast of 4.5 to 1 or more in both themes.
- Everything reachable and operable by keyboard; visible focus.
- A chart's accessible name equal to the title sentence, plus an equivalent table.
- Text scales up to 200% without clipping.
- Motion respects the system preference.

## 13. Interface tests

| Test | What it checks |
| :- | :- |
| Each file in `fixtures/` renders without error | no state breaks the screen |
| Home with `full.json` | three written ratings, three actions, not-checked list |
| Changing period and project | the numbers change and the address follows |
| Catalog | every sentence used exists; no screen text outside the catalog (code scan for literal text in JSX) |
| Forbidden words | no screen shows "token", "cache", "MCP", "subagent", "commit", "JSON" outside the Glossary and "see details" |
| Isolation | no network request attempt; no use of browser storage |
| Escaping | a bundle with `</script>`, `<!--` and U+2028 in a project name neither breaks the page nor runs anything |
| Accessibility | automatic check with no serious error in each section |
| Printing | screenshot of the printed version of `full.json` |
| Size | template within the limit |
| AI blocks | all text coming from `ai` is inside an `AiBlock` with the badge; no `AiBlock` contains a rating; an analysis without a finding takes up no space |
| Loading page | with `ai-loading.json` and a fresh write time, the spinner, the progress and the note, and the page reloads; with a write time 3 minutes old, "the reading stopped" and no reload; no network, under the page policy |
| Said no | with `ai-skipped.json` and `ai-off.json`, every AI block shows only its note |
| Half-written file | without the end marker, the page schedules the reload |
| Hide and turn off | the buttons copy exactly the command with the item's code |
| Anonymous | `anonymous.json` has no AI text on screen |
