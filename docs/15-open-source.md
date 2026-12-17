# 15 · ClaudIn, free and open source

> **A0 decisions (2026-12-16):**
> - MIT license;
> - **no submission to Anthropic's directory**: distribution through the project's own repository, `github.com/devalexsantos/claudin`, installed with `claude plugin marketplace add devalexsantos/claudin`;
> - contact and author: Alex Santos, `devalexsantos@gmail.com`;
> - Portuguese documents archived outside the repository;
> - the name "ClaudIn" stays for now;
>
> Because of this, section 2.2 (§1.G of the policy) and section 4 (directory submission) remain for reference only. The A6 items that were only directory requirements (demo mode, 256 KiB limit) become optional.
>
> **Decided by the owner on 2026-12-16.** ClaudIn is no longer sold. It becomes a free, open-source plugin, with English as the project's main language and the screens in English and Portuguese. This document replaces M11 (license), the sales part of M13 and the former `docs/10` (license and sale, removed). Milestones A0 to A8 come after the milestones in `docs/ROADMAP.md`.

## Status

| Milestone | State |
| :- | :- |
| A0 · Owner decisions | done (2026-12-16) |
| A1 · History with the personal email | done: author and committer of every commit rewritten to `Alex Santos <devalexsantos@gmail.com>` |
| A2 · Remove the license | done: license, license service and all network use removed |
| A3 · New name | not needed for now (A0: the name "ClaudIn" stays) |
| A4 · Audit for publishing | done: no secrets found in the files or in the history; the sales material and `dev/spike` (the M0 mod proof) archived outside the repository |
| A5 · English | done |
| A6 · Open-project structure | done |
| A7 · Manifest and version 1.0.0 | done |
| A8 · Publishing (owner only) | to do |

## 1. What changes and what stays

**Stays:**
- the privacy rules of `docs/08`;
- AI only with consent, and no number coming from it;
- the two languages on screen;
- the token-savings argument (D36).

**Changes:**
- There is no license, key, license service or network. The product is 100% local; the only outside call is the person's own model, with consent.
- The project speaks English:
  - main README;
  - documentation;
  - `CLAUDE.md`;
  - comments;
  - test names;
  - commits.
- The git history carries the owner's personal email: **Alex Santos `<devalexsantos@gmail.com>`**.
- Distribution is through the project's own catalog on GitHub and, if Anthropic accepts it, the official directory. (A0 decided: no directory submission for now.)

## 2. What the official pages say (read on 2026-12-16)

Sources:
- [Publish a plugin](https://code.claude.com/docs/en/plugins/publish)
- [Submit your plugin](https://claude.com/docs/plugins/submit)
- [Pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist)
- [Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)
- [Trademark Guidelines](https://www.anthropic.com/legal/trademark-guidelines)

### 2.1 Two distribution paths

| Path | How | Review | Who it reaches |
| :- | :- | :- | :- |
| **Own catalog** | `.claude-plugin/marketplace.json` in a public repository. "Once the file is in the repository, the plugin is published, with no submission form." | None | Whoever runs `claude plugin marketplace add <owner>/<repo>` and `claude plugin install claudin@<catalog>` |
| **Anthropic's directory** | Portal `claude.ai/directory/manage` → Submit new → Plugin bundle | Automatic validation, a security scan and, sometimes, a reviewer | claude.ai, Cowork and Claude Code (through account sync, as `<name>@synced`) |

The own catalog works on the day the repository becomes public. The directory depends on question 2.2.

### 2.2 The point that may block the directory

The Software Directory Policy says:
- **§1.G:** "must not query or extract data from Claude's memory, chat history, conversation summaries, or user-generated or uploaded files and must not persistently store or use conversation content to build user profiles."
- **§1.E:** "must not collect extraneous conversation data, even for logging purposes."

ClaudIn reads the history in `~/.claude/projects`, but only on the person's machine: nothing leaves it, and what the AI reads is cut and cleaned. The policy does not say whether local reading is included. **Only Anthropic can answer.** Ask before investing in the submission. Note that Session Report, which reads the same history, is in the official catalog; but it is Anthropic's own.

If the answer is "no", ClaudIn goes through its own catalog, and the rest of this plan does not change.

### 2.3 Directory requirements that become tasks

- **Account:** a paid claude.ai plan and GitHub connected to claude.ai, with push permission on the repository.
- **Name:** kebab-case, built on a name of the project's own. It cannot be just `claude`, nor anything that looks official. A `displayName` and `author.name` that could be confused with a known brand go to a reviewer. "Never change a published plugin's `name`": the name must be decided before the first publication.
- **Files in the plugin folder:**
  - `LICENSE` (without it, the submission is blocked);
  - `README.md` with at least 40 words outside code blocks;
  - in `plugin.json`: `description`, `author`, `version` and `homepage` as a URL.
- **Limits:**
  - each file under 256 KiB; `template.generated.ts` is 232 KiB and needs a guard in a test;
  - at most 512 files;
  - no `.DS_Store`, symbolic links, submodules or binaries.
- **Transparency:** "Describe in the README everything the plugin runs, sends, or fetches." The scan looks for undeclared behavior.
- **Policy (§3):**
  - a linked privacy policy;
  - a verified contact and a support channel;
  - usage and troubleshooting documentation;
  - "a standard testing account with sample data";
  - "at least three working examples";
  - maintenance, and notifying Anthropic of changes in data handling.
- **Submission form:** personal data read or stored, sending to other services, retention time, audience under 18, contact email and four declarations.

## 3. Milestones

One milestone per conversation, as before. S, M and L indicate the size.

### A0 · Owner decisions (no code)
1. **Ask Anthropic about §1.G** (through support or the directory contact): can a plugin that reads the history only on the person's machine, sending nothing, enter the directory?
2. **The name.** "ClaudIn" is not the reserved word, but it may be "mistaken for a known brand" and go to a reviewer. The recommendation is to change the name before publishing, because afterwards it cannot be done.
3. **The license.** MIT (simpler) or Apache-2.0 (includes a patent clause). Both work for the directory.
4. **The GitHub account** that will host the repository, and the public contact email.
5. **The rights to the code.** Confirmed by the owner.
6. **The Portuguese documents.** Archive them outside the repository (recommended) or keep them in `docs/pt-BR/`.

### A1 · History with the personal email (S)
- Keep a copy of the repository before anything else, in a mirror clone outside the project folder.
- Rewrite the author and committer of the 44 commits to `Alex Santos <devalexsantos@gmail.com>`:
  - 39 were under another email address;
  - 5 were as `ClaudIn dev <dev@localhost>`.
- The tool is `git filter-repo --mailmap`, which must be installed as a justified development dependency. The alternative is `git filter-branch`, which ships with git.
- Set `user.email` in this repository's `.git/config`, for new commits.
- Check: `git log --format='%an <%ae>|%cn <%ce>' | sort -u` must show a single line.
- The hashes change. The current remote receives the new history by `push --force`, which **only the owner does**.

### A2 · Remove the license (M)
- Delete:
  - `src/license/`;
  - `io/license-http.ts` and `io/license-file.ts`;
  - `app/license.ts`;
  - the panel's activation mode;
  - the `activate`, `deactivate` and `license` commands;
  - the roughly 31 `license.*` messages and the key-related `welcome.*` ones;
  - `dev/test/unit/license.test.ts` and the license parts of the mod tests.
- The first use keeps only the language panel.
- Remove the network from the allowlist. A test ensures that no `$.net`, `fetch` or address is left.
- Adjust `dev/scripts/release.ts` (provider and purchase URL) and the `CHANGELOG`.

### A3 · New name, if decided in A0 (M)
- Change the command, the data folder (`~/.claudin/`), the manifest's `name` and `displayName`, the catalog, the screens, the report and the documents.
- There are no users yet, so old folders do not need migrating.

### A4 · Audit for publishing (M)
- **Look for secrets** in the files and in the whole history (gitleaks or a similar tool, as a justified dependency).
- **Remove what belongs to the owner's machines:**
  - 17 mentions of the owner's machines and of Test 2 in `PROGRESSO.md`;
  - `docs/observed-format/claude-code.md`;
  - the comment in `src/classify/shell.ts`;
  - the remote's address in scripts and documents.
- **Confirm that there is only made-up data** in `docs/observed-format`, `dev/spike`, `report-ui/fixtures` and `dev/test`.
- **Remove the sales material:**
  - `docs/10-licenca-e-venda.md`;
  - `docs/pagina-de-venda.md`;
  - the pilot's payment script;
  - the sales sections of `plan.md`.
- Decide with the owner whether `dev/spike` (the M0 mod proof) stays or goes.

### A5 · English (L, the largest)
- **`README.md`** in English, as the main page, with:
  - what ClaudIn does;
  - screenshots of the report with made-up data;
  - installation;
  - commands;
  - **everything it reads, writes and sends** (a directory requirement);
  - at least three usage examples.

  `README.pt-BR.md` stays as a translation. Another `README.md` goes inside the plugin folder.
- **Documentation in English** in `docs/`, in a smaller set than today's 14:
  - `product.md`;
  - `architecture.md`, which merges `02` and `06`;
  - `data-sources.md`;
  - `metrics.md`;
  - `wording-and-actions.md`, the scale from `05`, with the writing rules for people who do not code;
  - `privacy-and-security.md`;
  - `ai-analyses.md`;
  - `testing.md`;
  - `languages.md`, which comes from `14` and says how to add a language.

  As carried out: the documents keep their numbers and get English names (`docs/01-product.md` to `docs/15-open-source.md`, plus `docs/observed-format/`); the former `docs/10` was removed; how to add a language is section 6 of `docs/14-language-and-settings.md`.
- **`CLAUDE.md` in English, for any contributor.** What belongs to the owner's machine goes away. "This machine has real conversations" becomes "never print, commit or send real history".
- **`plan.md` and `PROGRESSO.md`** become `ROADMAP.md`, the history goes into `CHANGELOG.md` and the decisions move to `docs/decisions.md`.
- **Comments and test names** translated in a mechanical pass, folder by folder, with `npm run check` passing in each one.
- **Commit messages** in English from here on.

### A6 · Open-project structure and directory requirements (M)
- `LICENSE`, at the root and in the plugin folder.
- `CONTRIBUTING.md`:
  - how to run it;
  - the mod's code rules;
  - how to add a language;
  - how to update `prices.json`;
  - how to test without real history.
- `SECURITY.md`, to report a vulnerability privately.
- `PRIVACY.md`, which is the privacy policy the directory asks to be linked:
  - what is read;
  - what is written and where;
  - for how long;
  - what goes to the person's model, and only with consent;
  - that nothing goes to the project.
- `CODE_OF_CONDUCT.md`, issue and PR templates, and a `SUPPORT.md` that points to the issues.
- **Sample data for reviewers and for anyone who wants to try it:** a demo mode (for example `/claudin demo`) that builds the report from a made-up history shipped with the plugin. This meets the "testing account with sample data" and serves for the README screenshots.
- **Guards in tests:**
  - no plugin file of 256 KiB or more;
  - at most 512 files;
  - no `.DS_Store`;
  - no symbolic links.
- **Continuous integration** (GitHub Actions) with `npm run check`. Point to investigate: the mod tests depend on `claude` being installed.

### A7 · Manifest and version 1.0.0 (S)
- `plugin.json` and `marketplace.json` in English, with:
  - `author`: name and personal email;
  - `homepage` and `repository`: the GitHub URL;
  - `license`;
  - keywords in English.
- A clean `claude plugin validate`, version 1.0.0, `CHANGELOG.md` and a local `v1.0.0` tag.
- An installation rehearsal from a clean clone, as an outside person would do it.

### Every change that reaches people bumps the version

Claude Code reinstalls a plugin only when `version` changes: `/plugin marketplace update` refreshes the catalog copy, but the installed copy stays on the old commit while the number is the same (seen 2026-12-16: fixes pushed as 1.0.0 never reached the installed plugin). So every push meant for people raises the version in `dev/package.json` and `report-ui/package.json` (the build syncs `plugin.json` and `version.ts`) and gives `CHANGELOG.md` a heading with that number. A fix is a patch (1.0.1), something new a minor (1.1.0).

### A8 · Publishing (owner only)
1. Create the public repository on GitHub and push the history.
2. Test on a clean machine or profile: `claude plugin marketplace add <owner>/<repo>` and then `claude plugin install claudin@claudin`.
3. If the answer to A0.1 allows it, submit to the directory, as in section 4.
4. Optional: promotion, with the README and the screenshots.

The pilot with people can run from A2 onwards. The question becomes "would you use it and recommend it?".

## 4. How to submit to the directory (step by step)

1. Have a paid claude.ai plan (Pro, Max or Ultra work; on Team or Enterprise, an Owner submits).
2. On claude.ai, connect the GitHub account that has push access to the repository.
3. On the machine: `claude plugin validate ./plugins/claudin`.
4. Open `claude.ai/directory/manage` → **Submit new** → **Plugin bundle**.
5. **Source:**
   - Repository: `<owner>/<repo>`;
   - Plugin path: `plugins/claudin`;
   - Branch or tag: empty or `v1.0.0`.

   Click **Validate** and fix whatever blocks.
6. **Listing details:** they come from `plugin.json` and the README; review them.
7. **Data handling**, expected answers:
   - reads personal data: yes, the local history;
   - stores: in `~/.claudin/`, on the machine, until the person deletes it;
   - sends to other services: no, only to the person's own model and with consent;
   - audience under 18: no.
8. **Compliance:** the contact email and the four declarations.
9. **Review and submit:** updates through a GitHub webhook (default), decide on automatic publishing, then **Submit for review**.
10. When the first version passes, click **Publish**. Later versions are checked on every push to the tracked branch. Each new version must bump `version`.

Limits: 10 submissions per organization every 24 hours, and one submission per plugin folder. A rejected submission can be resubmitted ("Resubmit") or appealed ("Appeal").
