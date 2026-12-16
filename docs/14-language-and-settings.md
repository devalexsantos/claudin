# 14 · Commands in English, language and settings

> Decision by the owner on 2026-12-14, after M3.5 (decision D27 in `docs/decisions.md`). **Implemented in M3.6**, except what belongs to M8 onwards (section 4). **This document prevails over the others** wherever they speak of command names, language or settings. Milestone: **M3.6**.

## 1. The change

1. **Commands are in English, for everyone.** The chosen language does not change the commands. Since the product had not been released yet, the Portuguese names were dropped without aliases.
2. **ClaudIn speaks English or Brazilian Portuguese**, as the person chooses. The language applies to **everything they read**: the summary in the terminal, the notices, the panels, the report page and the texts the AI writes.
3. **The first run opens the initial setup** with the language already suggested. The person confirms with Enter or changes it.
4. **`/claudin config`** opens the settings panel: language, AI analyses, open the page automatically, default scope and default period.
5. **`$.fs.rename` and `$.fs.remove` enter the allowlist**, only for paths inside `~/.claudin/` (decision D28 by the owner).

## 2. The owner's answers

| Question | Answer |
| :- | :- |
| What does the language apply to? | To everything the person reads: terminal, panels, report and AI analyses |
| What happens the first time? | The panel asks, with the language of the person's Claude already selected |
| What goes into `/claudin config`? | Language, AI analyses (on, off and tier), open the page automatically, default scope, default period |
| When? | In a new milestone, M3.6, before M4 |
| Delete and rename in `~/.claudin/`? | Allow both |

## 3. Rules

### 3.1 Commands

| Command | Does | Before |
| :- | :- | :- |
| `/claudin` | report for the project of the session's folder (or for the default scope, if the person changed it) | same |
| `/claudin global` | all projects together | same, without `tudo`, `todos` |
| `/claudin project` | the folder's project, even with the default scope set to `global` | new |
| `/claudin period YYYY-MM-DD YYYY-MM-DD` | adds a custom period | `periodo` |
| `/claudin anon` | report with "project 1", "project 2" instead of the names | `anonimo` |
| `/claudin done <n>` | records that action n was applied today | `feito` |
| `/claudin config` | settings panel (section 3.4) | `ajustar` |
| `/claudin hide <code>` | hides a finding of the AI analyses | `ocultar` |
| `/claudin ai on`, `ai off`, `ai delete` | turns the AI analyses on (counts as consent); turns them off; deletes what the AI wrote and turns them off | `ia ligar`, `ia desligar`, `ia apagar` |
| `/claudin ai on <I1…I10>`, `ai off <I1…I10>` | turns one kind of analysis on or off | `ligar`, `desligar` |
| `/claudin help` | lists the commands, in the person's language | `ajuda` |

The license commands (`activate`, `deactivate`, `license`) were removed when ClaudIn went free and open source (see `docs/15-open-source.md`).

- Unknown word: shows the help, in the person's language. It does not try to guess.
- Commands accept upper and lower case (`Global` = `global`).
- The command hint (`argumentHint`) is in English and does not change with the language: `[global|project] [period YYYY-MM-DD YYYY-MM-DD] | config | help`.
- The command description (`description`) is registered in the saved language; before the first setup, in English.

### 3.2 Languages

- Codes: `en` and `pt-BR`. Another language later is just a new catalog (section 6).
- **Suggestion the first time:** the `language` key of the person's Claude settings (`$.settings.read()`, already in the allowlist). If the text contains "portug" or starts with `pt`, it suggests `pt-BR`; any other value, or none, suggests `en`. Only that key is looked at, and the value is neither stored nor shown.
- **Before there are any settings** (for example, in `claude -p`, without a panel), the suggestion applies, without writing anything.
- **Catalogs:** `src/report/messages/en.ts` and `src/report/messages/pt-BR.ts`, with the **same keys**. A test fails if a key is missing in one of them, if there is an extra one, or if the placeholders (`{calls}`, `{from}`…) differ.
- **Writing rules:** those of `docs/05`, section 1, apply in both languages: no jargon (no "token", "cache", "commit" on screen), short sentences, never say something is safe, never say why. The glossary in `docs/05` gets an English column.
- **Numbers and dates** follow the language: `1,234.5` and `12/14/2026` in `en`; `1.234,5` and `14/12/2026` in `pt-BR`. The currency stays the dollar (D13).
- **HTML report:** the bundle carries `locale`; the page uses only that language's catalog, embedded at generation time. The page still makes no network request.
- **AI:** the instructions in `src/ai/prompts/` say which language to write in (`{language}` in the request), and changing that bumps `labelVersion`. The `/insights` labels translated by table exist in both languages. In English, the free texts of `/insights` need no translation (I10 only translates when the language is `pt-BR`).
- **Switching language** deletes nothing; the AI analyses already saved stay in the language they were made in until the next generation. The next report already comes out in the new language.

### 3.3 Initial setup

> **Decision D37 (2026-12-15)** tied the initial setup to the license activation panel. The license was removed when ClaudIn went free and open source (see `docs/15-open-source.md`); the first use now has only the language panel, as described below.

On the first **interactive** run of `/claudin`, before reading the history:

1. A panel with the list of languages, the suggestion selected (arrows and Enter, the design checked in M0). The command answers right away ("Choose ClaudIn's language in the panel…") and nothing from the history is read before the choice. Once the language is chosen, the panel closes and the requested report is generated, with the "ready" notice. Esc or close: nothing is saved and no report comes out; the next `/claudin` asks again. If the panel does not open, it continues with the suggestion, without saving, and the summary starts by saying how to change it.
2. After the language, the consent panel for the AI analyses (`docs/12`), already in the chosen language.
3. Writes `~/.claudin/settings.json` and goes on to the report.

In `claude -p` (no panel), it does not ask: it uses the suggestion and the AI analyses stay off.

### 3.4 `/claudin config`

A panel with a list; each line shows the current value and Enter opens the options for that line.

| Setting | Options | Default |
| :- | :- | :- |
| Language | English, Português (Brasil) | the suggestion from section 3.2 |
| AI analyses | on, off | off until consent |
| AI analyses tier | fast, balanced (more expensive) | fast (D7) |
| Open the page automatically | yes, no (only shows the path) | yes |
| Default scope of `/claudin` | this project, all projects | this project (D26) |
| Period the page opens on first | 7 days, 30 days | 7 days |

- Turning the AI analyses on here **is** consent: the panel shows the same consent text as `docs/12` before saving.
- Everything lives in `~/.claudin/settings.json`, with `schemaVersion`. An unknown value or an unreadable file becomes the default, without an error.
- In `claude -p`, `/claudin config` shows the current values and explains that settings are changed in a normal Claude session.

### 3.5 Deleting and renaming

- `$.fs.rename` and `$.fs.remove` enter the allowlist (`dev/mod-allowlist.json` and `docs/06`, section 6) and are called by **only one** file in `src/io/`, with a guard that refuses any path outside `~/.claudin/` (or `CLAUDIN_HOME`) and any path with `..`. A test of the guard is mandatory, including with `~/.claude/`.
- Uses: write `report.html`, `last.json`, `settings.json` and the files in `ai/` to `<name>.tmp` and rename (a swap in one go); delete cache entries for files that disappeared from the history; `/claudin ai delete` deletes the files in `ai/` (except `usage.json`).

## 4. Impact on the milestones

| Milestone | Changes |
| :- | :- |
| **M3.6 (new)** | everything in this document that does not depend on AI or on the license: commands in English, the two catalogs, numbers and dates per language, initial setup (language only; consent comes in M8), `/claudin config` with the settings that already exist, `settings.json`, delete and rename with the guard, atomic swap of the files |
| M4 to M7 | every new sentence is born in both catalogs |
| M8 | consent in the initial setup flow; AI settings in `/claudin config`; instructions with `{language}`; the synthetic evaluation covers both languages within the 60 calls of D19 (proposal: 40 in `pt-BR` and 20 in `en`) |
| M9 and M10 | the page in both languages; the visual test runs in both |
| M11 | removed: it was the license milestone (`activate`, `deactivate` and `license` in both languages); see `docs/15-open-source.md` |
| M12 | README in English and in Portuguese |

## 5. What belongs to the owner

- Review the English text of the catalogs, as they review the Portuguese (checks in M3.6 and M10).

## 6. Adding a language

For contributors. This only collects what the rules above and the code in `plugins/claudin/src/report/messages/` already establish.

1. **A new catalog.** Create `plugins/claudin/src/report/messages/<code>.ts` exporting a `Record<MessageId, string>`, like `en.ts`. `MessageId` comes from `pt-BR.ts`, so the new file must have **exactly the same keys** as `en.ts` and `pt-BR.ts`, and the same placeholders (`{calls}`, `{from}`…) in each value. The catalog test (`dev/test/unit/locale-settings.test.ts`) fails on a missing key, an extra key or different placeholders.
2. **The language code.** Add the code to `Locale`, `LOCALES`, `LOCALE_NAMES` (the language's name in its own language) and `isLocale` in `plugins/claudin/src/model/locale.ts`, and return the new catalog in `messagesFor` (`plugins/claudin/src/report/messages/index.ts`). Decide whether `suggestLocale` should suggest it from the `language` key of the Claude settings (section 3.2).
3. **Numbers and dates.** Give the language its number and date format (section 3.2; today in `plugins/claudin/src/util/format.ts`).
4. **AI.** Give the instructions in `src/ai/prompts/` the language name for `{language}` and the `/insights` label tables in the new language (section 3.2). Changing an instruction bumps `labelVersion`.
5. **Writing rules.** The rules of `docs/05`, section 1, hold in every language: no jargon on screen, short sentences, never say something is safe, never say why. Commands stay in English (section 3.1). Add the language's column to the glossary in `docs/05`.
6. **Do not change numbers.** The language only changes text, number and date format: the report's numbers must be the same in every language (there is a test for this in `en` and `pt-BR`).
7. Run `npm run check` in `dev/` before opening a pull request.
