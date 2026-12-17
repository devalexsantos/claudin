# ClaudIn

A Claude Code plugin (a mod) that builds, on the user's computer, an HTML report about their work with Claude: token usage and savings, pace and safety. It is a rereading of Claude's own usage and insights screens for people who have **never seen code**, in English and Brazilian Portuguese, with a careful look and new insights. The numbers come from a program; the AI analyses use **the user's own Claude**, with consent. Free and open source (MIT), distributed from the `devalexsantos/claudin` repository (`docs/15-open-source.md`).

## Before anything

1. Read `docs/ROADMAP.md` to see where the project is, and `CHANGELOG.md` for what changed recently.
2. Read only the documents in `docs/` that your change touches. Decisions (D1…D38 and the founding decisions) are in `docs/decisions.md`.
3. One milestone or one change per conversation. When done, update `docs/ROADMAP.md` or `CHANGELOG.md`, commit, and stop.

## Rules that are not negotiable

Details in `docs/08-security-and-privacy.md`.

- The product **only reads**. It writes only to `~/.claudin/`, which is not `~/.claude/`: Claude's folder is never changed.
- **Nothing goes through us. No network:** the mod never calls `$.http` (a test enforces it).
- **The AI is the user's own, only with recorded consent.** `$.model.complete` lives in a single file (`src/io/model.ts`), on the fast and balanced tiers. `$.model.fork` never.
- **The AI reads little:** what the user typed (trimmed and cleaned by `ai/excerpts.ts` and `ai/redact.ts`), the report's numbers and the `/insights` texts. Never AI answers, tool output, files, commands or settings.
- **No number comes from the AI.** The AI never enters a rating or an estimated gain. The report works without it.
- **Three hooks** (`session.start`, `command.run` and `ui.render`) and only the calls in the allowlist (`docs/06`, section 6; `dev/mod-allowlist.json`).
- **No content outside the AI blocks** (conversation text, code, command arguments, edited file paths) in any output, log or file. **Secret values, nowhere**, not even in a request to the model.
- What the AI writes stays in `~/.claudin/ai/`, in `last.json` and in marked blocks of the report. Never in the conversation summary, a toast, a panel, the daily record, `errors.log` or the anonymous report.
- The product **never says something is safe** and **never says why** something happened.
- **Never print, commit or send real history.** Your machine may hold real conversations, including other people's. Use the probe (`npm run probe`), which shows only field names and counts.
- **What the AI writes about real history is content too.** Don't read or print `~/.claudin/ai/`, `last.json` or a real `report.html`. Only the person who owns that history evaluates the analyses on it.
- **The real model only under decision D19**, only with made-up text, writing down how many calls were made. Day to day, tests use the fake model (`dev/node-host/fake-model.ts`).
- **No line of real history goes into the repository.** Test histories are made up.
- **Don't change Claude's configuration on the machine** (permissions, mode, hooks).
- **Don't publish anything, create accounts, or touch money or secrets.** Prepare and tell the maintainer.
- A failing test is never turned off or loosened. An acceptance number that doesn't match is investigated, not forced.

## How the code is

- **Mod code rules** (`docs/02`, section 3): ES modules with relative `import`; every call written out (`$.fs.read(...)`); a function that receives `$` is an `export function` at the top level; no `const fs = $.fs`; event names as string literals; no Node APIs; no `setTimeout`.
- **`$` only in `hooks/register.ts`, `src/app/` and `src/io/`.** Everything else is pure functions, including `src/ai/`: it builds the request and checks the answer; `io/model.ts` calls the model.
- **The model's answer is data.** Parse it as JSON, check it field by field, cut it at the limit, show it as text. It never becomes an instruction, markup, a path or a command.
- **An instruction to the AI is code with a test:** each one lives in `src/ai/prompts/`, is compared against a stored text, and changing one bumps `labelVersion`.
- TypeScript `strict`, erasable syntax only (no `enum`, no `namespace`). Relative imports **without extension** (`'./x'`): Claude Code's validation reports TS5097 on `'./x.ts'` (M0).
- Code, identifiers, JSON keys, comments, test names and commit messages in English. **Commands in English.** Every text the user reads exists in English and Brazilian Portuguese, with the same keys, in `plugins/claudin/src/report/messages/` (`en.ts` and `pt-BR.ts`; rules in `docs/14`).
- No npm package inside `plugins/claudin/`. No `package.json` there.
- The report interface (`report-ui/`) computes no metric and makes no network request.
- A new development dependency needs a reason in the commit or pull request.
- Glossary of product terms for names in code: `docs/02`, section 5.

## Who the text is for

People who read the report don't know what a token, a cache, a commit or a terminal is, in either language. Before writing any sentence that appears on screen, reread `docs/05`, section 1. A new word goes into the glossary first. The same rules apply to what we ask the AI to write: they are inside the instructions of `docs/12`.

### The argument is token savings (decision D36)

Showing spend in dollars makes readers feel they are paying something extra. So the report, and everything built after it, talks about **token savings**: how much can be saved and how much has been saved.

- Talk in **share of usage and in tokens**, for everyone, whether they pay by plan or by usage. People on a plan also see the share of the limit.
- **Dollars only in "see details" of Token usage and in About**, always as list price. Never in a headline, rating, conversation summary, toast, panel or AI analysis.
- Whenever possible, a new feature, screen or sentence should answer **"how much does this save?"**. Use "usage" and "savings" rather than "spend" and "cost".
- The detailed rule is in `docs/05`, section 1, rules 3 and 10.

## Commands

Inside `dev/`:

| Command | Does |
| :- | :- |
| `npm run check` | types, tests, mod tests, allowlist and generated files up to date. Must pass before every commit |
| `npm test` | vitest: unit, golden, privacy, parity, AI analyses with the fake model |
| `npm run test:mod` | `claude plugin test` inside `plugins/claudin/` |
| `npm run validate` | `claude plugin validate` and the allowlist check |
| `npm run build` | builds the report and generates `template.generated.ts`, `prices.generated.ts` and `version.ts` |
| `npm run probe` | probe of the real format, without content |
| `npm run acceptance` | acceptance against the maintainer's local reference sample (Test 2; runs with the AI analyses off) |
| `npm run eval:ai` | evaluation of the analyses with the real model, on the synthetic set. **Uses the maintainer's plan: only under decision D19** |

Run it for real, without opening a conversation: `claude -p "/claudin" --plugin-dir ./plugins/claudin`. With `CLAUDIN_HOME` pointing to a test folder with no recorded consent, that run never calls the model. The report in that folder is built from real history: delete it without opening it.

Never edit `*.generated.ts` or `version.ts` by hand.

## When to stop and ask

- A decision that belongs to the maintainer, that blocks the work and has no answer in `docs/decisions.md`.
- Anything that requires copying, moving or deleting real history.
- Any call to the real model not covered by decision D19, and any wish to send the model more than `docs/12`, section 4, allows.
- A difference between what the machine shows and what the documents say that would change a metric, a privacy rule or the mod's design.
- Anything that needs a value only the maintainer has (account, key, payment).
- Any action that leaves this machine.
