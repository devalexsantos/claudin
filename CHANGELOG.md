# Changelog

All notable changes to ClaudIn. Versions follow [semantic versioning](https://semver.org/).

## Unreleased

- Fix: the AI analyses could come back empty. Some models think even when not asked, and the thinking used up the whole reply (3,098 tokens against a cap of 1,050), so the conversations were never labeled. Calls now ask for low effort and leave room for thinking.
- When the AI cannot label a batch of conversations, `errors.log` now says why, as a code with a count and no content. Before, the failure left no trace An API error keeps its HTTP status (`api-error 529`), apart from an empty reply.
- The notice about conversations still unread is plainer: "The AI could not read 3 of 3 conversations yet. It tries again the next time you run /claudin."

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
