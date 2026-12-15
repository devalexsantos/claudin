# ClaudIn

**Find out how many tokens you can save in your work with Claude Code.** ClaudIn reads the history Claude Code already keeps on your computer and builds a report in English (or Portuguese) for people who have never seen code: how much of your usage you can save and how, how the work is going, and what risks show up.

![The top of the ClaudIn report, with example data](assets/report-en.png)

*Picture made with made-up example data.* · [Leia em português](README.md)

## What it does and doesn't do

- **It only reads.** ClaudIn reads Claude Code's history and writes only to its own folder, `~/.claudin/`. Claude's folder is never changed.
- **Nothing goes through us.** The report is built on your computer and opens in your browser. The only connection to us is the license check, which carries only the key, a random number for this installation and the product name.
- **The numbers come from a program**, not from an AI: tokens, share of usage, share of the plan limit, time and conversations.
- **The AI analyses are optional** and use **your own Claude**, only after you allow it (details below). The report works without them.
- **It is not a code audit** and does not guarantee safety. It shows signs in how you work.

## What you need

- **Claude Code 2.1.326 or newer** (recommended: 2.1.339 or newer). To see your version, type `/status` in Claude. The app updates itself; in the terminal, run `claude update`.
- A browser.
- A ClaudIn license. **There is no free version:** without a license, ClaudIn reads nothing and creates no report.

## Install

In a Claude Code conversation, type the two commands:

```text
/plugin marketplace add TO-BE-DEFINED/claudin
/plugin install claudin@claudin
```

**Turn on automatic updates:** type `/plugin`, open the **Marketplaces** tab, pick `claudin` and turn on automatic updates. Claude Code changes how it keeps history without notice, and ClaudIn needs to keep up. Otherwise, update by hand with `/plugin marketplace update claudin`.

## First use

Type `/claudin`. A panel opens with two steps:

1. **Language:** English or Portuguese, with your Claude's language already selected.
2. **License key:** paste the key from your purchase email and press Enter. The field shows only asterisks, and a key pasted there doesn't go into the conversation with the AI.

The report comes right after and opens in your browser.

## Commands

| Command | What it does |
| :- | :- |
| `/claudin` | report for the project of the folder where you opened Claude, last 7 and 30 days |
| `/claudin global` | report for all projects together |
| `/claudin period 2026-12-01 2026-12-15` | adds a period you choose |
| `/claudin done 1` | marks action 1 as done; the report starts measuring the savings achieved |
| `/claudin anon` | saves a version without project names, to show someone |
| `/claudin config` | language, opening the page by itself, default scope and period, AI analyses |
| `/claudin activate` | activates the license: opens the field to paste the key |
| `/claudin deactivate` | frees the license on this computer, to use it on another |
| `/claudin license` | shows whether the license is active |
| `/claudin help` | lists the commands |

## How to read the report

- **Token savings**, at the top: how much of your usage the action that saves the most can save and, after you mark an action as done, how much your usage per work day went down.
- **Three ratings**, green, yellow or red: **Token use**, **Pace** and **Safety**. "No rating" when there isn't enough data yet.
- **Actions**: what to do first, with the estimated savings of each.
- **Dollar amounts**: only in "see details" and in About, at list price. **It is not your bill.** If you have a monthly plan, you don't pay that amount.
- **Not verified**: what ClaudIn has no way to check, such as usage on another computer or your real bill.

## AI analyses

They are optional. The first time, ClaudIn asks in a panel whether it may use your Claude.

- **What is read:** only what you typed in conversations, trimmed and cleaned of passwords and keys, the report's numbers and the texts from Claude's own `/insights`. Never the AI's answers, files, commands or settings.
- **Where it goes:** to the AI provider you already use in Claude Code, through your own account. It doesn't go through us.
- **How much it uses:** a small part of your plan, on the fast model, with at most 12 requests per report. The report shows how much it used, in tokens. If your plan's limit goes above 85%, the analyses stop by themselves.
- **Turn off:** `/claudin ai off`. To turn back on: `/claudin ai on`.
- **Delete what the AI wrote:** `/claudin ai delete`. Works with or without a license.

## Limits

- Only Claude Code, and only what is on this computer.
- Claude Code keeps about 30 days of detail. ClaudIn keeps a summary per day from the first time it runs, and the history grows over time.
- Pace is experimental.
- It is not a code audit.

## "The /claudin command doesn't show up"

- **Old Claude Code:** update (see "What you need"). On some old versions the command shows up and answers "Update Claude Code".
- **Safe mode:** Claude opened with `--safe-mode` or `--bare`, or with hooks turned off, doesn't load ClaudIn.
- **A company that blocks plugins:** some organizations don't allow plugins installed by the person. Talk to whoever manages Claude at your company.
- **Sessions over WSL, SSH or in the cloud:** ClaudIn doesn't run there.

## How to check what the plugin does

All the code is in this repository, in `plugins/claudin/`. Claude Code itself shows everything the plugin can call:

```text
claude plugin validate ./plugins/claudin
```

Read the `hooks:`, `calls:` and `env reads:` lines. The only network call (`$.http.fetch`) is in `src/io/license-http.ts` and talks only to the license service.

## Uninstall, and where the data lives

- Uninstall: `/plugin uninstall claudin@claudin`.
- The data lives in `~/.claudin/` (on Windows, `C:\Users\<you>\.claudin\`): the report, the daily records, the settings, the license and, if you turned them on, what the AI wrote. Uninstalling doesn't delete that folder; delete it yourself if you want.

## License

- ClaudIn is **paid only**, with a lifetime license: without an active license, it does nothing.
- **Buy:** TO BE DEFINED.
- **Computers:** the key works on up to 3 computers at the same time. To switch computers, run `/claudin deactivate` on the old one and `/claudin activate` on the new one.
- **What "lifetime" covers:** all version 1 updates, including those that keep up with Claude Code changes, while version 1 is maintained, for at least 12 months from purchase.
- **Without internet:** once activated, the license keeps working on this computer.
- The code is visible, but that doesn't make it free: see the `LICENSE` file.
