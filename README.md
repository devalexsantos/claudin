# ClaudIn

**Find out how many tokens you can save in your work with Claude Code.** ClaudIn reads the history Claude Code already keeps on your computer and builds a report in English or Portuguese for people who have never seen code: how much of your usage you can save and how, how the work is going, and what risks show up.

Free and open source (MIT). Everything runs on your computer.

![The top of the ClaudIn report, with example data](assets/report-en.png)

*Picture made with made-up example data.* · [Leia em português](README.pt-BR.md)

## What it does and doesn't do

- **It only reads.** ClaudIn reads Claude Code's history and writes only to its own folder, `~/.claudin/`. Claude's folder is never changed.
- **No network.** ClaudIn makes no network calls. The report is built on your computer and opens in your browser.
- **The numbers come from a program**, not from an AI: tokens, share of usage, share of the plan limit, time and conversations.
- **The AI analyses are optional** and use **your own Claude**, only after you allow it (details below). The report works without them.
- **It is not a code audit** and does not guarantee safety. It shows signs in how you work.

## What you need

- **Claude Code 2.1.326 or newer** (recommended: 2.1.339 or newer). To see your version, type `/status` in Claude. The app updates itself; in the terminal, run `claude update`.
- A browser.

## Install

In a Claude Code conversation, type the two commands:

```text
/plugin marketplace add devalexsantos/claudin
/plugin install claudin@claudin
```

Or, in a terminal:

```text
claude plugin marketplace add devalexsantos/claudin
claude plugin install claudin@claudin
```

**Turn on automatic updates:** type `/plugin`, open the **Marketplaces** tab, pick `claudin` and turn on automatic updates. Claude Code changes how it keeps history without notice, and ClaudIn needs to keep up. Otherwise, update by hand with `/plugin marketplace update claudin`.

## First use

Type `/claudin`. The first time, a panel asks for the language (English or Portuguese, with your Claude's language already selected). The report comes right after and opens in your browser.

## Commands

| Command | What it does |
| :- | :- |
| `/claudin` | report for the project of the folder where you opened Claude, last 7 and 30 days |
| `/claudin global` | report for all projects together |
| `/claudin period 2026-12-01 2026-12-15` | adds a period you choose |
| `/claudin done 1` | marks action 1 as done; the report starts measuring the savings achieved |
| `/claudin anon` | saves a version without project names, to show someone |
| `/claudin config` | language, opening the page by itself, default scope and period, AI analyses |
| `/claudin ai on` · `ai off` · `ai delete` | turns the AI analyses on or off, or deletes what the AI wrote |
| `/claudin help` | lists the commands |

## Examples

1. **"Where can I save tokens?"** Open Claude in your project folder and type `/claudin`. The top of the report shows the action that saves the most, as a share of your usage.
2. **"How am I doing across all my projects?"** Type `/claudin global`. Ratings for Token use, Pace and Safety, for all projects together.
3. **"Did that change help?"** Do one of the report's actions, then type `/claudin done 1`. The next reports measure how much your usage per work day went down.

## How to read the report

- **Token savings**, at the top: how much of your usage the action that saves the most can save and, after you mark an action as done, how much your usage per work day went down.
- **Three ratings**, green, yellow or red: **Token use**, **Pace** and **Safety**. "No rating" when there isn't enough data yet.
- **Actions**: what to do first, with the estimated savings of each.
- **Dollar amounts**: only in "see details" and in About, at list price. **It is not your bill.** If you have a monthly plan, you don't pay that amount.
- **Not verified**: what ClaudIn has no way to check, such as usage on another computer or your real bill.

## What ClaudIn reads, writes and sends

| | What |
| :- | :- |
| **Reads** | Claude Code's history and settings under `~/.claude/` (or `CLAUDE_CONFIG_DIR`); the texts of Claude's own `/insights`, if they exist; in the current project, the git history and the names of `.env` files, to look for exposed secrets |
| **Runs** | `git` (read-only commands) in the current project, and the command that opens the report in your browser |
| **Writes** | only in `~/.claudin/` (or `CLAUDIN_HOME`): the report, a summary per day, your settings and, if you turned them on, what the AI wrote |
| **Sends** | nothing over the network. With the AI analyses turned on, a trimmed and cleaned excerpt goes to **your own Claude**, through Claude Code (see below) |

Secret values never appear in the report, in any file or in a request to the model. Details: [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md) and [PRIVACY.md](PRIVACY.md).

## AI analyses

They are optional. The first time, ClaudIn asks in a panel whether it may use your Claude.

- **What is read:** only what you typed in conversations, trimmed and cleaned of passwords and keys, the report's numbers and the texts from Claude's own `/insights`. Never the AI's answers, files, commands or settings.
- **Where it goes:** to the AI provider you already use in Claude Code, through your own account.
- **How much it uses:** a small part of your plan, on the fast model, with at most 12 requests per report. The report shows how much it used, in tokens. If your plan's limit goes above 85%, the analyses stop by themselves.
- **Turn off:** `/claudin ai off`. To turn back on: `/claudin ai on`.
- **Delete what the AI wrote:** `/claudin ai delete`.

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
- **Something else:** [open an issue](https://github.com/devalexsantos/claudin/issues).

## How to check what the plugin does

All the code is in this repository, in `plugins/claudin/`. Claude Code itself shows everything the plugin can call:

```text
claude plugin validate ./plugins/claudin
```

Read the `hooks:`, `calls:` and `env reads:` lines. There is no network call (`$.http`) in the list.

## Uninstall, and where the data lives

- Uninstall: `/plugin uninstall claudin@claudin`, then `/plugin marketplace remove claudin`.
- The data lives in `~/.claudin/` (on Windows, `C:\Users\<you>\.claudin\`). Uninstalling doesn't delete that folder; delete it yourself if you want.

## Contributing

Bug reports, translations and code are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). The design is documented in [docs/](docs/), starting with [docs/01-product.md](docs/01-product.md) and [docs/02-architecture.md](docs/02-architecture.md). To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Alex Santos.

ClaudIn is an independent project. It is not made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic, PBC.
