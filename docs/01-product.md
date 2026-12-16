# 01 · Product

> **Commands in English, language and settings (decision 27, 14/12/2026):** commands are now in English and ClaudIn speaks English or Brazilian Portuguese. Where this document disagrees, `docs/14-language-and-settings.md` prevails.

> **Project scope (14/12/2026):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document talks about "everything" as the default or about the project as a filter, `docs/13-project-scope.md` prevails. Each milestone fixes this text when it touches it.

> **Free and open source (16/12/2026):** ClaudIn is no longer sold. It is a free, open source (MIT) plugin with no license key and no network calls. See `docs/15-open-source.md`.

Context for whoever builds it. When a code decision is not written in any document, decide by looking here.

## 1. What it is

**ClaudIn** is a reinterpretation, for people who are not developers, of the usage and insights tools that Claude Code already offers. It is a Claude Code plugin that builds **an HTML report** on the user's machine. The report:

1. **uses everything Claude already knows** about the person's usage (what the `/usage`, `/insights`, `/stats` and `/context` screens show, and the files they take their data from) and presents it in Portuguese, without jargon, with a pleasant look, navigation, charts and light animations;
2. **adds new insights**, computed from the same data: money per work day, cost per delivery, most expensive conversations, what the AI did that cannot be undone without asking, evolution over the months;
3. **uses the user's own Claude** to translate what Claude wrote and for analyses that none of its screens deliver: how much each topic cost, what the person had to ask again, how they ask for things. All automatic, after a one-click consent.

One-line pitch: *the report that shows, in Portuguese and without jargon, how your work with Claude is going: what it costs, how it performs, what risk it runs and what to do first.*

What sets the product apart, in this order: **the look and the experience** of the report, and **the new insights**.

## 2. Who it is for

**Vibe coder**: a person who builds software with AI without being a developer. Assume they have **never read code**. Owner or partner of a small business, ships real things, uses Claude Code (sometimes inside an orchestrator that runs several agents) and does not know what a token, cache, commit, MCP, subagent or permission rule is.

What they feel:

- the plan's limit runs out in the middle of the week and they do not know why;
- the AI gets slow and makes more mistakes in long conversations;
- they are afraid the AI will delete or publish something wrong, but do not know what to configure;
- Claude's own screens are in English and talk to developers.

What they do **not** want: a technical report, a list of forty problems, one more thing to maintain.

Secondary audience: a developer who measures their own usage or a client's. They understand everything without help; the text is not written for them.

## 3. What using it is like

1. Install the plugin in Claude Code (two commands, once).
2. With Claude open in the project folder, type `/claudin`. The command runs on the machine and **does not go through the conversation with the AI**. The report is about **that project**; `/claudin global` shows all of them together (`13-project-scope.md`).
3. The report opens in the browser: three ratings (token use, pace, safety), one sentence per rating and three actions in order.
4. The first time, answer **a one-click question**: whether ClaudIn may use the person's own Claude for the analyses. From then on they arrive by themselves, right after the numbers, without the person writing anything.
5. Browse the sections: Token use, Pace, Safety, Your requests, Over time, Actions, What Claude says, Glossary.
6. Open an action: what was found with their numbers, why it matters, what to do, how to undo it.
7. A week later, run it again and see the before and after.

(The paragraph on paid-only access and license activation was removed when ClaudIn went free and open source; see `docs/15-open-source.md`.)

## 4. What the report delivers

| Part | Question it answers | Where it comes from |
| :- | :- | :- |
| **Token use** | where does the money go, and on what topic? | conversation history, plan limits; topic names come from the user's AI |
| **Pace** | where is time lost: long conversation, waiting, rework, back and forth? | history and git |
| **Safety** | what can the AI do without asking, what has it already done that cannot be undone, what was left exposed? | settings, history and git |
| **Your requests** | how do I ask for things? what do I keep repeating? | what the user typed, read by their Claude |
| **Over time** | am I getting better? | daily record that ClaudIn keeps on the machine |
| **What Claude says** | what did Claude itself conclude about the way I work? | `/insights` data, organized and translated (the texts, by the user's AI) |
| **Actions** | what do I do first? | scale and action catalog |

"Pace" is the on-screen name of the pillar the code calls `performance`.

## 5. Product principles

1. **Reinterpretation, not reinvention.** Where Claude already computes something, ClaudIn shows the same subject in a way a layperson understands. It does not compete with the native screen on token precision.
2. **Someone who has never seen code understands.** Text rules in `05-scale-wording-actions.md`, section 1. No screen shows code, JSON or a long path.
3. **The look is the product.** A beautiful, clear, navigable report is worth more than ten extra metrics. `09-html-report.md` is as mandatory as the calculations.
4. **What weighs on the person's pocket, and time.** Someone on a monthly plan sees how much of the plan's limit they used and then how much they used in tokens, with a short explanation; for this person, dollars look like an extra expense and stay only in "see details". Someone who pays per use sees the cost in dollars at list price. In every case, the shares ("70% of spend") are weighted by equivalent cost, because raw tokens hide where the weight goes (decision D34, 15/12/2026).
5. **Few actions, in order.** Three first. Each with its risk stated and a way to undo it.
6. **Prove the improvement.** Claude deletes its own history after about 30 days; ClaudIn keeps a summary of each day and shows the evolution.
7. **Say what it does not know.** Every screen lists what was not checked. Never "it is safe".
8. **Nothing goes through us.** There is no data server, account or cloud. The product makes no network calls.
9. **The AI is the user's, and it labels; the program does the counting.** The analyses use the Claude of whoever installed it, with a one-click consent, and the usage stays visible. No number comes from the AI, and the report works without it.
10. **Zero friction.** The user never writes a request to the AI. The questions are ours, they run by themselves, and what the user does not want to see they turn off with one click.
11. **Portuguese first.** Text designed for a Brazilian who is not from the field. Structure ready for other languages.

## 6. What it is not

| It is not | Because |
| :- | :- |
| A desktop application | owner's decision on 14/12/2026: everything is delivered the way Claude delivers it, by generating an HTML file |
| A service with an account, cloud or history stored elsewhere | the data belongs to the user and stays with them; there is no service |
| An AI service of ours | the analyses use the user's own Claude; there is no AI of ours, no server of ours and no cost to us per report |
| An AI that computes | every number comes from a program, the same every time; the AI only names and explains |
| A meter for several AIs | Claude Code only |
| A scanner for flaws in code | another category; the report says so under "not checked" |
| Real-time protection | it measures afterwards; it blocks nothing |
| A safety guarantee | a permission rule is not an absolute barrier, and the report says so |

## 7. Honest limits

- **Only Claude Code and only this machine.** Usage in the chat, on the phone or on another computer does not show up.
- **About 30 days of detail.** That is what Claude keeps by default. Before that, what counts is what ClaudIn has already recorded and the totals Claude keeps.
- **Undocumented format.** Claude's history changes without notice. The product needs maintenance at each change and warns when it does not recognize the format.
- **Depends on a recent Claude Code feature** (mods) to measure without taking up the conversation, to call the user's Claude for the analyses and to not require Node. Minimum version in `06-plugin-and-distribution.md`.
- **Pace not yet validated.** The metrics exist; the rating only appears with a sufficient sample.
- **The AI analyses use the user's plan.** A little, and with the amount visible, but they do. Near the end of the limit, ClaudIn does not run them.
- **The AI can be wrong.** A topic may come out with the wrong name; a request may be marked as vague when it is not. That is why everything it writes is marked, can be hidden and never becomes a rating.
- **With the analyses on, what the user typed goes to their AI provider.** Not to us. It is the same place the conversations already went, but the product says so in plain words.

## 8. What is already known

Two cases measured before this plan, with a kit of questions run inside the AI itself:

1. **First case**: a vibe coder with a project in production, followed closely for a few days. The numbers belong to a third party and can only be used outside this project with their permission. What was seen there inspired the new insights (`04-metrics.md`, section 5.4).
2. **Test 2**: the product owner's machine, on 13/12/2026. It is the basis for acceptance (`07-testing-and-acceptance.md`).

Lessons that shaped the design:

| Lesson | Consequence |
| :- | :- |
| Cache writes were 3.7% of tokens and up to half the cost | the unit is cost, not tokens |
| The `/usage` screen showed 64% next to "subagents"; direct measurement gave 7.6% | that screen's shares overlap; ClaudIn shows share of cost |
| The safety findings came from settings files, without AI | safety of the way of working is cheap to measure and convincing |
| The local history did not see usage made off the machine | "not checked" is part of the report |
| Measuring with questions cost about 0.9 million tokens and each question counted in a different way | every number comes from a program; the AI only names and explains, and reads little |
| In the first case, the owner could not read Claude's screens nor prioritize what to do | translation, three actions in order, step by step |

## 9. Competition

Research redone on 14/12/2026. **Reading Claude Code's local history and showing it in a dashboard is a crowded category, almost all free and open source.**

| Group | Examples | What they do | For whom |
| :- | :- | :- | :- |
| Claude itself | `/usage`, `/insights`, `/stats`, `/context`, `/doctor` | plan limit, what weighs most with tips, a key that applies part of them, HTML report on the way of working | people who read English and understand the terms |
| Terminal meters | ccusage, Claude Code Usage Monitor | tokens and cost per day, month and conversation; limit forecast | developer |
| Local dashboards | claude-usage, Sniffly, cc-lens, ClaudeSavvy, ccboard, claude-code-insights | charts of cost, tokens, projects, errors, activity map | developer |
| Single-file report | claude-usage-dashboard, claude-code-usage-analyzer | a self-contained HTML page with hours, projects and limit | developer |
| Year-in-review style | cc-wrapped, claude-wrapped, claude-entropy, Claude Insights | visual summary of the year, card to share | developer, playful tone |
| Three pillars with an account | Branchmore | cost, the agent's risky actions and productivity, with a web account | developer |
| For teams | Anthropic's analytics dashboard, OpenTelemetry with Grafana | usage per person and per team | manager |

The research did not turn up any tool in this category made for people who are not developers, in Portuguese, with safety of the way of working and actions with stated risk. That is ClaudIn's space.

AI analysis is not exclusive either: Claude's own `/insights` reads conversations with AI, and at least one third-party dashboard advertises AI-generated insights. What ClaudIn does differently is to tie the AI's reading to money and risk (cost per topic, repeated requests), do it by itself and in Portuguese, and let the user hide what they do not want.

Risks the owner needs to keep in mind:

1. **Free competitors.** (The comparison with a paid product was removed when ClaudIn went free and open source.) What sets ClaudIn apart is the audience (laypeople), the language, the experience and the insights.
2. **Claude evolves.** `/usage` already gives tips and applies part of them; `/insights` already generates HTML. If Anthropic translates and simplifies, part of the value goes away. Mitigation: long history, safety, our own insights and polish.
3. **Maintenance.** A data format that changes without notice. (The point about having no recurring revenue under a lifetime license was removed when ClaudIn went free and open source.)

## 10. Business model

Removed when ClaudIn went free and open source; see `docs/15-open-source.md`. The AI analyses run on the user's plan, so generating a report costs nothing to the project.

The owner uses the product before releasing it: the pilot (`07-testing-and-acceptance.md`, section 10) decides whether it is worth launching.

## 11. One delivery

There are no longer "deliveries 2 and 3". The product is a single one: a plugin that builds the report. What was left out, including the desktop app and the cloud history that were once planned, is in `11-ideas-for-later.md`.
