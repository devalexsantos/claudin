# Security policy

ClaudIn reads sensitive data: the history of your work with Claude Code. Problems that could expose that data are taken seriously.

## Reporting a problem

Please **do not open a public issue** for a security problem. Instead:

- use GitHub's private reporting: the **Security** tab of [devalexsantos/claudin](https://github.com/devalexsantos/claudin/security), then **Report a vulnerability**; or
- email **devalexsantos@gmail.com** with "ClaudIn security" in the subject.

Include the Claude Code version, the ClaudIn version, the operating system and the steps to reproduce. **Do not send real conversations, reports or files from `~/.claudin/`**; describe the problem with made-up data.

You should get an answer within 7 days. When a fix is ready, a new version is published and the problem is described in [CHANGELOG.md](CHANGELOG.md), with credit if you want it.

## What counts

For example:

- any content from a conversation, a file, a command or a secret appearing outside the places [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md) allows;
- any write outside `~/.claudin/`, or any change to `~/.claude/`;
- any network call, or any call to the model without recorded consent;
- a way for text written by the model, or found in the history, to run as code or as an instruction, or to be shown as HTML in the report.

## Supported versions

Only the latest published version gets fixes.
