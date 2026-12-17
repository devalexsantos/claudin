# Privacy

ClaudIn is a Claude Code plugin that runs entirely on your computer. This page says what it reads, what it keeps and what leaves your computer. The detailed rules, and the tests that enforce them, are in [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md).

## Who collects what

**Nobody.** ClaudIn makes no network calls. The project and its maintainer receive no data, no usage statistics and no error reports from your computer.

## What ClaudIn reads

- Claude Code's history and settings under `~/.claude/` (or the folder in `CLAUDE_CONFIG_DIR`).
- The texts of Claude's own `/insights` report, if they exist.
- In the current project: the git history and the names of `.env` files, to look for exposed secrets. Secret values are never kept or shown.

It never writes to `~/.claude/`.

## What ClaudIn keeps, and where

Everything is in `~/.claudin/` (or the folder in `CLAUDIN_HOME`), on your computer:

- the report (`report.html`) and a version without project names, if you ask for one;
- a summary per day: numbers only, no conversation content;
- your settings;
- if you said yes to the AI insights, what your Claude wrote about your work (`~/.claudin/ai/`).

It is kept until you delete it. `/claudin ai delete` deletes what the AI wrote. Uninstalling the plugin doesn't delete the folder; you can delete it yourself at any time.

## What leaves your computer

Only after your yes to the AI insights (ClaudIn asks before each reading, with an estimate in tokens, unless you chose Always yes or Never; `/claudin ai off` means Never):

- a trimmed excerpt of **what you typed** in conversations, cleaned of passwords, keys and e-mail addresses;
- the report's numbers;
- the texts of Claude's own `/insights`.

They go to **your own Claude**, through Claude Code, under your own account and the terms of your AI provider. Never sent: the AI's answers, files, commands, tool output, settings or secret values.

## Children

ClaudIn is not intended for people under 18.

## Contact

Questions: [open an issue](https://github.com/devalexsantos/claudin/issues) or email devalexsantos@gmail.com. Changes to this page are listed in [CHANGELOG.md](CHANGELOG.md).
