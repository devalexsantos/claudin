<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo.png" width="420" alt="ClaudIn: Claud from Claude, In from insights">
  </picture>
</p>

<p align="center">
  <em>Claude did the work. ClaudIn shows where the tokens went, and how to spend fewer.</em>
</p>

<p align="center">
  <a href="https://github.com/devalexsantos/claudin/tags"><img src="https://img.shields.io/github/v/tag/devalexsantos/claudin?style=flat-square&color=111111&label=release" alt="Release"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-111111?style=flat-square" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/network%20calls-0-111111?style=flat-square" alt="Zero network calls">
  <img src="https://img.shields.io/badge/languages-EN%20%C2%B7%20PT--BR-111111?style=flat-square" alt="English and Brazilian Portuguese">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/devalexsantos/claudin/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/devalexsantos/claudin/check.yml?branch=main&style=flat-square&color=111111&label=check" alt="Check"></a>
</p>

<p align="center">
  <img src="assets/report-en.png" width="100%" alt="The top of the ClaudIn report: You can save at least 32% of your usage, from the action that saves the most, One conversation per task. Below it, three ratings: Token use yellow, 62% of the weekly limit already used; Pace with no rating yet; Safety yellow, 7 likely keys showed up in a conversation with the AI.">
</p>

<p align="center">
  <strong>Token savings &middot; Pace &middot; Safety</strong><br>
  <strong>0 network calls &middot; 0 changes to your Claude folder &middot; 1 command &middot; 2 languages</strong><br>
  <sub>Every picture on this page is made from made-up example data. &middot; <a href="README.pt-BR.md">Leia em português</a></sub>
</p>

---

You know the feeling. The plan limit is close, the week isn't over, and nobody can tell you where the tokens went.

Claude Code wrote it all down: every request, every conversation, every rule you clicked "always allow" on. It's just not written for people.

ClaudIn reads that history on your computer and gives it back in plain words, for people who have never seen code: **how much of your usage you can save, how, and whether it worked.**

<p align="center">
  <img src="assets/card-savings-en.png" width="100%" alt="Where did my tokens go? Every message rereads the whole conversation. ClaudIn shows where to start a new one. One long conversation: 290K tokens. One conversation per task: minus 32% usage. Made-up example data.">
</p>

<p align="center">
  <img src="assets/how-it-works-en.png" width="100%" alt="How ClaudIn works. Your history in, a report out, nothing goes through us. You type /claudin; ClaudIn, on your computer, reads Claude’s own files without changing them and counts tokens, pace and safety with a program. AI insights only with your yes: ClaudIn asks first, with the days and an estimate in tokens; you answer Yes, No, Always or Never; with a yes it trims what you typed, removing keys and e-mails, and your own Claude reads those excerpts on your plan; ClaudIn checks every answer, and the AI never writes a number. With a no, the report comes without AI notes. ClaudIn writes the report on your computer and you open it in your browser. The plugin makes no network calls; the only request that leaves is the one your own Claude makes, after your yes.">
</p>

## Where the tokens go

<p align="center">
  <img src="assets/token-use-en.png" width="100%" alt="The Token use page: 62% of the weekly limit already used, and at this pace the week reaches 96% before it resets. Below, 1.3M tokens in the period, 225K per work day, and a bar per day.">
</p>
<p align="center">
  <img src="assets/actions-en.png" width="100%" alt="The Actions page. Action 1, One conversation per task. Risk: low. Estimated savings: at least 32% of usage. What we found: usage in conversations with more than 150 thousand tokens of context, 48%; conversations open for several days, 3; largest context, 290K tokens. Why it matters, what to do with /clear, /resume and /compact, how to undo it and how to know it worked.">
</p>

<p align="center">
  <img src="assets/where-topics-en.png" width="100%" alt="Where it went: 48.2% of usage on long conversations, 9.6% storing again after a pause, 7.3% on helper agents and 34.9% on the rest. Below, written by AI, usage by subject: sign-in page 65%, monthly report 20%, invoices 9%, settings 7%. Made-up example data.">
</p>

Where your usage went, split by what the program can measure, and, with the AI insights, by subject. Hover any chart to see the value of each day.

Every action says what was found, why it matters, what to do, the risk, how to undo it, and **how much it saves, as a share of your usage**. The one that saves the most goes to the top of the report. No dollars in the headline: the question is always "how much does this save?".

## Your pace

<p align="center">
  <img src="assets/pace-en.png" width="100%" alt="Your usage rhythm: 6 work days in 7 days, about 1 conversation a day, with a square per day. Below, work time: 134 minutes of work with the AI, split into AI thinking 46 min, commands running 46 min and you 40 min. Made-up example data.">
</p>

How your days with Claude went: which days you worked, how the time split between the AI thinking, commands running and you, how long you waited, and what got delivered.

## Did it work?

<p align="center">
  <img src="assets/card-done-en.png" width="100%" alt="Did it actually help? You marked the action done. ClaudIn kept counting. Before: 367K tokens per day. After /claudin done 1: 47K tokens per day. Made-up example data.">
</p>
<p align="center">
  <img src="assets/over-time-en.png" width="100%" alt="The Over time page. Usage per work day, week by week: flat, then up to 367K tokens, then down to 47K tokens after a dashed line that marks the day an action was marked as done. Below, the share of usage in long conversations, week by week, falling from 100% to zero after the same line.">
</p>

Started one of the actions? Type `/claudin done 1`. The report marks that day with a dashed line and, from then on, measures how much your usage per work day went down. The charts grow with you: ClaudIn keeps a summary per day on your computer, beyond the 30 days Claude Code keeps.

## Your own Claude, in a few lines

<p align="center">
  <img src="assets/ai-week-en.png" width="100%" alt="A block marked written by AI: The week in a few lines. A week spent on the sign-in page. Six work days, most of them on the sign-in page and the monthly report; two conversations stayed open for several days and carried most of the week’s usage. Below, how many tokens the analyses used, and the command that turns this kind of analysis off.">
</p>

Say yes to the AI insights and your own Claude adds short notes to the report: how the week went, which subjects took your usage, requests you had to repeat, rules you keep typing, and how you could ask so the AI doesn't have to guess.

<p align="center">
  <img src="assets/requests-en.png" width="100%" alt="The Your requests page, written by AI. How you ask: 2.1% of your requests did not say what, where or how to check. How you asked: make it look better. A way to ask: say what to change, on which screen, and how to check it worked. Below, rules you keep repeating: always answer in English, said in 3 conversations, with a copy button.">
</p>

<p align="center">
  <img src="assets/topics-en.png" width="100%" alt="Topics over time, written by AI: one bar per month split into sign-in page, monthly report, invoices and settings.">
</p>

<p align="center">
  <img src="assets/claude-says-en.png" width="100%" alt="The What Claude says page: 19 conversations read by Claude, how they ended (9 got everything done, 6 most of it, 3 part of it, 1 did not), and what Claude says, in plain words.">
</p>

<p align="center">
  <img src="assets/repeated-en.png" width="100%" alt="Written by AI: requests you had to repeat. Move on to the next step, asked 5 times in the same conversation; fix the sign-in button, 4 times; make the message gray, not blue, 3 times; and more. Showing 5 of 6, with a see all button. The AI notes up to 3 repeated requests per conversation; to note more, change it in /claudin config. Made-up example data.">
</p>

Nothing the AI found is hidden: each block shows the first few, says how many there are, and has a "see all" button.

Every AI note wears a "written by AI" tag, has its own off switch, and never gets to decide a number or a rating. Claude's own `/insights`, if you have run it, shows up translated to plain words.

## Safety, in plain words

<p align="center">
  <img src="assets/safety-en.png" width="100%" alt="The Safety page, rated red: 1 conversation with every confirmation turned off; 7 rules allow whole programs without asking. Six actions, from Stop turning off every confirmation to Review the extensions. Below, what the AI can do without asking: 50% of conversations in no-ask mode, 7 rules that allow whole programs, 5 guards that ask for confirmation.">
</p>

<p align="center">
  <img src="assets/risky-en.png" width="100%" alt="Written by AI: risky requests. 2 times: asking to delete; once: asking to publish without checking; once: asking not to be asked. Made-up example data.">
</p>

What the AI can do without asking you, what it did that is hard to undo, and keys that showed up where they shouldn't. ClaudIn shows the type, the file and the line of a likely key, **never its value**. It never says something is safe: it shows signs, and what to do about them.

## In the conversation

Type `/claudin` and the short version shows up right there, while the full report opens in your browser:

<p align="center">
  <img src="assets/terminal-en.png" width="100%" alt="A terminal after typing /claudin global: 12/08 to 12/14, all projects on this computer. Token use GREEN, Pace GREEN, Safety RED. Do first: Confirm before changing a server. Last 7 days and last 30 days: 80 requests to the AI, 3.4M tokens. For AI insights without the question: /claudin ai on. Report: ~/.claudin/report.html.">
</p>

## How it works

1. **It reads.** Claude Code's history and settings under `~/.claude/`, on your computer. It never changes them.
2. **A program counts.** Tokens, share of usage, share of your plan's limit, conversations, risky settings. **No number comes from an AI.**
3. **It writes the report** in `~/.claudin/` and opens it in your browser. No server, no account, no network.
4. **Optionally, your own Claude comments.** ClaudIn asks first, with the days it will read and an estimate in tokens. With your yes, the AI insights add short notes on what you asked for and how the week went, marked "written by AI". The report works without them.

## Install

In Claude Code, as two separate prompts:

```
/plugin marketplace add devalexsantos/claudin
```
```
/plugin install claudin@claudin
```

Then type `/claudin`. The first time, a panel asks for the language. The report comes right after.

That was it. Your tokens will thank you. Quietly. In percentages.

<sub>Needs Claude Code 2.1.326 or newer (2.1.339 or newer recommended; `/status` shows yours). Turn on automatic updates in `/plugin` → **Marketplaces** → `claudin`: Claude Code changes how it keeps history without notice, and ClaudIn keeps up. Only install ClaudIn from `devalexsantos/claudin` on GitHub.</sub>

## Commands

| Command | What it does |
| :- | :- |
| `/claudin` | report for the project of the folder where you opened Claude, last 7 and 30 days |
| `/claudin global` | report for all projects together |
| `/claudin project` | only this project, even if the default is all projects |
| `/claudin period 2026-12-01 2026-12-15` | adds a period you choose |
| `/claudin compare 2026-10 2026-11` | compares two months, two days or two ranges of dates, for the same project or all projects; the report opens on the Compare tab |
| `/claudin done 1` | marks action 1 as done; the report starts measuring the savings achieved |
| `/claudin anon` | saves a version without project names, to show someone |
| `/claudin config` | language, opening the page by itself, default scope and period, the AI insights question (ask first, always yes or never) and the detail per conversation |
| `/claudin ai on` · `ai off` · `ai delete` | AI insights always, without the question; never; or deletes what the AI wrote |
| `/claudin ai off I4` · `ai on I4` | turns one kind of AI analysis off or back on (I1 to I10) |
| `/claudin hide H3` | hides one AI finding, by the code shown in the report |
| `/claudin help` | lists the commands |

## Where does my data go?

<p align="center">
  <img src="assets/card-privacy-en.png" width="100%" alt="Where does my data go? Nowhere. ClaudIn reads, counts and writes on your computer. Network calls: 0. Changes to your Claude folder: 0. Numbers written by an AI: 0.">
</p>

| | What |
| :- | :- |
| **Reads** | Claude Code's history and settings under `~/.claude/` (or `CLAUDE_CONFIG_DIR`); the texts of Claude's own `/insights`, if they exist; in the current project, the git history and the names of `.env` files, to look for exposed keys |
| **Runs** | `git` (read-only commands) in the current project, and the command that opens the report in your browser |
| **Writes** | only in `~/.claudin/` (or `CLAUDIN_HOME`): the report, a summary per day, your settings and, if you said yes to the AI insights, what the AI wrote |
| **Sends** | nothing over the network. After your yes to the AI insights, a trimmed and cleaned excerpt goes to **your own Claude**, through Claude Code |

Don't take our word for it. Claude Code itself lists everything the plugin can call:

```text
claude plugin validate ./plugins/claudin
```

There is no network call (`$.http`) in the list. Details: [PRIVACY.md](PRIVACY.md) and [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md).

## FAQ

**Does my history go anywhere?**
No. ClaudIn makes no network calls. The report is a file on your computer.

**And the AI insights?**
They only run after your yes. Before each reading, a panel shows the days the AI will read and an estimate in tokens computed by the program; you answer Yes or No this time, Always yes or Never (change it in `/claudin config`). They read only what you typed (trimmed and cleaned of passwords, keys and e-mails), the report's numbers and the texts of Claude's own `/insights`. Never the AI's answers, your files or your commands. The reading stops at the estimate plus 50%, and also if your plan's limit goes above 85%. `/claudin ai off` means Never; `/claudin ai delete` deletes what they wrote.

**Is the dollar amount in "see details" my bill?**
No. It is the list price of the tokens, for reference. If you have a monthly plan, you don't pay that amount. That's why the report talks in tokens and percentages.

**Is it a code audit?**
No. It shows signs in how you work with Claude. It doesn't check your code and doesn't promise anything is safe.

**What does it not see?**
Usage on another computer, in the cloud, over SSH or WSL, and your real bill. The report has a "Not verified" list that says so.

**The `/claudin` command doesn't show up.**
Update Claude Code. Claude opened with `--safe-mode` or `--bare`, or with hooks off, doesn't load plugins, and some companies block plugins installed by the person. Still stuck? [Open an issue](https://github.com/devalexsantos/claudin/issues).

**How do I uninstall it?**
`/plugin uninstall claudin@claudin`, then `/plugin marketplace remove claudin`. Your data stays in `~/.claudin/` until you delete it.

**Why "ClaudIn"?**
**CLAUD** from Claude, **IN** from insights. Claude traded its *e* for insights. Fair deal.

## Contributing

Bug reports, translations and code are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md). The design lives in [docs/](docs/), starting with [docs/01-product.md](docs/01-product.md). Security problems go privately, through [SECURITY.md](SECURITY.md). The pictures on this page come from `npm run readme:images`, inside `dev/`.

## License

[MIT](LICENSE) © 2026 Alex Santos. Short enough to read in less time than the report.

<sub>ClaudIn is an independent project. It is not made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic, PBC.</sub>
