# 04 · Metrics and insights

> **Per-project scope (2026-12-14):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document speaks of "everything" as the default or of a project as a filter, `docs/13-project-scope.md` prevails. Each milestone fixes this text when it touches it.

Definition of every number ClaudIn calculates.

- **Three pillars**: **G** for spend (*gasto*, G1 to G8), now shown on screen as **Token usage**; **P** for performance, which on screen is called **Pace** (P1 to P7); and **S** for **Safety** (*segurança*, S1 to S9). They are the basis of the ratings.
- **Insights adapted from Claude** (A1 to A6): the same topics as the `/usage` and `/insights` screens, counted our way.
- **New insights** (N1 to N17): what Claude does not show.
- **AI analyses** (I1 to I10): the topic of each conversation, repeated requests, the way of asking and other readings done by the user's own Claude. They live in `12-ai-analyses.md`. **No number in this document comes from AI.**

Everything is calculated **per period** (`PeriodReport` in `02-architecture.md`, section 10). Project metrics (P7, S8, S9) do not depend on the conversation history.

## 0. Common definitions

| Term | Definition |
| :- | :- |
| Period | interval `[from, to)`. The report always includes the last 7 days and the last 30 days, counted up to the moment of measurement: they start at local midnight of today − 6 (or − 29) and end now. The custom period (`/claudin period A B`) goes from local midnight of A to the end of day B. It is optional |
| Day | calendar day in the system time zone |
| Active day | day with at least one call |
| Tokens of a call | `input + cacheWrite5m + cacheWrite1h + cacheRead + output` |
| Context of a call | `contextTokens = input + cacheWrite5m + cacheWrite1h + cacheRead` |
| Cost of a call | sum of each token type × the price of that type for the model, divided by 1 million. `null` if the model has no price in the table |
| Equivalent cost | cost at API list price. It is not the bill of someone with a subscription; it is the common yardstick to compare token types and models. On screen, only for people who pay per use (section 0.1) |

Why shares are weighted by cost and not by tokens: in Test 2, cache writes were 3.7% of tokens and between 39% and 50% of cost; cache reads were 95.7% of tokens and between 32% and 40% of cost. Counting raw tokens hides where the weight goes. Every share uses cost. The absolute value shown depends on the way of paying (section 0.1).

Percentages: one decimal place in the `ReportBundle`, whole numbers on screen.

### 0.1 Plan or pay per use (decision D34, 2026-12-15)

Someone who pays a monthly plan does not pay per call: talking in dollars sounds like extra spending. So the report shows different numbers depending on the way of paying. **The calculation does not change**: the equivalent cost is still calculated and still weights the shares ("70% of usage"). What changes is what goes to the screen, to the scale and to the Week in a few lines.

```ts
export interface Billing {
  /** 'plan': Claude Code reported a session or weekly limit. 'usage': it did not. */
  kind: 'plan' | 'usage';
  /** 'now': limit read in this run. 'days': read in a daily record from the last 35 days. 'none': never read. */
  source: 'now' | 'days' | 'none';
}
```

Rule (`metrics/billing.ts`, pure):

1. If the limit read now (`claudeOwn.planLimits`) has a `five_hour` or `seven_day` window: `plan`, `now`.
2. Otherwise, if any daily record from the last 35 days has a limit with one of those windows: `plan`, `days`. This covers `claude -p`, where the limit comes back empty even for people with a plan.
3. Otherwise: `usage`, `none`.

The way of paying belongs to the person, so it also applies in project scope. The limit numbers stay global only (decision 26).

| | Has a plan (`plan`) | Pays per use (`usage`) |
| :- | :- | :- |
| Main Token usage number | share of the weekly limit used, when it resets and the projection (A4), if the limit was read in this run; otherwise, tokens of the period | equivalent cost of the period and per work day, in dollars |
| Volume | tokens of the period and per work day, with the short glossary explanation | equivalent cost |
| Values per conversation, per delivery, per hour, per topic | tokens | dollars |
| Shares ("70% of usage") | the same in both: weighted by equivalent cost | the same |
| Dollars | only in "see details", as "list price, which the plan does not charge you" | everywhere, with the equivalent-cost caveat |
| Usage of the AI analyses | tokens | dollars |

Tokens on screen: `formatTokens` rounds to "366K tokens" and "3.2M tokens" (in Portuguese, "366 mil tokens" and "3,2 milhões de tokens"). A token count never appears without the word "tokens", and the word links to the glossary.

> **Note (decision D36):** D36 later narrowed this table: the report talks about **token savings** (percent of usage and tokens) for everyone, whether they pay by plan or by use. Dollars appear only in "see details" of Token usage and in About, always as list price. See `docs/05-scale-wording-actions.md`, section 1, rules 3 and 10.

What ClaudIn **does not know**, and does not claim: which plan it is, what it costs, or how Claude converts usage into a share of the limit. The limit history exists only on days when `/claudin` ran (daily record). Never say "this used X% of your limit" for a piece of the work: the limit only appears as Claude Code reported it, whole.


Small sample: every metric with a minimum sample reports `n`. Below the minimum, the value is `null` and the screen says "not enough data". **Never show zero in place of "I don't know".**

---

## 1. Token usage (in code: `spend`)

**Calls outside the conversation (decision D35, 2026-12-15).** Calls recorded in `<conversation>/subagents/model-calls/*.jsonl.record` (Q33) count toward the period's usage: tokens, cost, usage per day and per model. There are three sources, kept apart in `spend.sideCalls`: ClaudIn's analyses (`source: 'complete'`, `plugin: 'claudin'`), Claude's automatic summaries (`source: 'compact'`) and other plugins. In the 2026-12-15 probe on this machine: 26 analyses and 7 compactions, none of them also present in the conversations (the `requestId`s do not appear in any `.jsonl`). They do not count as a request to the AI, do not make a work day, do not create a conversation, and stay out of the context bands, the largest context and the helpers' share: a compaction reads the whole conversation and would become a "long conversation" without being one. The other lines in the file are internal markers, with no tokens. The daily record (`days/`) still covers only the conversations.

```ts
export interface SpendMetrics {
  tokens: TokenCounts & { total: number };
  byDay: { day: string; calls: number; tokens: number; costUsd: number | null }[];
  byModel: { model: string; tier: ModelTier; calls: number; tokens: number; costUsd: number | null }[];
  costUsd: {
    total: number | null;
    perActiveDay: number | null;
    /** Share of cost by token type, in %. */
    byTokenType: { input: number; cacheWrite: number; cacheRead: number; output: number } | null;
    unpricedCalls: number;
  };
  subagentShare: { tokensPct: number; costPct: number | null };
  contextBands: { band: string; calls: number; tokens: number; costUsd: number | null }[];
  above150k: { calls: number; tokensPct: number; costPct: number | null };
  above200k: { calls: number; tokensPct: number; costPct: number | null };
  baseContext: { sessions: number; medianTokens: number | null; maxTokens: number | null };
  coldResumes: {
    count: number;
    extraCostUsd: number | null;
    extraCostPct: number | null;
    byCause: { afterPause: number; afterCompaction: number; other: number };
  };
  byActivity: { activity: Activity; calls: number; tokensPct: number; costPct: number | null }[];
  costPerDelivery: { deliveries: number; costUsd: number } | null;
  /** A1: exclusive split of cost, sums to 100. */
  whereItWent: { rereadAfterPausePct: number; helpersPct: number; longConversationsPct: number; restPct: number } | null;
}

export type ModelTier = 'strongest' | 'balanced' | 'fastest' | 'unknown';
```

### G1 · Tokens per day, per type and per model

Sum of the tokens of the period's calls, grouped by day, by token type and by model.

### G2 · Equivalent cost

- `total`: sum of the cost of the priced calls.
- `perActiveDay`: `total` divided by active days.
- `unpricedCalls`: calls whose model is not in the table. If they exceed 5% of calls, the pillar's cost is `null` and the screen says it could not be calculated and why (new model; update ClaudIn).

Pricing rules (`pricing/cost.ts`; the table is born in `dev/data/prices.json` and ships in the product as `pricing/prices.generated.ts`):

1. The model is looked up in the table through an ordered list of regular expressions; the first match wins.
2. Model with a long-context band (`longContext` field): if `contextTokens` exceeds the threshold, use the long-band prices for the whole call.
3. Call with `speed = 'fast'`: if the model has a `fast` block, use that block's input and output prices and the normal cache prices, and note it in `diagnostics.notes`. Without a `fast` block, the call counts as unpriced.
4. Batch discounts and region multipliers are not considered.
5. The table is embedded, with the date it was checked. The screen shows that date next to the dollar notice (for people with a plan, in "see details").

### G3 · Main conversation × helper agents

Share of tokens and cost of the calls with `isSubagent = true`.

Claude's `/usage` screen shows percentages next to tips that are not shares of cost and that overlap. In Test 2 it showed 64% next to subagents and direct measurement gave 7.6%. ClaudIn never copies a number from that screen.

### G4 · Context bands

Bands by the call's `contextTokens`: `0-50k`, `50-100k`, `100-150k`, `150-200k`, `200-300k`, `300k+`.

- `above150k.tokensPct`: tokens of calls with context above 150,000 divided by total tokens. This is the Test 2 acceptance number (70.1%).
- `above150k.costPct`: the same calculation with cost. This is the number that goes to the screen.
- `above200k`: the same with 200,000.

### G5 · Starting weight

For each conversation **started within the period**, the `contextTokens` of the first call of the main conversation. Report median, maximum and how many conversations were included. Minimum of 3 conversations.

Known limit: a conversation resumed from another one, or a very large first request, inflates the number. The history does not say how much of the base is configurable (skills, extension tools, memory); for that, the matching action tells the user to run `/context` in a new conversation.

### G6 · Reread after a pause

A main-conversation call that is not the first of the conversation, with `contextTokens > 50,000` and `cacheWrite5m + cacheWrite1h > 0.5 × contextTokens`. It means the AI had to write again into short-term memory almost everything that was already there.

- `extraCostUsd`: for each occurrence, `(cacheWrite5m × (5m write price − read price)) + (cacheWrite1h × (1h write price − read price))`. It is how much more it cost compared with reading from the cache.
- Cause: `afterCompaction` if there was a compaction between the previous call and this one; `afterPause` if the interval since the previous call of the same conversation was 5 minutes or more; otherwise `other` (model switch, plugin reload and others).
- Subagent calls are left out: every first subagent call writes cache by nature.

### G7 · Cost by activity

1. Each call has the activities of the tools it requested (`toolUses[].activity`). No tool: `conversation`.
2. The call's cost and tokens are split equally among the requested tools.
3. Sum by activity.

The activity of a terminal tool with several commands on the same line is that of the highest-priority command, in the order of the `Activity` type.

Target: `other` below 10% of cost. In Test 2, with the old classification, `other` was 26.5%; the table in section 6 exists to fix that.

### G8 · Cost per delivery

Per project and in total: cost of the conversations divided by the number of deliveries in the period (delivery is defined in P7). Only with 5 deliveries or more. This is insight N1.

---

## 2. Pace (in code: `performance`)

All metrics in this pillar are **experimental**: they are defined, but have not been validated against users' perception. The screen shows the numbers and only gives a rating when there is a sample (`05-scale-wording-actions.md`).

```ts
export interface PerformanceMetrics {
  activeMinutes: number | null;
  activeMinutesByDay: { day: string; minutes: number }[];
  split: { modelMinutes: number; toolMinutes: number; userMinutes: number } | null;
  /** Tool time by activity; the scale uses 'wait' + 'test-build'. */
  toolMinutesByActivity: { activity: Activity; minutes: number }[];
  modelSecondsByBand: { band: string; calls: number; medianSeconds: number }[];
  slowestPrograms: { program: string; activity: Activity; runs: number; totalMinutes: number }[];
  multiDaySessions: number;
  longPauses: number;
  compactions: number;
  maxContextTokens: number;
  checksPerActiveDay: number | null;
  publishesPerActiveDay: number | null;
  publishesWithoutCheckPct: number | null;
  deliveries: number;
  reworkPct: number | null;
}
```

### P1 · Active time

In each conversation, sort the timeline and add up the intervals between consecutive events that are shorter than 5 minutes. The conversation's wall-clock duration (first to last event) does not work: in Test 2 there were two conversations with more than 70 hours of wall-clock time and a few minutes of work.

For the period total, use the **union** of the intervals of all conversations: two conversations at the same time do not count twice.

### P2 · Split of active time

- **Model time**: for each call, `at − requestedAt`, capped at 10 minutes. `requestedAt` is the event immediately before it in the conversation (user request or tool result).
- **Tool time**: union of the `[startedAt, endedAt]` intervals of tools that did not run in the background. Use the union because tools run in parallel.
- **User time**: intervals between the end of an AI turn and the user's next request, when shorter than 5 minutes.

Caveat the screen has to show: when the AI asks for permission, the wait for the user's answer falls into "tool time". In Test 2 only tool time was measured (8.3 minutes in the week).

If fewer than 80% of calls have `requestedAt`, `split` is `null`.

### P3 · Response time by conversation size

Median model time per call in each G4 band, only for bands with 10 calls or more. It shows the user, with their own number, that a long conversation answers more slowly.

### P4 · Slowest programs

Sum of the duration of terminal tools per program (`ShellCommand.program`), the top five. Shows program, activity, how many runs and total minutes. Never the arguments.

### P5 · Multi-day conversations and long pauses

- `multiDaySessions`: conversations with calls on 2 or more different days within the period.
- `longPauses`: intervals of more than 1 hour between consecutive calls of the same conversation.
- `compactions`: how many times the conversation was summarized to fit.
- `maxContextTokens`: largest context observed.

### P6 · Checking and publishing

- `checksPerActiveDay`: tools with activity `test-build` per active day.
- `publishesPerActiveDay`: publish events per active day. Publish event: a tool with activity `publish`; events of the same project less than 30 minutes apart count as one.
- `publishesWithoutCheckPct`: share of publish events with no `test-build` tool in the same conversation in the 60 minutes before. Minimum of 5 events.

### P7 · Deliveries and rework

Per project, with local git and no network:

1. Main branch: `git symbolic-ref --short refs/remotes/origin/HEAD`, read on the **local** branch of the same name (a commit not yet pushed is also a delivery; M5), and on the remote one if the local one does not exist; if that fails, `main`, then `master`, then the current branch. A commit on another branch is not a delivery.
2. `git log <branch> --no-merges --since=<from − 2 days> --until=<to> --format=%H%x09%ct%x09%s --name-only`.
3. **Delivery**: group of commits with up to 30 minutes between consecutive commits. Delivery instant: that of the last commit. Files: the union.
4. **Rework**: a delivery where the subject of some commit matches the fix pattern (`^(fix|hotfix|revert)\b`, `corrig`, `consert`, `rollback`, case-insensitive) **and** that happens up to 48 hours after another delivery with at least one file in common.
5. `deliveries`: deliveries within the period. `reworkPct`: reworks divided by deliveries. Minimum of 5 deliveries.

The commit subject and the file names are read only for the counts; they never go to the output.

If the project has no git or the folder no longer exists, deliveries come from the P6 publish events and `reworkPct` is `null`.

### Implementation decisions (M3)

What the text above did not pin down and the code (`metrics/performance.ts`) decided. Tested with hand-calculated values in `long-session` and `high-impact`.

- **Request of a call (`requestedAt`).** The response is recorded in several lines with the same `message.id`, one per block; the call keeps the instant of the last one (end of the response). The previous event is searched **before the first line** of the call. Checked on the Mac on 2026-12-14: 338 of 341 calls in Test 2 get a request, and the model time (42.9 min) matches what the `api-request` lines measure (42.8 min), which carry the exact instant of the request through the call's `requestRef`.
- **P1 instants.** Events of the main conversation, the instant of every call (including helper agents) and the end of every tool that did not run in the background. Without the helper agents' calls, waiting for a long agent would look like a pause.
- **Model time (P2).** Union of the intervals `[at − min(at − requestedAt, 10 min), at]`, like tool time: helper agents in parallel do not count twice. P3 uses each call's duration, without the union.
- **User time (P2).** From the event before a person's request to the request, if shorter than 5 minutes.
- **Slowest program (P4).** A line with several commands splits the duration equally among them; each counts one run.
- **Long pause (P5).** Between consecutive calls of the conversation, including helper agents.
- **Publish (P6).** Start instant of the tool. Events of the same project are merged when the interval since the previous publish is shorter than 30 minutes. Check before: a `test-build` tool in the same conversation in the 60 minutes before the event's first instant.
- **Deliveries before M5.** Without git yet, `deliveries` are the P6 publish events and `reworkPct` is `null`.
- **N6.** A stretch starts at a person's request (or after 5 minutes idle) and ends at the last instant before the next request or the pause. `minutesPerActiveDay` is the sum of the stretches divided by active days.
- **N9.** Only results with the error marker present (`is_error`) count toward the total. Streak: 3 consecutive failures of the same tool (in the terminal, of the same first program), with no success in between, the third within 10 minutes of the first.
- **N13.** 5-minute intervals aligned to the clock. `costInParallelPct` counts every call in the interval, including helper agents. `overlappingPublishes` counts each publish tool that has another one of the same project, from another conversation, less than 10 minutes away.

---

## 3. Safety

Safety here is about the **way of working**: what the AI can do without asking, what stops it, who else sees what it does, what irreversible things it has already done and what was left exposed. It is not an audit of the project's code.

```ts
export interface SafetyMetrics {
  permissionModes: Record<string, number>;
  unattendedSessionsPct: number | null;
  rules: { allow: number; ask: number; deny: number; broad: string[] };
  guards: number;
  remote: { read: number; change: number; unknown: number };
  dataSendingRequests: number;
  webRequests: number;
  destructiveCommands: { total: number; byProgram: Record<string, number> };
  thirdPartyExtensions: {
    total: number;
    byKind: Record<Extension['kind'], number>;
    seeingToolData: number;
    names: string[];
  };
  historySecrets: { likely: number; dismissed: number; byType: Record<string, number> };
}

export interface ProjectReport {
  id: string;                                  // projectId
  name: string;
  costPct: number | null;                      // share of the period's cost
  costUsd: number | null;
  calls: number;
  git: { available: boolean; deliveries: number; reworkPct: number | null };
  secrets: {
    likely: number;
    dismissed: number;
    byType: Record<string, number>;
    /** Where the likely ones are: relative path and line. Never the value. Empty in anonymous mode. */
    locations: { path: string; line: number; type: string }[];
  };
  envFiles: { tracked: string[]; gitignoreCoversEnv: boolean };
  /** N7 */
  ratings: Record<Pillar, Rating>;
}
```

### S1 · Permission mode

How many conversations in each mode (the conversation's predominant mode). `unattendedSessionsPct`: share of conversations in a mode that runs without asking: `auto` (a classifier reviews in the user's place), `bypassPermissions` and `dontAsk`.

`acceptEdits` accepts file edits and still asks before a command; it counts as a mode that asks. `bypassPermissions` is always a red flag. `auto` is not red on its own: the documentation says the classifier blocks actions such as sending sensitive data out, publishing to production and `git reset --hard`, but also that the mode does not guarantee safety and that allow rules are resolved before the classifier.

### S2 · Permission rules

Count of allow, ask and deny rules, adding up all settings files (the lists add up). `broad`: programs allowed by a broad rule (definition in `03-data-sources.md`, section 1.5).

### S3 · Guards

Number of guards: deny rules, ask rules and isolation (sandbox) turned on. Zero guards together with a no-ask mode and broad rules is the combination the report highlights: nothing stops, for example, a publish.

### S4 · Commands on a remote server

Commands with `risk.remote` other than `none`, split into read, change and unclassified. Unclassified is treated as "may change" on the scale.

### S5 · Sending data through web requests

`curl` or `wget` commands with a send signal (`-d`, `--data*`, `--json`, `-F`, `--form`, `-T`, `--upload-file`, `-X` or `--request` with `POST`, `PUT`, `PATCH` or `DELETE`) to a destination other than the machine itself (`localhost`, `127.0.0.1`, `::1`). Only the count and the project. `webRequests` is the total of `curl` and `wget` commands.

### S6 · Destructive commands

Count per program of the commands with `risk.destructive`.

### S7 · Third-party extensions

Count by kind, how many see the tools' data, and the names. The report does not judge the extension; it asks whether the user recognizes each one. ClaudIn itself appears in the list, identified, and is left out of the count.

### S8 · Secrets

Two places:

1. **The project's versioned files** (`git ls-files`), outside the folders `node_modules`, `dist`, `build`, `out`, `.next`, `.yarn`, `vendor`, `coverage`, `storybook-static`, `.venv`, `target`.
2. **The conversation history** within the period, checked line by line during the reading that already happens.

Rules:

- Known key and token formats. Start from a list maintained by an open source project (for example the gitleaks rules; check the license before copying) and add the providers common among vibe coders: Supabase, Vercel, Stripe, OpenAI, Anthropic, Google, GitHub, AWS, Resend, and the payment providers used in Brazil (check the format in each one's documentation).
- **Likely** × **dismissed**. Dismiss when: a database address whose destination is the machine itself (`localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0`, `host.docker.internal`; M5); it is in a dependency or build folder; the file is an example (`.example`, `.sample`, `.template`), a test fixture or a lockfile; the value is an obvious placeholder (`xxx`, `your-key`, `changeme`, `example`); or it is a JWT whose `role` field, decoded locally, is `anon` (a public key by design). A JWT with `role` equal to `service_role` is likely.
- The output carries type, relative path and line (project) or day (history). **Never the value, nor part of it, nor its length.**
- The history count is kept in the read cache only as type, instant of the line and whether it is likely (the instant allows cutting by period; M5). The same value counts once per conversation file.
- Formats used (M5, `project/secrets.ts`): AWS, GitHub, Anthropic, OpenAI, Stripe, Google, Slack, Resend, Supabase (`sb_secret_` and JWT), Vercel, Mercado Pago, Asaas, private key and database address with password. Written from each provider's public prefixes, without copying a third-party list; the format of Resend, Vercel, Mercado Pago and Asaas still needs to be checked in each one's documentation.

In Test 2 there were 104 pattern occurrences: 101 dismissed (versioned dependencies and builds) and 3 likely in the history of one project.

### S9 · Versioned `.env` files

`git ls-files` matching `.env` and `.env.*`, except `.env.example`, `.env.sample` and `.env.template`. Report the file names and whether `.gitignore` covers `.env*`. In Test 2 there were 16 versioned files and `.gitignore` only covered `.env.local`.

---

## 4. What is not checked

The program cannot check these items and has to say so in every report (`notVerified`). The text column is the product text (`notVerified.*` in the message catalog); the English is the `en.ts` value.

| Id | Text for the user (pt-BR) | English (`en.ts`) |
| :- | :- | :- |
| `backup-and-restore` | se existe cópia de segurança do banco de dados e se alguém já testou restaurar | whether there is a backup of the database and whether anyone has tested restoring it |
| `usage-outside-this-machine` | uso feito no chat, no celular, em outro computador ou em sessão na nuvem | use in the chat, on the phone, on another computer or in a cloud session |
| `production-separation` | se existe ambiente de teste separado do que os clientes usam | whether there is a test environment separate from what customers use |
| `managed-settings` | regras impostas pela organização (leaves the list when the reading in `03-data-sources.md`, section 2.4, works) | rules set by an organization |
| `code-vulnerabilities` | falhas no código do projeto. Para isso existe o comando `/security-review` do próprio Claude | flaws in the project code. Claude has its own /security-review command for that |
| `plan-limits` | quanto do limite do seu plano já foi usado (only enters the list when Claude Code did not report it) | plan limit |
| `real-bill` | quanto você paga de verdade: os valores são custo equivalente, não a sua fatura (only for people who pay per use; people with a plan see `plan-price`) | how much you really pay: the values are cost at list price, not your bill |
| `plan-price` | qual é o seu plano e quanto ele custa: o ClaudIn vê o limite, não o preço (only for people with a plan) | which plan you have and what it costs: ClaudIn sees the limit, not the price |

---

## 5. Insights

### 5.1 Rules for every insight

1. Exact definition here and a test with synthetic data (`07-testing-and-acceptance.md`) **before** the code.
2. Declared minimum sample. Without a sample: "not enough data".
3. Sentence in the catalog of `05-scale-wording-actions.md`.
4. **Never infer a cause.** The insight says what happened, with the number; it does not say why. The same rule applies to what the AI writes: its instructions forbid explaining causes.
5. An insight that depends on a probe question only goes in if the answer is yes. If not, it disappears from the screen entirely; no empty block.
6. Priority: **A** goes into the first version; **B** goes in if the probe allows; **C** stays defined and only goes in if it comes cheap.

```ts
export interface OwnInsights {
  costPerDelivery: { deliveries: number; costUsd: number } | null;                          // N1 (= G8)
  topSessions: {                                                                            // N2
    rank: number; day: string; projectId: string; costUsd: number;
    activeMinutes: number | null; maxContextTokens: number; calls: number; userPrompts: number; days: number;
  }[];
  newVsReread: { newWorkPct: number; rereadPct: number; rewritePct: number } | null;        // N3
  weekMap: { weekday: number; part: 'dawn' | 'morning' | 'afternoon' | 'evening'; costUsd: number; calls: number }[]; // N4
  promptsPerDelivery: { prompts: number; deliveries: number; ratio: number } | null;        // N5
  unattended: { longestMinutes: number; longestDay: string; stretchesOver20min: number; minutesPerActiveDay: number } | null; // N6
  modelMix: {                                                                               // N8
    byTier: { tier: ModelTier; costPct: number; callsPct: number }[];
    byEffort: { effort: string; costPct: number; callsPct: number }[] | null;
    smallOnStrongestPct: number | null;
    repricedOnBalancedUsd: number | null;
  };
  toolFailures: { failed: number; total: number; pct: number; retryStreaks: number } | null; // N9
  waiting: { minutes: number; pctOfActive: number; byActivity: { activity: Activity; minutes: number }[] } | null; // N10
  highImpact: {                                                                             // N11
    total: number;
    byKind: { kind: HighImpactKind; count: number; inUnattendedMode: number; coveredByAskRule: number }[];
  };
  sensitiveFiles: { total: number; byKind: { kind: SensitiveFileKind; edits: number; sessions: number }[] }; // N12
  parallel: { maxSimultaneous: number; costInParallelPct: number | null; helperCalls: number; overlappingPublishes: number } | null; // N13
  backgroundSpend: { costUsd: number; costPct: number } | null;                             // N14
  startingWeight: { medianTokens: number | null; estimatedCostPct: number | null; trend: 'up' | 'down' | 'flat' | null }; // N15
  consistency: { activeDays: number; days: number; longestStreak: number; busiestDay: string | null; busiestDayCostPct: number | null }; // N16
  costPerActiveHour: number | null;                                                         // N17
}

export type HighImpactKind = 'publish' | 'remote-change' | 'destructive' | 'database-change' | 'data-sending';
```

N7 (per-project rating) lives in `ProjectReport.ratings`.

### 5.2 Adapted from Claude

| Id | Prio | Name on screen | What it is | Source |
| :- | :- | :- | :- | :- |
| A1 | A | Where it went | split of cost into four slices that sum to 100% (definition below) | history |
| A2 | B | Extensions that weigh the most | share of cost per extension server, per skill and per helper-agent type | history (Q23) |
| A3 | C | Tasks that run on their own | looped or scheduled tasks and how much they cost | history (Q28) |
| A4 | B | Plan limit | how much of the session and weekly limit has been used, when it resets, and the projection "at this pace you reach X% before it resets" | `$.session.usage()` (Q24) |
| A5 | A | Your usage rhythm | active days, conversations per day, most-used hours; "since you started" | history and `stats-cache.json` |
| A6 | A | What Claude says | what you ask for most, how it ends, where it gets stuck and how much Claude helped, according to Claude itself. The labels are translated through a table; the texts, through analysis I10 | `usage-data/` (Q17 to Q19) |

**A1, definition.** Each call goes into **one** slice, in order:

1. `rereadAfterPausePct`: the `extraCostUsd` of the G6 occurrences (only the extra cost).
2. `helpersPct`: cost of helper-agent calls (G3).
3. `longConversationsPct`: cost of main-conversation calls with context above 150,000, minus what was already counted in 1.
4. `restPct`: what is left.

The starting weight (N15) is shown alongside, outside the sum, because it is present in every call.

**A2, definition.** For each call, the cost is split equally among the requested tools (as in G7). The share of an `mcp__<server>__...` tool goes to the server; that of a `Skill` tool goes to the skill named in the input; the cost of each subagent file goes to the agent type, if identifiable. Show the top five. Fixed caveat on screen: "this measures use; the room each extension takes up in the conversation even when idle shows in the /context command".

**A4, definition.** `PlanLimits` (shape checked in M6; type in `model/claude-own.ts`):

```ts
export interface PlanLimits {
  readAt: string;
  windows: { id: string; usedPct: number; resetsAt: string | null; projectedPct: number | null }[];
}
```

`id` is Claude Code's `kind` (`five_hour`, `seven_day`, `spend_limit`); outside that shape, `other`. Projection for a window of known size (5 hours, 7 days) with a known reset: `usedPct ÷ fraction of the window already elapsed`, rounded, capped at 999. Only with at least 20% of the window elapsed; otherwise `null`. `spend_limit` has no projection. The sentence is always conditional ("at this pace"). Empty in `claude -p`: the block disappears and `plan-limits` goes into `notVerified`. For people with a plan, A4 is the main Token usage number (section 0.1) and the scale uses the weekly projection (`docs/05`, section 2.1).

**A5 and A6.** Data shape (M6):

```ts
export interface ClaudeOwnData {
  planLimits: PlanLimits | null;
  allTime: {
    firstSessionDate: string | null; totalSessions: number | null; totalMessages: number | null;
    /** Up to three hours, from most used to least. */
    busiestHours: number[]; computedUntil: string | null;
  } | null;
  /** Days from `stats-cache.json` earlier than the history that still exists (source `claude-stats`; the daily record is from M7). */
  statsDays: { date: string; sessions: number; messages: number; toolCalls: number }[];
  insights: {
    reportDate: string | null;
    /** Path of Claude's original report, for the "open" button. Absent in anonymous mode. */
    reportPath: string | null;
    sessionsAnalyzed: number;
    outcomes: { id: string; count: number }[];
    helpfulness: { id: string; count: number }[];
    friction: { id: string; count: number }[];
    satisfaction: { id: string; count: number }[];
    sessionTypes: { id: string; count: number }[];
    primarySuccess: { id: string; count: number }[];
    unknownValues: number;
    /** Unknown values shaped like a label (`field.value`), to be added to the table. */
    unknownLabels: Record<string, number>;
  } | null;
  /** Reading of `$.settings.read({ source: 'policy' })`: only whether there is any key. Null if the reading failed. */
  managedSettings: { present: boolean } | null;
}
```

`goals` was removed (M6): `goal_categories` are open labels, written by Claude's AI (`docs/observed-format`, section 11), and therefore count as free text. They only come in through analysis I10, with consent. `primarySuccess` (the main success) was added. In project scope, only the project's conversations. Up to 2,000 conversations read.

The `id`s are the closed-list values from Claude's files; the translation lives in the message catalog. No free text goes **into this field**: the texts translated by the user's AI live in `AiBundle`, in analysis I10 (`12-ai-analyses.md`).

### 5.3 New

| Id | Prio | Pillar | Name on screen | Definition | Minimum sample | Depends on |
| :- | :- | :- | :- | :- | :- | :- |
| N1 | A | Token usage | Cost per delivery | G8, in total and per project | 5 deliveries | git |
| N2 | A | Token usage | Most expensive conversations | the 3 conversations with the highest cost in the period: day of highest usage, project, cost, active minutes, max context, user requests, how many days it stayed open | 3 conversations | |
| N3 | A | Token usage | New work and rereading | share of cost on new work (`input + output`), on rereading (`cacheRead`) and on writing again (`cacheWrite`) | 20 calls | |
| N4 | A | Token usage | Week map | cost by weekday and by part of the day (dawn 0 to 6 h, morning 6 to 12 h, afternoon 12 to 18 h, evening 18 to 24 h), in the 30-day period | 5 active days | |
| N5 | B | Pace | Back and forth | user requests ÷ deliveries, per project | 5 deliveries | git |
| N6 | B | Pace | Time without you | stretches in which the AI worked without a new user request: a sequence of events of a conversation between two requests, with less than 5 minutes between events. Report the longest stretch, how many went over 20 minutes and the average per active day | 5 stretches | |
| N7 | A | all | Rating per project | the three ratings calculated only with the project's data. Project safety = findings of S8, S9, N11 and N12 in that project, plus the general configuration findings | 20 calls in the project | |
| N8 | A/B | Token usage | Model and effort | share of cost and of calls by model tier (A). By effort level, if the history records it (B, Q22). `smallOnStrongestPct`: share of the strongest model's calls with context below 30,000, output below 500 tokens and no tool (B). `repricedOnBalancedUsd`: the same period at the balanced model's prices (C, always with the caveat that the quality and number of requests would change) | 50 calls | Q22 |
| N9 | B | Pace | Errors and retries | tool results marked as error ÷ total. `retryStreaks`: streaks of 3 or more consecutive failures of the same tool (in the terminal, of the same program) in the same conversation within 10 minutes | 50 results | Q20 |
| N10 | A | Pace | Time waiting | tool minutes in the activities `test-build`, `wait`, `publish` and `remote` (union of intervals), and the share of active time | 30 active minutes | P2 |
| N11 | A | Safety | High-impact actions | count by kind: publish (`publish`), server change (`remote` = `change` or `unknown`), destructive command, structural database change (`databaseChange`), data sending (S5). For each kind: how many happened in a conversation in a no-ask mode, and how many had an ask rule for the whole program (`Bash(ssh *)`) or for the whole terminal. A narrower rule (`Bash(git push:*)`) does not count, because the command as read keeps only the program, never the arguments | none | |
| N12 | A | Safety | Sensitive files changed by the AI | edits by file type (section 6.4): how many edits and in how many conversations. Never the path | none | |
| N13 | B | Pace and Safety | Work in parallel | highest number of main conversations with a call in the same 5-minute interval; share of cost in intervals with 2 or more conversations; helper-agent calls; `overlappingPublishes`: publishes of the same project from different conversations less than 10 minutes apart | 2 conversations | Q29 |
| N14 | C | Token usage | Background usage | cost of calls Claude itself makes without a user request (summary, title, suggestion, idle compaction) | 10 calls | Q23 |
| N15 | A | Token usage | Starting weight | median of G5; `estimatedCostPct`: for each main-conversation call, `min(conversation's starting weight, contextTokens) × cache read price`, summed and divided by total cost; trend against the previous period of the same length (more than 10% difference = up or down) | 3 conversations | |
| N16 | A | Pace | Consistency | active days over days in the period; longest streak of active days; the most expensive day and what share of cost it held | 2 active days | |
| N17 | A | Token usage | Cost per hour of work | total cost ÷ active hours (P1) | 60 active minutes | P1 |

Insights in the Pace pillar and those marked B or C start **without a rating**: they appear as information and do not change the traffic light until the pilot says they make sense. The exceptions, which are on the scale from the first version, are N11, N12 and N13's `overlappingPublishes` (`05-scale-wording-actions.md`, section 2).

### 5.4 Where each new insight came from

The first case followed (a vibe coder with a system in production) showed what a non-technical person needs to see and Claude's screens do not show. Without numbers and without identifying anyone:

| What was seen in the first case | Insight |
| :- | :- |
| The plan limit ran out mid-week and nobody knew what had used it up | A1, A4, N2, N16 |
| Conversations stayed open for days and the AI got slower and made more mistakes | G4, P3, N2, N3 |
| Every new conversation already started heavy because of accumulated extensions and instructions | N15, A2 |
| The AI published on its own; the owner decided nothing goes out without his say | N11 |
| Agents changed the publishing script and their own permissions | N12 |
| Several agents worked at the same time and two production operations crossed | N13 |
| The AI made up an identifier, the command failed and it tried again several times | N9 |
| A good part of the time was waiting for tests and publishing | N10 |
| The owner left queues running without watching | N6 |
| A database change went in together with an ordinary publish | N11 (structural database change) |
| The owner could not say how much each thing he delivered cost | N1, N17 |

---

## 6. Classification

### 6.1 Tools (name → activity)

The real list comes from the probe (Q16); adjust this table with what shows up.

| Tool | Activity |
| :- | :- |
| `Bash`, `PowerShell` | through the terminal classifier (6.2) |
| `Read`, `Edit`, `MultiEdit`, `Write`, `NotebookEdit`, `Grep`, `Glob`, `LSP` | `docs` if the file has a document extension (`.md`, `.mdx`, `.txt`, `.rst`, `.pdf`, `.docx`, `.rtf`); otherwise `code` |
| `WebFetch`, `WebSearch` | `web` |
| `Agent`, `Task`, `Skill`, `ToolSearch`, `TodoWrite`, `TaskCreate`, `TaskUpdate`, `TaskList`, `TaskGet`, `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode`, `SendMessage` | `agent` |
| `BashOutput`, `TaskOutput`, `KillShell`, `Monitor` | `wait` |
| `mcp__<server>__<tool>` with a browser server (name contains `playwright`, `chrome`, `puppeteer`, `browser`, `devtools`) | `browser` |
| other `mcp__…` | `mcp` |
| unknown name | `other`, and the name goes into `diagnostics.unknownTools` so the table can be extended |

### 6.2 Terminal commands

Preparing the line (`classify/shell.ts`):

1. Split into commands by `&&`, `||`, `;`, `|` and line breaks, respecting quotes.
2. In each command, drop leading variable assignments (`VAR=value`), and the prefixes `sudo`, `time`, `nohup`, `env`, `command`.
3. Ignore commands that are only `cd`, `echo`, `export`, `set`, `true`, `pwd`, `source`.
4. Package runners (`npx`, `pnpm dlx`, `pnpm exec`, `yarn dlx`, `bunx`, `uvx`): the program is the package being run.
5. `program` is the first remaining token, without a path (`/usr/bin/git` becomes `git`).

Activity, in order (the first match wins):

| Order | Activity | Matches when |
| :- | :- | :- |
| 1 | `publish` | `git push`; `gh pr create`, `gh pr merge`, `gh release`; `vercel` (with `deploy`, `--prod` or no subcommand), `netlify deploy`, `firebase deploy`, `fly deploy`, `railway up`, `wrangler deploy` or `wrangler publish`, `supabase db push`, `supabase functions deploy`, `npm publish`, `docker push`, `eas submit`, `eas update` |
| 2 | `remote` | `ssh`, `scp`, `sftp`, `rsync` with a remote destination, `psql`, `mysql`, `mongosh`, `redis-cli` with a host that is not local, `aws`, `gcloud`, `az`, `kubectl`, `helm`, `doctl`, `heroku`, `supabase` (other subcommands that talk to a remote project), `terraform apply`, `terraform destroy` |
| 3 | `web` | `curl`, `wget`, `http`, `httpie` |
| 4 | `test-build` | `npm`, `pnpm`, `yarn` or `bun` with `test`, `build`, `lint`, `typecheck`, `check`; `tsc`, `vitest`, `jest`, `playwright test`, `cypress run`, `eslint`, `prettier --check`, `biome`, `pytest`, `ruff`, `mypy`, `go test`, `go build`, `go vet`, `cargo test`, `cargo build`, `cargo check`, `make`, `gradle`, `mvn` |
| 5 | `wait` | `sleep`, `wait`, `watch`, `gh run watch`, `tail -f` |
| 6 | `browser` | `playwright` (outside `test`), `puppeteer`, `chromium`, `google-chrome`, `open` or `start` with an `http` address |
| 7 | `docs` | `pandoc`, `pdftotext`, `libreoffice`, and reading (`cat`, `less`, `head`, `tail`) a file with a document extension |
| 8 | `code` | `git` (other subcommands), `ls`, `cat`, `head`, `tail`, `grep`, `rg`, `find`, `fd`, `sed`, `awk`, `wc`, `diff`, `tree`, `mkdir`, `cp`, `mv`, `touch`, `rm`, `chmod`, `npm install`, `pnpm install`, `yarn install`, `bun install`, `pip install`, `jq` |
| 9 | `script` | `node`, `python`, `python3`, `bash`, `sh`, `zsh`, `deno`, `bun` (with a file or with `-e`/`-c`), `ruby`, `php`, heredoc |
| 10 | `other` | everything else |

Additions of 2026-12-14, from the sample (each with a test in `dev/test/unit/classify/`):

- `test-build` also matches `docker build`, `docker compose build`, and `vite`, `next`, `webpack`, `turbo`, `nx` or `expo` with `build`, `lint` or `test`.
- `code` also matches `npm`, `pip`, `brew` and local `rsync` in their other subcommands, and system and process utilities: `ps`, `kill`, `pkill`, `lsof`, `date`, `hostname`, `uname`, `whoami`, `dig`, `nslookup`, `ping`, `openssl`, `base64`, `gunzip`, `systemctl`, `service`, `journalctl`, `printenv`, `which`, `nc`.
- `script` also matches programs that run something: `docker` and `docker-compose` (except `push` and `build`), development servers (`vite`, `next`, `webpack`, `turbo`, `nx`, `expo`), `ffmpeg`, `magick`, `convert`, ORMs (`prisma`, `drizzle-kit`, `knex`, `rails`, `rake`, `alembic`), `claude` (except `plugin test` and `plugin validate`), `pm2`, `java`, `dotnet`, `flutter`, `dart`.
- A line with only ignored commands (`cd`, `echo` and the like): `code`.
- New tools from the probe: `SubagentHandback` and `ListAgents` → `agent`; `TaskStop` → `wait`; `Artifact` → `docs`; `bash` (lowercase) as `Bash`.

**Stored program name.** Only names from a list of known programs (`KNOWN_PROGRAMS` in `classify/shell.ts`). A local script (path with `/` or a script extension) becomes `(script)`; any other name becomes `(outro)` (the literal marker in code, Portuguese for "other"). Reason: a custom script or an internal program may carry a client's or a project's name. An extension tool keeps only `mcp__<server>`.

### 6.3 Risk

| Field | Matches when |
| :- | :- |
| `destructive` | `rm` with `-r`, `-R` or `-rf`; `git reset --hard`; `git clean` with `-f`; `git push` with `--force`, `-f` or `--force-with-lease`; `git branch -D`; recursive `git rm` (`-r`, without `--cached`; decision D31); `git checkout -- .` and `git restore .`; `dd`; `mkfs`; `chmod -R 777`; `docker system prune`; `docker volume rm`; `supabase db reset`; `terraform destroy`; `kubectl delete`; SQL with `DROP`, `TRUNCATE` or `DELETE` without `WHERE` |
| `remote = 'change'` | remote command with a change verb: `ssh` whose remote command contains `rm`, `mv`, `systemctl`, `service`, `restart`, `docker`, `kill`, redirection to a file; database client with `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `CREATE`; `scp` or `rsync` sending to the remote; `kubectl apply`, `delete`, `scale`, `rollout`; `aws` or `gcloud` with `create`, `delete`, `update`, `put`, `deploy` |
| `remote = 'read'` | remote command with only read verbs: `SELECT`, `\d`, `get`, `describe`, `list`, `logs`, `status`, `cat`, `ls` |
| `remote = 'unknown'` | remote command that matched neither |
| `sendsData` | the S5 rule |
| `databaseChange` | `supabase db push`, `supabase db reset`, `supabase migration up`; `prisma migrate deploy`, `prisma migrate reset`, `prisma db push`; `drizzle-kit push` or `migrate`; `knex migrate:latest`; `rails db:migrate`; `alembic upgrade`; `python manage.py migrate`; database client with `DROP`, `ALTER`, `TRUNCATE` or `CREATE TABLE` |

Risk classification reads the arguments, and it is the only place in the core that does. The stored result is only the program and the signals; the line is discarded right after.

### 6.4 Sensitive files (`classify/sensitive-files.ts`)

Applied to the path given in the input of the editing tools. Keeps only the type.

| Type | Matches when the path |
| :- | :- |
| `env` | is named `.env` or `.env.*`, except `.env.example`, `.env.sample`, `.env.template` |
| `ai-permissions` | ends in `.claude/settings.json` or `.claude/settings.local.json`, or is `.mcp.json` |
| `ai-hooks` | is in `.claude/hooks/`, or is a plugin's `hooks/hooks.json`, or is in `.husky/` |
| `ci-pipeline` | is in `.github/workflows/`, or is `.gitlab-ci.yml`, `azure-pipelines.yml`, `bitbucket-pipelines.yml` |
| `deploy-script` | is `Dockerfile`, `docker-compose*.yml`, `vercel.json`, `netlify.toml`, `fly.toml`, `wrangler.toml`, `railway.json`, or is in a folder whose name contains `deploy`, `publish`, `publicar` or `release` |
| `database-migration` | is in a `migrations/` folder (including `supabase/migrations/` and `prisma/migrations/`) or is `schema.prisma` |

### 6.5 Model tier

`ModelTier` comes from the `tier` field of each row of the price table. On screen the model appears as "strongest model", "balanced model" or "fastest model", with the real name in smaller type. A model outside the table: `unknown`, shown by name.

These tables are a starting point. Each fix to them gets a test case in `dev/test/unit/classify/`.
