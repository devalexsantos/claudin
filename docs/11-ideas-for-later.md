# 11 · Ideas for later

Everything here is **outside** the product described in `docs/ROADMAP.md`. It is written down so it does not get lost and so nobody starts on it on their own. Each item only enters the plan after a decision by the owner.

## 1. Dropped by the owner on 2026-12-14

These items were planned at some point and then taken out. Do not reopen them without an explicit request.

| Item | What it was | Why it was dropped |
| :- | :- | :- |
| Desktop app (Electron) for Mac and Windows | its own window, add a project by pointing at the folder, resync | the product is now delivered the way Claude delivers things: an HTML report |
| Account with login and password | sign in to use it | there is no service behind the product: it makes no network calls |
| History in the cloud | the daily record surviving a change of computer | no user data reaches us |
| Credits and pay-per-use features | analysis done with AI on our server | the analyses use the person's own Claude; there is no cost to us per report and no data reaching us |
| Measuring several AIs (Codex, Gemini and others) | one reader per AI, a separate report per AI | Claude Code only |

What is still useful from these ideas, if they ever come back: the daily record (`DayRecord`) is already a small format, with no content, ready to be exported; the Claude reader sits behind its own contract (`parse/` and `io/history-files.ts`), which makes it easier to add another source.

## 2. Taking the history to another computer, without a cloud

`/claudin export` would write a file with the daily records; `/claudin import <file>` would read it on the new computer. This solves the change of machine without a server. Careful: the file has project names; offer the anonymous version.

## 3. A quick look inside Claude

The mod can open a panel next to the conversation, draw above the message box and add a status line. Possible uses:

- a small panel with the three scores and the first action, for those who do not want to open the browser;
- the size of the current conversation with the color of the scale, always visible.

The first version already uses panels, but only for a few specific things: the consent question and the settings. (It also had one for the license key, removed when ClaudIn went free and open source; see `docs/15-open-source.md`.)

Cautions: the panel only draws text, boxes and buttons on every surface (SVG charts only in the app and in VS Code); and anything that stays on screen all the time must be possible to turn off.

## 4. Warning in the moment

Instead of measuring afterwards, warn while it happens: "this conversation went past 150 thousand", "you are about to delete a whole folder", "two conversations are publishing at the same time". Technically this is a hook on tool or turn events.

Cautions before doing it:

- A mod that watches every command is exactly the kind of extension ClaudIn points out as a point of attention. Today the product promises **three hooks**, none of them on tools or on requests; this would change the promise. It has to be optional, explained and possible to turn off.
- Each hook adds delay to every action the AI takes.
- Blocking an action means becoming a security control, and today the product only measures.

## 5. Applying actions

The product would apply the low-risk actions: show exactly what changes, keep a copy of the settings file, apply and offer undo. Never for actions "with follow-up". This needs careful design: changing a permission rule is changing a security control, and today the product promises it only reads. Claude itself already applies part of the usage settings through the `/usage` screen; ClaudIn points there.

## 6. More insights

| Idea | Source | Note |
| :- | :- | :- |
| Size of what was delivered (lines and files per delivery) | `git log --numstat` | a vanity number; only if the pilot asks for it |
| The request that used the most | history | without showing the text; only day, time and conversation |
| How long the AI waited for you | the user's response times in `session-meta` | the reverse of "time waiting" |
| Typical week versus this week | daily records | needs at least 8 weeks |
| Usage with a cheaper model, by kind of task | history | today only the calculation for the whole period exists (N8) |

The rules of `docs/04-metrics.md`, section 5.1, apply to any of them.

Ideas for the AI layer, all under the rules of `docs/12-ai-analyses.md`:

| Idea | Note |
| :- | :- |
| Also read the AI's answers, not only what the user typed | would make it possible to point out where the AI misunderstood; costs much more and sends much more content. Only with new consent |
| Ask the report ("why was Tuesday so expensive?") | the user would write the question in a panel field; the AI would answer using only the report's numbers |
| Reading of the month and the quarter | the same analysis I1, with the daily records |
| Suggested order for the actions | today the order comes from the program, and it should stay that way; the AI could only explain the order |
| Translation done by the browser | desktop Chrome and Edge have an on-device translator; this does not hold for Firefox, Safari and phones, and it may not work on a file opened from disk |

## 7. Card to share

An image or a short page with the highlights of the month, made for social media, in the style of the year-in-review pages that already exist for Claude Code. It helps spread the word. It has to come out of anonymous mode and must not show cost unless the user chooses to.

## 8. Reais instead of dollars

Showing amounts in Brazilian reais requires an exchange rate. Without network access, the user would enter the rate in a settings file. Decision D13 keeps dollars only in the first version.

## 9. Other languages

The texts already live in message catalogs. What is missing is translating and reviewing the tone for English and Spanish, and translating the label tables for the `/insights` data.

## 10. Reminder

A discreet notice ("7 days since the last report") when Claude opens. Only with consent, because it would be the mod doing something without the user asking.

## 11. Calibrated scale

The scale's limits are provisional and no usage data reaches us, so there is no way to calibrate them with data from many users. Possible paths: ask the pilot users to send the anonymous report on their own; publish where each limit comes from and accept corrections.

## 12. Faster reading

Only if M0 or real use show a need:

- read only the end of a conversation file that grew, instead of reading it all again;
- parse lines with a WebAssembly module (`$.wasm`);
- get ahead on reading in small steps when the session opens (decision D12).

## 13. Mentor or team view

A mentor follows the progress of several clients; a lead, that of a team. Without a cloud, this would be done by exchanging anonymous reports or exported files (item 2).

## 14. Comparison with other users

"You use more than most vibe coders like you." This is the only thing only a server of ours could deliver: it needs numbers from many people, with consent. It does not need AI. It would change the promise that nothing passes through us, so it is a big decision.

## 15. Directories and reach

- Submit the plugin to Anthropic's plugin directory (goes through review). Decided in A0 (2026-12-16): no submission for now; distribution is through the project's own repository (`docs/15-open-source.md`).
- ~~Free version as an entry point~~: dropped by the owner on 2026-12-14, when the product was paid only. Superseded on 2026-12-16: ClaudIn as a whole became free and open source (`docs/15-open-source.md`).
- An MCP server or a skill as installation alternatives for those who cannot use mods. They cost context in every conversation and one AI turn per use; only if a distribution channel requires it.

## 16. More than one subject per conversation

Today the AI gives each conversation one subject and one kind of work, and the whole conversation's usage goes to it. A conversation that moved from the login to the reports counts only for the main one. Idea (2026-12-17): ask for up to 2 or 3 subjects per conversation and split the usage between them. Open points: the split must come from the program, never from a number the AI writes (for example, by which requests mention each subject); the label instruction changes, so `labelVersion` goes up and every conversation is read again; and the excerpt still shows only part of a long conversation.
