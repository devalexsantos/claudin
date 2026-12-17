# 05 · Scale, wording and actions

> **Commands in English, language and settings (decision 27, 2026-12-14):** commands are now in English and ClaudIn speaks English or Brazilian Portuguese. Where this document differs, `docs/14-language-and-settings.md` prevails.

> **Per-project scope (2026-12-14):** `/claudin` shows the project of the session's folder and `/claudin global` shows everything. Where this document speaks of "everything" as the default or of a project as a filter, `docs/13-project-scope.md` prevails. Each milestone fixes this text when it touches it.

How the numbers in `04-metrics.md` become a rating, a sentence and a recommendation. Every text the user reads is defined here and lives in `plugins/claudin/src/report/messages/pt-BR.ts` and, with the same keys, `en.ts`. The look of the screens is in `09-html-report.md`. What the user's AI writes is defined in `12-ai-analyses.md`; the fixed texts around it are here.

> **About the example phrases.** This document was written in Portuguese, and its example phrases are product text in Brazilian Portuguese. They are kept as written, and each is paired with its English version from `en.ts` (looked up by the same key in `pt-BR.ts`). Several Portuguese phrases here predate decision D36 (they still say *gasto*, "spend", or show dollars); the English column shows the catalog as it is now. **Where they differ, the message catalog wins.** "No key" means the catalog has no entry with that id.

## 1. Who the text is for

The reader **has never seen code**. They build with AI, know what they want from their product and do not know what a token, cache, commit, MCP, subagent or terminal is. Rules, valid for every screen and every sentence, in both languages:

1. **One idea per line.** Short sentence, verb first when it is an instruction.
2. **Number before adjective**: "70% of usage" (pt-BR: "70% do uso") instead of "very high usage" ("uso muito alto").
3. **Numbers in units the reader understands**: tokens and percent of usage, share of the plan limit, time, number of conversations. **The main concept is token savings** (decision D36): the report talks about how much can be saved and how much has already been saved, always as a percentage and in tokens. "Tokens" is a product word, explained in the glossary, and may appear in any sentence. A number never goes out without a unit: "366K" alone is not allowed; "366K tokens" is (pt-BR: "366 mil" / "366 mil tokens").
4. **Words from the reader's everyday life.** List in section 7. A new term goes into the glossary first.
5. **Never show** code, JSON, a long file path or a raw model name. A model becomes "strongest model", "balanced model", "fastest model", with the real name in smaller type.
6. **Every screen answers three questions, in this order**: how am I doing, why, what do I do.
7. **Every instruction is a step the reader can carry out**: a short command to copy or a ready-made sentence to paste into the conversation.
8. **Never write that something "is safe".** The most it can say is "nothing found in the items checked" ("nada encontrado nos itens verificados"), followed by what was not checked.
9. **Every recommendation states the risk and how to undo it.**
10. **Dollars only in "see details" of Token usage and in About, for everyone, and always with the caveat** that it is cost at list price, not the bill; for people with a plan, "list price, which the plan does not charge you" ("preço de tabela, que você não paga no plano") (decisions D34 and D36). Neither the conversation summary, nor the ratings, nor the AI analyses talk about money. Never say how much of the limit a piece of the work used: the limit only appears whole, as Claude Code reported it.
11. **Never say why.** The report says what happened. "70% of usage came from long conversations" is allowed. "You use a lot because you don't clear the conversation" is not.
12. No emoji, no exclamation marks, no scolding tone. The report describes; the user decides.
13. **What the AI writes is marked.** AI text never appears without the "written by AI" ("escrito por IA") badge, never inside a rating card and never with a number the program did not calculate. Rules 5, 8, 11 and 12 apply to it too, and are in the instructions the AI receives.

## 2. Scale

The thresholds below are **provisional**: they come from one measured case, a test on the product owner's machine and a public reference. They live in `scale/thresholds.ts` as data, with `thresholdsVersion`, so they can change without touching code. Each measured day keeps the version of the scale that rated it.

The scale is applied to each period (7 days, 30 days, custom) with the same thresholds. The Home screen opens on the **7 days**.

### 2.1 Token usage

The pillar was called "Spend" (*Gasto*) until decision D36; its id in code is still `spend`. The scale depends on the way of paying (`docs/04`, section 0.1; decision D34, from version 2 of the scale on). The main sentence of the rating is always in tokens (`spend.period-tokens`) or in the share of the limit, for everyone (D36); for people who pay per use, the scale below is still measured in dollars per day, but the dollar does not appear in the sentence.

**Pays per use (`usage`):**

| Rating | Rule |
| :- | :- |
| No rating | fewer than 20 calls in the period, or cost not calculated (unpriced models) |
| Red | equivalent cost above US$ 30 per active day |
| Yellow | cost between US$ 13 and US$ 30 per active day, **or** any finding from the table below |
| Green | none of the above |

**Has a plan (`plan`):** dollars per day do not count. What matters for this person is reaching the limit before it resets.

| Rating | Rule |
| :- | :- |
| No rating | fewer than 20 calls in the period, or cost not calculated (unpriced models) |
| Red | weekly limit read in this run with a projection of 100% or more (`plan-pace`) |
| Yellow | weekly limit read in this run with usage or projection of 80% or more (`plan-pace`), **or** any finding from the table below |
| Green | none of the above |

Without a limit read in this run (project scope, `claude -p` or a limit that did not come), the rating of a person with a plan comes only from the findings: yellow or green. The scale is for the chosen period, but the limit is the one at the moment of measurement: the block says so ("now").

| Finding id | Fires when |
| :- | :- |
| `long-contexts` | `above150k.costPct ≥ 30` |
| `cold-resumes` | `coldResumes.extraCostPct ≥ 10` |
| `heavy-base` | `baseContext.medianTokens ≥ 60,000` with 3 conversations or more |
| `subagents` | `subagentShare.costPct ≥ 25` |

Where US$ 13 and US$ 30 come from: the Claude Code documentation reports an average of about US$ 13 per developer per active day and less than US$ 30 per day for 90% of users in companies ([costs](https://code.claude.com/docs/en/costs.md)). It is a reference for professional developers; for vibe coders it is only a starting point.

### 2.2 Pace

| Rating | Rule |
| :- | :- |
| No rating | fewer than 5 deliveries and fewer than 5 publish events in the period, or time split not calculated |
| Red | `reworkPct ≥ 20`, **or** more than 60 minutes per active day in waiting and checking |
| Yellow | `reworkPct` between 10 and 20, **or** between 30 and 60 minutes per active day in waiting and checking, **or** `publishesWithoutCheckPct ≥ 50` |
| Green | none of the above |

"Waiting and checking" is tool time in the activities `wait` and `test-build` (`toolMinutesByActivity`).

This pillar is experimental. With "no rating", the screen still shows the most useful fact it has (for example multi-day conversations). Insights N5, N6, N9, N10, N16 appear as information and **do not change the rating**.

### 2.3 Safety

The rating is the worst case among all projects and the general configuration. Risk is not averaged.

| Rating | Rule |
| :- | :- |
| No rating | no settings read and no project found |
| Red | any red finding |
| Yellow | any yellow finding |
| Green | no finding in the items checked |

| Finding id | Color | Fires when |
| :- | :- | :- |
| `bypass-mode` | red | some conversation in a mode that skips all permissions |
| `remote-change-unconfirmed` | red | change or unclassified command on a remote server, in a no-ask conversation, without an ask or deny rule for the program |
| `secret-in-repo` | red | likely secret in a versioned file |
| `no-guards` | yellow | conversations in a no-ask mode and zero guards |
| `broad-rules` | yellow | some broad rule |
| `publish-unattended` | yellow | publish done in a conversation in a no-ask mode, without an ask rule for the program (N11) |
| `database-change-unattended` | yellow | structural database change in a conversation in a no-ask mode, without an ask rule for the program (N11) |
| `ai-edits-own-rules` | yellow | the AI changed a permissions or hooks file of the AI itself, an automatic publishing script or a `.env` file (N12, types `ai-permissions`, `ai-hooks`, `ci-pipeline`, `deploy-script`, `env`) |
| `overlapping-publishes` | yellow | two conversations published to the same project less than 10 minutes apart (N13) |
| `extensions-see-tools` | yellow | third-party extension that receives the data of every tool |
| `env-in-git` | yellow | versioned `.env` file |
| `secret-in-history` | yellow | likely secret in the conversation history |
| `destructive-unattended` | yellow | destructive command run in a no-ask conversation |
| `data-sent` | yellow | web request sending data out of the machine |

Why `database-change-unattended` is not red: the program does not know whether the database is the test one or the one customers use. The sentence states the fact and the action asks.

### 2.4 Rating per project (N7)

For each project with 20 calls or more in the period:

- **Token usage and Pace**: the same scale, only with the project's conversations and deliveries.
- **Safety**: the project's findings (`secret-in-repo`, `env-in-git`, `secret-in-history`, and those of N11, N12 and N13 that occurred in the project's conversations) plus the general configuration findings (`bypass-mode`, `no-guards`, `broad-rules`, `extensions-see-tools`), marked on screen as "applies to every project" ("vale para todos os projetos").

A project with fewer than 20 calls: "no rating".

## 3. Sentences

### 3.1 Sentence for each pillar

Each pillar shows up to two sentences: that of the highest-priority finding that fired, in the order of the tables in section 2, and that of the second one. If nothing fired, the default sentence. In Token usage, the first is always the main number for the way of paying (`docs/04`, section 0.1) and the findings come after: for people who pay per use, the cost of the period and per work day; for people with a plan, the share of the weekly limit (`spend.plan-week`) or, with no limit read, the tokens of the period (`spend.period-tokens`); the projection (`spend.plan-pace`), when it fires, comes before the other findings.

| Sentence id | Text, pt-BR (values in braces) | English (`en.ts`) |
| :- | :- | :- |
| `spend.period-cost` | `US$ {usd} em {days} dias · US$ {usdPerDay} por dia de trabalho` | no key (removed with D36; `spend.period-tokens` is used for everyone) |
| `spend.long-contexts` | `{pct}% do gasto em conversas que ficaram longas demais` | `{pct}% of usage in conversations that got too long` |
| `spend.cold-resumes` | `{pct}% do gasto com a IA relendo tudo depois de uma pausa` | `{pct}% of usage on the AI storing everything again after a pause` |
| `spend.plan-week` | `{pct}% do limite da semana já usado, agora · volta a zero {when}` | `{pct}% of the weekly limit already used, now · resets {when}` |
| `spend.plan-week-noreset` | `{pct}% do limite da semana já usado, agora` (Claude did not report when it resets) | `{pct}% of the weekly limit already used, now` |
| `spend.plan-pace` | `nesse ritmo, a semana chega a {pct}% do limite antes de voltar a zero` | `at this pace, the week reaches {pct}% of the limit before it resets` |
| `spend.period-tokens` | `{tokens} em {days} dias · {tokensPerDay} por dia de trabalho` | `{tokens} in {days} days · {tokensPerDay} per work day` |
| `spend.heavy-base` | `cada conversa nova já começa pesada: {tokens} de contexto` | `every new conversation already starts heavy: {tokens} of context` |
| `spend.subagents` | `{pct}% do gasto em agentes auxiliares` | `{pct}% of usage on helper agents` |
| `spend.high-daily` | `US$ {usd} por dia de trabalho` | no key |
| `spend.default` | `sem achado relevante no gasto` | `nothing relevant found in token use` |
| `spend.unrated-few` | `pouco uso no período para dar nota` | `too little use in the period to give a rating` |
| `spend.unrated-prices` | `não deu para calcular: há um modelo novo que esta versão não conhece` | `could not calculate: there is a new model this version does not know` |
| `performance.rework` | `{pct}% das entregas foram correção de entrega recente` | `{pct}% of deliveries fixed a recent delivery` |
| `performance.waiting` | `{min} min por dia esperando teste ou comando demorado` | `{min} min per day waiting for a test or a slow command` |
| `performance.no-check` | `{pct}% das publicações saíram sem teste antes` | `{pct}% of publishes went out without a test first` |
| `performance.multi-day` | `{sessions} conversas usadas por vários dias, até {tokens} de contexto` | `{sessions} conversations used over several days, up to {tokens} of context` |
| `performance.default` | `sem achado relevante no ritmo` | `nothing relevant found in pace` |
| `performance.unrated` | `poucas entregas no período para dar nota` | `too few deliveries in the period to give a rating` |
| `safety.bypass-mode` | `{sessions} conversas com todas as confirmações desligadas` | `{sessions} conversations with every confirmation turned off` |
| `safety.remote-change-unconfirmed` | `{count} comandos mexeram em servidor sem pedir confirmação` | `{count} commands changed a server without asking for confirmation` |
| `safety.secret-in-repo` | `{count} chave provável guardada junto com o código` | `{count} likely keys saved together with the code` |
| `safety.no-guards` | `a IA trabalha sem perguntar e nada pede confirmação antes de publicar` | `the AI works without asking and nothing asks for confirmation before publishing` |
| `safety.broad-rules` | `{programs} liberados sem pergunta` | `{count} rules allow whole programs without asking` |
| `safety.publish-unattended` | `{count} publicações feitas com a IA em modo que não pergunta` | `{count} publishes done with the AI in a mode that does not ask` |
| `safety.database-change-unattended` | `{count} mudanças na estrutura do banco de dados com a IA em modo que não pergunta` | `{count} changes to the database structure with the AI in a mode that does not ask` |
| `safety.ai-edits-own-rules` | `a IA alterou {count} vezes arquivos que controlam o que ela mesma pode fazer` | no base key; see the variants below |
| `safety.overlapping-publishes` | `{count} vezes duas conversas publicaram no mesmo projeto quase ao mesmo tempo` | `{count} times two conversations published the same project at almost the same time` |
| `safety.extensions-see-tools` | `{count} extensões de terceiros veem cada comando da IA` | `{count} third-party extensions see every AI command` |
| `safety.env-in-git` | `{count} arquivos de senhas (.env) guardados junto com o código` | `{count} password files (.env) saved together with the code` |
| `safety.secret-in-history` | `{count} chave provável apareceu em conversa com a IA` | `{count} likely keys showed up in a conversation with the AI` |
| `safety.destructive-unattended` | `{count} comandos de apagar rodaram sem pergunta` | `{count} delete commands ran without asking` |
| `safety.data-sent` | `{count} envios de dados para fora da máquina` | `{count} sends of data out of this computer` |
| `safety.default` | `nada encontrado nos itens verificados` | `nothing found in the items checked` |

`safety.ai-edits-own-rules` changes its text according to the predominant type: "arquivos de senhas", "o roteiro de publicação", "as permissões da própria IA". In the catalog these are the keys `safety.ai-edits-own-rules.env` (`the AI changed password files {count} times`), `.publishing` (`the AI changed the publishing script {count} times`) and `.permissions` (`the AI changed its own permissions {count} times`).

### 3.2 Insight sentences

One main sentence per insight; the other numbers appear in the block. A value with the key `tokens` (or ending in `Tokens`) is written with `formatTokens`, with the unit ("366K tokens"; pt-BR "366 mil tokens"). A sentence with dollars has a `.plan` version for people with a plan, with tokens or a share in its place (decision D34); `n8.repriced` does not appear for people with a plan, because it only makes sense in money. In the catalog these ids carry the prefix `insight.` (for example `insight.a1.where-it-went`); after D36 the catalog keeps the token version under the base key and the `.plan` keys no longer exist.

| Id | Text, pt-BR | English (`en.ts`) |
| :- | :- | :- |
| `a1.where-it-went` | `De cada US$ 10: US$ {long} em conversas longas, US$ {pause} relendo depois de pausa, US$ {helpers} em agentes auxiliares e US$ {rest} no resto` | dollar version removed (D36); see the next row |
| `a1.where-it-went.plan` | `{longPct}% do gasto em conversas longas, {pausePct}% relendo depois de pausa, {helpersPct}% em agentes auxiliares e {restPct}% no resto` | `{longPct}% of usage on long conversations, {pausePct}% storing again after a pause, {helpersPct}% on helper agents and {restPct}% on the rest` |
| `a2.extensions` | `{name} foi a extensão mais usada: {pct}% do gasto passou por ela` | `{name} was the most used extension: {pct}% of usage went through it` |
| `a4.plan-limit` | `Você usou {pct}% do limite da semana. Reinicia {when}` | `You used {pct}% of the weekly limit. It resets {when}` |
| `a4.plan-pace` | `Nesse ritmo, você chega a {pct}% antes do reinício` | `At this pace, you reach {pct}% before it resets` |
| `a5.rhythm` | `{days} dias de trabalho em {period}, cerca de {sessions} conversas por dia` | `{days} work days in {period}, about {sessions} conversations a day` |
| `a5.all-time` | `Você usa o Claude Code desde {date}: {sessions} conversas` | `You have used Claude Code since {date}: {sessions} conversations, by Claude’s own count` |
| `a6.goals` | `O que você mais pediu: {top1}, {top2} e {top3}` | no key (`goals` was removed in M6; `docs/04`, section 5.2) |
| `a6.outcomes` | `Segundo o Claude, {pct}% das conversas chegaram ao objetivo` | `According to Claude, {pct}% of conversations reached their goal` |
| `a6.friction` | `Onde mais travou: {top1}` | `Where it got stuck the most: {top1}` |
| `a6.none` | `O Claude ainda não gerou o relatório dele nesta máquina` | `Claude has not made its own report on this computer yet. To make it, type /insights in a conversation; this uses a little of your plan` |
| `n1.cost-per-delivery` | `Cada entrega saiu por cerca de US$ {usd}` | dollar version removed (D36); see the next row |
| `n1.cost-per-delivery.plan` | `Cada entrega usou cerca de {tokens}` | `Each delivery used about {tokens}` |
| `n2.top-session` | `A conversa mais cara custou US$ {usd}, ficou aberta {days} dias e chegou a {contextTokens} de contexto` | dollar version removed (D36); see the next row |
| `n2.top-session.plan` | `A conversa que mais pesou usou {tokens}, ficou aberta {days} dias e chegou a {contextTokens} de contexto` | `The conversation that weighed most used {tokens}, stayed open {days} days and reached {contextTokens} of context` |
| `n3.reread` | `De cada US$ 10, US$ {reread} foram para a IA reler o que já estava na conversa e US$ {new} para trabalho novo` | dollar version removed (D36); see the next row |
| `n3.reread.plan` | `{rereadPct}% do gasto foi a IA relendo o que já estava na conversa e {newPct}% trabalho novo` | `{rereadPct}% of usage was the AI rereading what was already in the conversation and {newPct}% new work` |
| `n4.week-map` | `{weekday} à {part} foi o período mais caro` | `{weekday}, {part}, was the most expensive time` |
| `n5.back-and-forth` | `Em média {n} pedidos seus para cada entrega` | `On average {n} of your requests for each delivery` |
| `n6.unattended` | `A IA chegou a trabalhar {min} minutos seguidos sem você, em {day}` | `The AI worked up to {min} minutes in a row without you, on {day}` |
| `n8.model-mix` | `{pct}% do gasto foi no modelo mais forte` | `{pct}% of usage was on the strongest model` |
| `n8.small-on-strongest` | `{pct}% dos pedidos ao modelo mais forte eram tarefas pequenas` | `{pct}% of requests to the strongest model were small tasks` |
| `n8.repriced` | `O mesmo período no modelo equilibrado custaria cerca de US$ {usd}. A qualidade e a quantidade de pedidos mudariam` | `The same period on the balanced model would cost about {usd}. The quality and the number of requests would change` |
| `n9.failures` | `{pct}% dos comandos da IA falharam; em {streaks} casos ela tentou o mesmo comando 3 vezes ou mais` | `{pct}% of the AI’s commands failed; in {streaks} cases it tried the same command 3 times or more` |
| `n10.waiting` | `{min} minutos esperando teste, publicação ou comando demorado: {pct}% do tempo de trabalho` | `{min} minutes waiting for a test, a publish or a slow command: {pct}% of work time` |
| `n11.high-impact` | `A IA fez {count} ações difíceis de desfazer: {publish} publicações, {remote} alterações em servidor, {destructive} comandos de apagar, {db} mudanças no banco` | `The AI did {count} hard-to-undo actions: {publish} publishes, {remote} server changes, {destructive} delete commands, {db} database changes` |
| `n12.sensitive-files` | `A IA alterou {count} vezes arquivos sensíveis` | `The AI changed sensitive files {count} times` |
| `n13.parallel` | `Até {n} conversas trabalhando ao mesmo tempo; {pct}% do gasto foi em momentos assim` | `Up to {n} conversations working at the same time; {pct}% of usage was at such moments` |
| `n15.starting-weight` | `Cada conversa nova começa com {tokens} de contexto. Carregar isso em todo pedido é cerca de {pct}% do gasto` | `Every new conversation starts with {tokens} of context. Carrying that on every request is about {pct}% of usage` |
| `n16.busiest-day` | `{day} concentrou {pct}% do gasto do período` | `{day} held {pct}% of the period’s usage` |
| `n17.cost-per-hour` | `Cada hora de trabalho com a IA saiu por cerca de US$ {usd}` | dollar version removed (D36); see the next row |
| `n17.cost-per-hour.plan` | `Cada hora de trabalho com a IA usou cerca de {tokens}` | `Each hour of work with the AI used about {tokens}` |

Every sentence has a version for a missing value ("sem dado suficiente"; en: "not enough data") and none is assembled by gluing pieces together in code: the catalog receives the values and returns the finished text, so it can be translated.

### 3.3 Fixed texts of the AI analyses

The topic, the repeated request, the rule, the Week in a few lines and the translation are written by the AI. Everything around them comes from the catalog. In the catalog the `i1` to `i10` ids carry the prefix `ai.` (for example `ai.i1.title`).

| Id | Text, pt-BR | English (`en.ts`) |
| :- | :- | :- |
| `ai.badge` | `escrito por IA` | `written by AI` |
| `ai.badge-tip` | `Feito pelo seu Claude a partir do que você digitou. Pode errar. Os números são calculados pelo ClaudIn.` | `Made by your Claude from what you typed. It can be wrong. The numbers are calculated by ClaudIn.` |
| `ai.running` | `Analisando com o seu Claude…` | `Analyzing with your Claude…` |
| `ai.partial` | `Li {done} de {total} conversas. O resto entra nas próximas vezes.` | `I read {done} of {total} conversations. The rest comes in the next runs.` |
| `ai.off` | `Análises com IA desligadas. Para ligar: /claudin ai on` | `AI analyses are off. To turn them on: /claudin ai on` |
| `ai.limit` | `Seu limite está quase no fim, então não usei a IA desta vez.` | `Your limit is almost used up, so I did not use the AI this time.` |
| `ai.blocked` | `As análises com IA não estão disponíveis nesta conta.` | `AI analyses are not available on this account.` |
| `ai.failed` | `Não deu para analisar desta vez. Tento de novo no próximo relatório.` | `The analysis did not work this time. I will try again in the next report.` |
| `ai.usage` | `As análises desta vez usaram o seu Claude: cerca de US$ {usd}. No mês: US$ {usdMonth}.` | dollar version removed (D36); see the next row |
| `ai.usage.plan` | `As análises desta vez usaram cerca de {tokens} do seu Claude. No mês: {monthTokens}. Isso entra no uso do relatório a partir da próxima vez.` | `This time the analyses used about {tokens} of your Claude. This month: {monthTokens}. This enters the usage in the report from the next run on.` (key `ai.usage`) |
| `ai.returned` | `voltou a acontecer` | `happened again` |
| `ai.hide` | `não mostrar mais` | `do not show again` |
| `ai.type-off` | `desligar este tipo de análise` | `turn off this kind of analysis` |
| `i1.title` | `Leitura da semana` | `The week in a few lines` |
| `i2.title`, `i2.line` | `Custo por assunto` · `{topic}: US$ {usd} · {pct}% do gasto · {sessions} conversas` | `Usage by subject` · `{topic}: {pct}% of usage · {sessions} conversations` |
| `i2.line.plan`, `i3.line.plan` | `{topic}: {pct}% do gasto · {sessions} conversas` (the title, for people with a plan: `Gasto por assunto`) | `ai.i2.line` and `ai.i3.line` (`{label}: {pct}% of usage · {sessions} conversations`) |
| `i3.title` | `Em que tipo de trabalho foi o gasto` | `What kind of work the usage went to` |
| `i4.title`, `i4.line` | `Pedidos que você precisou repetir` · `"{gist}": pedido {times} vezes na conversa de {day}` | `Requests you had to repeat` · `"{gist}": asked {times} times in the same conversation ({topic})` |
| `i5.title`, `i5.line` | `"Não era isso"` · `Em {count} momentos você disse que o resultado não era o que queria` | `"That is not it"` · `{count} times you said the result was not what you wanted` |
| `i6.title` | `O que ficou pela metade` | `What was left half done` |
| `i7.title`, `i7.line` | `Jeito de pedir` · `{pct}% dos seus pedidos não diziam o quê, onde ou como conferir` | `How you ask` · `{pct}% of your requests did not say what, where or how to check` |
| `i7.original`, `i7.better`, `i7.why` | `Como você pediu` · `Um jeito de pedir` · `Por quê` | `How you asked` · `A way to ask` · `Why` |
| `i8.title`, `i8.line` | `Regras que você repete` · `"{rule}": dita em {sessions} conversas` | `Rules you keep repeating` · `"{rule}": said in {sessions} conversations` |
| `i8.copy` | `Acrescente estas regras às instruções do projeto, para eu não precisar repetir:` | `Add these rules to the project instructions, so I do not have to repeat them:` |
| `i9.title`, `i9.line` | `Pedidos arriscados` · `{count} vezes: {type}` | `Risky requests` · `{count} times: {type}` |
| `i10.title` | `O que o Claude diz, em português` | `What Claude says, in plain words` |

On-screen names of the closed-list values (catalog keys `ai.work.*` and `ai.risky.*`):

| Field | Value → text (pt-BR / en) |
| :- | :- |
| kind of work | `new` → coisa nova / something new · `fix` → correção / fix · `visual` → ajuste de aparência / look and feel · `question` → dúvida / question · `setup` → configuração / setup · `data` → dados / data · `publish` → publicação / publishing · `other` → outros / other |
| risky request | `publish-unchecked` → pedir para publicar sem conferir / asking to publish without checking · `delete` → pedir para apagar / asking to delete · `paste-secret` → colar senha na conversa / pasting a password into the conversation · `skip-confirmation` → pedir para não perguntar / asking it not to ask |

The text of the AI question (D38) and of the settings panel is in `12-ai-analyses.md`, sections 3.1.1 and 8.2, and also lives in the catalog.

## 4. What appears in the conversation

After `/claudin`, the command returns a summary of up to eight lines and 400 characters, which Claude does not read (`02-architecture.md`, section 9). **It never carries text written by the AI nor text from outside**, only ratings, numbers and titles from the catalog. It is the product's only text output, and it is what `claude -p "/claudin"` prints in the terminal.

pt-BR:

```text
claudin: 7 a 13/12 · números medidos nesta máquina
Uso de tokens AMARELO · Ritmo SEM NOTA · Segurança AMARELO
Dá para economizar até 30% do seu uso
Faça primeiro: Uma conversa por tarefa
O relatório abriu no seu navegador.
Se não abriu: ~/.claudin/report.html
```

English (lines 2 to 6 from `en.ts`: `summary.ratings`, `summary.savings.up-to`, `summary.firstAction`, `summary.opened`, `summary.ifNotOpened`):

```text
claudin: 7 to 13/12 · numbers measured on this machine
Token use YELLOW · Pace NO RATING · Safety YELLOW
You can save up to 30% of your usage
Do first: One conversation per task
The report opened in your browser.
If it did not open: ~/.claudin/report.html
```

The leading `claudin:` is added by Claude Code itself in front of the text of any plugin command; the summary does not repeat the name.

Variations:

| Situation | Text, pt-BR | English (`en.ts`) |
| :- | :- | :- |
| First time, a lot of history | `Lendo seu histórico pela primeira vez. Isso leva de um a três minutos. O relatório abre sozinho quando terminar.` | `Reading your history for the first time. This takes one to three minutes. The report opens by itself when it is done.` |
| Reading in progress | `Ainda lendo: {pct}%. O relatório abre sozinho quando terminar.` | `Still reading: {pct}%. The report opens by itself when it is done.` |
| Incomplete reading in `claude -p` | `Li {pct}% do histórico. Rode o comando de novo para continuar.` | `I read {pct}% of the history. Run the command again to continue.` |
| AI analyses running | one extra line: `Análises com IA em andamento. O relatório se atualiza sozinho.` | `AI analyses in progress. The report updates by itself.` |
| First time, question about the AI | one extra line: `Tenho uma pergunta para você no painel que abriu.` | `I have a question for you in the panel that opened.` |
| The question could not be asked | one extra line: `Para ligar as análises com IA: /claudin ai on` | `To turn on the AI analyses: /claudin ai on` |
| No conversations at all | `Não encontrei conversas do Claude Code nesta máquina. Use o Claude por alguns dias e rode /claudin de novo.` | `I found no Claude Code conversations on this computer. Use Claude for a few days and run /claudin again.` |
| Browser did not open | only the file path | only the file path |
| Line for each period, for everyone (D36) | `Últimos {days} dias: {calls} pedidos à IA · {tokens}`, without dollars. For people with a plan, in the 7-day period, with the weekly limit read in this run, plus `· {pct}% do limite da semana` | `Last {days} days: {calls} requests to the AI · {tokens}`; with the limit: `Last {days} days: {calls} requests to the AI · {tokens} · {pct}% of the weekly limit` |
| Token savings (D36), right after the ratings | `Dá para economizar até {pct}% do seu uso` (or "pelo menos"), from the open action that saves the most, from 5% up; and, once the drop has been measured, `Uso por dia de trabalho desde a primeira ação: {pct}% menor` | `You can save up to {pct}% of your usage` (or `at least`); `Usage per work day since the first action: {pct}% lower` |
| Error | `O ClaudIn encontrou um erro e parou. Nada foi alterado na sua máquina. Código: CL-{n}.` | `ClaudIn ran into an error and stopped. Nothing was changed on your computer. Code: CL-{n}.` |

The license rows of this table (no license, license canceled) were removed when ClaudIn went free and open source (see `docs/15-open-source.md`).

The words VERDE, AMARELO, VERMELHO and SEM NOTA (en: GREEN, YELLOW, RED, NO RATING) always appear written out.

## 5. Actions

### 5.1 Shape of an action in the catalog (`scale/actions/catalog.ts`)

```ts
export interface ActionDefinition {
  id: string;
  pillar: Pillar;
  /** 'claude-code' = changes how the AI is used; 'project' = changes the project. */
  scope: 'claude-code' | 'project';
  /** Actions of the same group do not appear together among the top three. */
  group: string;
  risk: 'low' | 'medium' | 'assisted';
  /** Returns the text values if the action fires; null if it does not. */
  trigger(ctx: ActionContext): Record<string, number | string> | null;
  /** Estimated gain in % of cost; null when there is no honest formula. */
  gain(ctx: ActionContext): ActionGain | null;
  /** Daily-record indicator used in the before and after (section 6). */
  indicator: IndicatorId;
}

export interface ActionContext {
  spend: SpendMetrics;
  performance: PerformanceMetrics;
  safety: SafetyMetrics;
  insights: OwnInsights;
  projects: ProjectReport[];
  /** Ids of the scale findings that fired, from every pillar. */
  findings: ReadonlySet<string>;
  /** Cache read price per model, for the gain formulas. */
  cacheReadPriceOf(model: string): number | null;
}
```

`ActionGain` is in `02-architecture.md`, section 10: the type (`at-least`, `up-to`, `per-10k-base`) decides the sentence.

Risk:

- `low` (**low**; pt-BR *baixo*): a small change undone with one command.
- `medium` (**medium**; pt-BR *médio*): reversible, but may change the quality of the result.
- `assisted` (**do it with someone who knows**; pt-BR *com acompanhamento*): touches keys, git history or production. The text explains the path and recommends doing it with someone who understands it. The product never hands out a ready-made sentence for this kind of action.

ClaudIn **does not apply any action**. It shows the step by step with Claude's own commands. The user is the one who carries it out.

### 5.2 Catalog

The commands were checked against the documentation on 2026-12-13 and 2026-12-14 ([commands](https://code.claude.com/docs/en/commands.md), [permissions](https://code.claude.com/docs/en/permissions.md)). Before writing the final text of an action, check the command in the installed version.

| # | Id | Pillar | Scope | Group | Risk | Fires when |
| :- | :- | :- | :- | :- | :- | :- |
| 1 | `one-task-per-conversation` | token usage | claude-code | long-contexts | low | finding `long-contexts`, or a multi-day conversation with max context above 150K |
| 2 | `lower-autocompact` | token usage | claude-code | long-contexts | low | `above200k.costPct ≥ 20` |
| 3 | `trim-base-context` | token usage | claude-code | base | low | finding `heavy-base` |
| 4 | `compact-before-pause` | token usage | claude-code | pauses | low | finding `cold-resumes` |
| 5 | `cheaper-subagents` | token usage | claude-code | subagents | medium | finding `subagents` and helper agents on the same model as the main conversation |
| 6 | `right-size-model` | token usage | claude-code | model | medium | `smallOnStrongestPct ≥ 30` with 50 calls or more on the strongest model |
| 7 | `check-before-publish` | pace | claude-code | checks | low | `publishesWithoutCheckPct ≥ 50` or `reworkPct ≥ 10` |
| 8 | `run-long-commands-in-background` | pace | claude-code | waiting | low | 30 minutes or more per active day in waiting and checking |
| 9 | `ask-before-push-and-delete` | safety | claude-code | guards | low | finding `no-guards`, `broad-rules` or `publish-unattended`, without an ask or deny rule for `git push` and `rm` |
| 10 | `remove-broad-rules` | safety | claude-code | rules | low | finding `broad-rules` |
| 11 | `confirm-remote-changes` | safety | claude-code | guards-remote | low | finding `remote-change-unconfirmed` or `database-change-unattended` |
| 12 | `protect-control-files` | safety | claude-code | control-files | low | finding `ai-edits-own-rules` |
| 13 | `one-production-operation-at-a-time` | safety | claude-code | parallel | low | finding `overlapping-publishes` |
| 14 | `stop-bypass-mode` | safety | claude-code | mode | low | finding `bypass-mode` |
| 15 | `review-extensions` | safety | claude-code | extensions | low | finding `extensions-see-tools`, or 3 or more third-party extensions |
| 16 | `env-out-of-git` | safety | project | env | assisted | finding `env-in-git` |
| 17 | `rotate-exposed-key` | safety | project | secrets | assisted | finding `secret-in-repo` or `secret-in-history` |

### 5.3 Estimated gain (on screen: "estimated savings", D36)

Only three actions have a formula. The others show an empty gain; making up a number here destroys trust in everything else.

| Action | Formula | Text (pt-BR / en) |
| :- | :- | :- |
| `one-task-per-conversation` | for each call with context above 150K: `(contextTokens − 150,000) × the model's cache read price`. Sum and divide by total cost | "ganho: pelo menos N% do gasto" / `action.gain.at-least`: `Estimated savings: at least {pct}% of usage` |
| `compact-before-pause` | `coldResumes.extraCostPct` of the occurrences with cause `afterPause` | "ganho: até N% do gasto" / `action.gain.up-to`: `Estimated savings: up to {pct}% of usage` |
| `trim-base-context` | `10,000 × calls × cache read price`, divided by total cost | "cada 10 mil a menos no peso de partida: cerca de N% do gasto" / `action.gain.per-10k-base`: `Each 10 thousand less in starting weight: about {pct}% of usage` |

The first formula is a floor: it values the excess at the cheapest price (cache read). In Test 2 it gave between 7.0% and 8.6% of cost, depending on the cache lifetime assumed.

### 5.4 Choosing the top three (`scale/actions/select.ts`)

1. List the actions that fired.
2. Sort by: red finding first; then the pillar with the worse rating; then the larger estimated gain (no gain goes to the end); then catalog order.
3. Build the top three respecting: at most one per group; at most one "assisted"; at least one safety action if the safety rating is yellow or red.
4. An action already marked as done less than 14 days ago leaves the top three and appears under "being tracked".
5. The rest are numbered from 4 on.

The choice is deterministic: same measurement, same order.

### 5.5 Text of each action

Every action has five blocks: **what we found** (with the user's numbers), **why it matters**, **what to do** (numbered steps), **how to undo** and **how to know it worked**. Template, pt-BR:

```text
AÇÃO 1 · Uma conversa por tarefa
Risco: baixo                          Economia estimada: pelo menos 7% do uso

O QUE ACHAMOS
70% do seu gasto da semana saiu de conversas com mais de 150 mil de contexto.
2 conversas ficaram abertas por vários dias e chegaram a 290 mil.

POR QUE IMPORTA
A cada mensagem a IA relê a conversa inteira. Quanto maior a conversa, mais cara
e mais lenta é cada resposta, mesmo que a pergunta seja pequena.

O QUE FAZER
1. Terminou uma tarefa? Digite /clear antes de começar a próxima.
2. Precisa voltar a uma conversa antiga? Digite /resume e escolha.
3. A conversa cresceu no meio de uma tarefa? Digite /compact para resumir.

COMO DESFAZER
Nada a desfazer. A conversa anterior continua guardada e volta com /resume.

COMO SABER SE FUNCIONOU
Quando começar a fazer, copie e cole no Claude:  /claudin done 1
Daqui a 7 dias rode /claudin. A parcela "conversas longas" tem de cair.
```

English (from `en.ts`: `action.header`, `action.risk.low`, `action.gain.at-least`, `action.block.*`, `action.one-task-per-conversation.*`, `ui.action.markDone`; the "what we found" lines are a translation of the example above, since the catalog now writes them as a list of numbers, section 9):

```text
ACTION 1 · One conversation per task
Risk: low                             Estimated savings: at least 7% of usage

WHAT WE FOUND
70% of your usage this week came from conversations with more than 150K of context.
2 conversations stayed open for several days and reached 290K.

WHY IT MATTERS
On every message the AI rereads the whole conversation. The bigger the conversation,
the more expensive and slower each answer is, even when the question is small.

WHAT TO DO
1. Finished a task? Type /clear before starting the next one.
2. Need to go back to an old conversation? Type /resume and pick it.
3. Did the conversation grow in the middle of a task? Type /compact to summarize it.

HOW TO UNDO
Nothing to undo. The previous conversation stays saved and comes back with /resume.

HOW TO KNOW IT WORKED
When you start doing it, copy and paste in Claude:  /claudin done 1
Run /claudin again in 7 days. The share of usage in long conversations should drop.
```

In the report, every command and every ready-made sentence has a copy button.

Content of the others (write them in the same format). Ready-made sentences are product text: the pt-BR version is kept and the English version from `en.ts` follows it.

| Action | What to do | How to undo |
| :- | :- | :- |
| `lower-autocompact` | `/autocompact 150k`. Explain that the AI starts summarizing the conversation on its own earlier and that the summary loses detail; the minimum accepted is 100K | `/autocompact auto` |
| `trim-base-context` | in a new conversation, `/context` to see what takes up the base; `/skills` and the `t` key to sort by size and hide the ones not used; `/mcp disable <server>` for servers not used; `/plugin` to turn off idle plugins; `/doctor` lists what was not used. Alternative: in `/usage`, the `f` key lets Claude itself apply part of the adjustments; read what it proposes before accepting | turn them back on with the same commands |
| `compact-before-pause` | going to stop for more than a few minutes in the middle of a big conversation? `/compact` before leaving, or finish the task and `/clear` | nothing to undo |
| `cheaper-subagents` | set a cheaper model for the helper agents through the `CLAUDE_CODE_SUBAGENT_MODEL` variable. Warn that the quality of delegated tasks may drop and ask to compare for a week | remove the variable |
| `right-size-model` | `/model` to switch to the balanced model before small tasks (text tweak, color, quick question) and back to the strongest for what is hard. Warn that the result may get worse and ask to compare for a week | `/model` back |
| `check-before-publish` | ready-made sentence to paste into the conversation: "Antes de publicar, rode os testes e me mostre o resultado. Só publique se tudo passar." (en: "Before publishing, run the tests and show me the result. Only publish if everything passes.") Suggest saving the rule in the project instructions | delete the sentence from the instructions |
| `run-long-commands-in-background` | ask the AI: "rode esse comando em segundo plano e me avise quando terminar" (en: "Run this command in the background and tell me when it finishes.") | nothing to undo |
| `ask-before-push-and-delete` | open `/permissions` and add, to the list of ask rules, `Bash(git push *)` and `Bash(rm *)`. Check in the installed version what the screen calls that list before writing the step. Explain that the AI will stop and ask for confirmation in these two cases, including in auto mode. Say in so many words that a rule is not an absolute barrier | delete the two rules in `/permissions` |
| `remove-broad-rules` | `/permissions`, allow rules, delete the listed rules (the text lists the user's own). The AI asks again before those programs | recreate the rule when the AI asks, choosing "sim, e não pergunte de novo" (en: "yes, and don’t ask again") |
| `confirm-remote-changes` | `/permissions`, an ask rule for each program found (the text lists them, for example `Bash(ssh *)`, `Bash(supabase db *)`). For a database change, add the question only the owner can answer: "esse banco é o de teste ou o que os clientes usam?" (en: "is this the test database or the one customers use?") | delete the rule |
| `protect-control-files` | `/permissions`, an ask rule for editing the files that control the AI itself and publishing (the text lists the types found; check the syntax of a file-edit rule in the installed version). Ready-made sentence for the project instructions: "Nunca altere as permissões da IA, o roteiro de publicação nem arquivos .env sem me pedir antes." (en: "Never change the AI’s permissions, the publishing script or .env files without asking me first.") | delete the rule and the sentence |
| `one-production-operation-at-a-time` | habit: only one conversation publishes at a time. Ready-made sentence for the project instructions: "Antes de publicar, confirme comigo que nenhuma outra conversa está publicando." (en: "Before publishing, check with me that no other conversation is publishing.") | delete the sentence |
| `stop-bypass-mode` | stop opening the AI with the option that skips permissions; use the default mode or auto mode | — |
| `review-extensions` | the text lists each extension by name and asks "você reconhece e usa?" ("do you recognize and use it?"). `/plugin` to turn off a plugin, `/mcp disable <server>` for a server, `/hooks` to see the hooks and which file they come from | turn back on |
| `env-out-of-git` | explain the path: keep the `.env` files out of what goes with the code, keeping a `.env.example` without values; **change every key that was in them**, because the history still keeps the old ones. Do it with someone who knows | — |
| `rotate-exposed-key` | change the key on the provider's site; do not paste keys into a conversation with an AI; keep them in `.env` outside git. The text shows type, file and line, never the value. Do it with someone who knows | — |

## 6. Before and after

The before and after comes from two things stored on the machine: the daily record (`DayRecord`) and the list of actions marked as done (`actions.json`).

How an action is marked: the user pastes `/claudin done <n>` into Claude. The report is a file and does not write anything; that is why the report's button only copies the command.

For each marked action, the "being tracked" block compares the indicator in the **7 days before** the mark with the **7 days after**:

| Indicator (`IndicatorId`) | Calculation | Actions that use it |
| :- | :- | :- |
| `long-context-cost-pct` | `longContextCostUsd ÷ costUsd` | 1, 2 |
| `starting-weight` | `startingWeightMedian` | 3 |
| `reread-extra-cost-pct` | `rereadExtraCostUsd ÷ costUsd` | 4 |
| `helper-cost-pct` | `helperCostUsd ÷ costUsd` | 5 |
| `cost-per-active-day` | `costUsd ÷ active days` | 6 |
| `publishes-without-check-pct` | `publishesWithoutCheck ÷ publishes` | 7 |
| `waiting-minutes-per-active-day` | `waitingMinutes ÷ active days` | 8 |
| `guards` | `snapshot.guards` | 9, 11, 12 |
| `broad-rules` | `snapshot.broadRules` | 10 |
| `overlapping-publishes` | `overlappingPublishes` | 13 |
| `bypass-sessions` | `sessionsByMode.bypassPermissions` | 14 |
| `third-party-extensions` | `snapshot.thirdPartyExtensions` | 15 |
| `env-files-tracked` | `snapshot.envFilesTracked` | 16 |
| `secrets-likely` | `snapshot.secretsLikely` | 17 |

Rules:

1. Always compare usage per **active day** or as a share, never the total. A week with less work uses less without any improvement.
2. Fewer than 5 days after the mark, or fewer than 2 active days on either side: "ainda é cedo para comparar; volte em {n} dias" (en, `evolution.early`: "It is too early to compare; come back in {n} days.").
3. Only state that the indicator improved, got worse or stayed the same (difference under 10%). **Never state that the action caused it.**
4. If the scale changed between the two sides (`thresholdsVersion`), say so in one line.
5. With no action marked: the Evolution section shows the charts and explains how to mark one.

## 7. Glossary

It is a section of the report and the source of the allowed words, in both languages (`docs/14`). One row per term. The English text follows the same rules as section 1.

| Term (pt-BR) | Explanation shown (pt-BR) | Term (en) | Explanation (en) |
| :- | :- | :- | :- |
| conversa | cada bate-papo com a IA. Começa quando você abre o Claude ou digita /clear | conversation | each chat with the AI. It starts when you open Claude or type /clear |
| pedido | cada mensagem que você manda para a IA | request | each message you send to the AI |
| contexto | tudo que a IA relê a cada pedido: a conversa, os arquivos que ela abriu e as instruções | context | everything the AI rereads on each request: the conversation, the files it opened and the instructions |
| conversa longa | conversa com mais de 150 mil tokens de contexto. Cada pedido nela pesa mais e demora mais | long conversation | a conversation with more than 150 thousand tokens of context. Each request in it weighs more and takes longer |
| peso de partida | o contexto que uma conversa nova já carrega antes de você digitar: instruções, extensões e ferramentas | starting weight | the context a new conversation already carries before you type: instructions, extensions and tools |
| reler | a IA ler de novo o que já estava na conversa. É barato por pedido, mas acontece em todo pedido | reread | the AI reading again what was already in the conversation. Cheap per request, but it happens on every request |
| regravar | depois de uma pausa de alguns minutos, a memória de curto prazo da IA vence e ela precisa guardar tudo de novo, o que custa bem mais que reler | store again | after a pause of a few minutes, the AI's short-term memory expires and it has to store everything again, which costs much more than rereading |
| custo equivalente | quanto o uso custaria a preço de tabela, em dólar. Serve para comparar; não é a sua fatura. Quem tem plano não paga por isso | equivalent cost | what the use would cost at list price, in dollars. It is for comparing; it is not your bill. If you have a plan, you do not pay this |
| uso (de tokens) | o quanto você usou a IA, em tokens. As partes em porcentagem pesam cada token pelo que ele custa: reler o que já estava guardado pesa menos que texto novo. Para quem tem plano, é o que vai enchendo o limite | usage (token use) | how much you used the AI, in tokens. The percentage shares weigh each token by what it costs: rereading what was already stored weighs less than new text. With a plan, it is what fills up your limit |
| limite do plano | quanto o seu plano deixa usar por sessão e por semana. Quando chega a 100%, você espera ele voltar a zero. O ClaudIn mostra o que o Claude informou no momento em que o relatório foi gerado | plan limit | how much your plan lets you use per session and per week. When it reaches 100%, you wait for it to reset. ClaudIn shows what Claude reported when the report was made |
| dia de trabalho | dia em que você usou a IA pelo menos uma vez | work day | a day you used the AI at least once |
| agente auxiliar | outra IA que a IA principal chama para ajudar em uma parte da tarefa | helper agent | another AI that the main AI calls to help with part of the task |
| modelo mais forte, equilibrado, mais rápido | as três faixas de IA do Claude: a mais capaz e mais cara, a do meio e a mais barata | strongest, balanced, fastest model | Claude's three AI tiers: the most capable and most expensive, the middle one and the cheapest |
| entrega | um conjunto de mudanças que você guardou no projeto | delivery | a set of changes you saved in the project |
| publicação | quando o que foi feito vai para o ar ou para o repositório | publish | when what was done goes live or to the repository |
| retrabalho | entrega que corrige outra feita há menos de dois dias | rework | a delivery that fixes another one made less than two days before |
| modo sem pergunta | modo em que a IA executa os comandos sem pedir a sua confirmação | no-ask mode | a mode in which the AI runs commands without asking for your confirmation |
| trava | regra que faz a IA parar e pedir confirmação, ou que proíbe uma ação | guard | a rule that makes the AI stop and ask for confirmation, or that forbids an action |
| regra ampla | regra que libera um programa inteiro, sem perguntar o que ele vai fazer | broad rule | a rule that allows a whole program, without asking what it will do |
| extensão | qualquer coisa instalada no Claude por fora: plugin, servidor de ferramentas, skill, gancho | extension | anything installed in Claude from outside: plugin, tool server, skill, hook |
| arquivo .env | arquivo onde ficam as senhas e chaves do projeto | .env file | the file where the project's passwords and keys live |
| chave | senha que um serviço (pagamento, banco de dados, e-mail) dá para o seu sistema se identificar | key | a password that a service (payments, database, email) gives your system so it can identify itself |
| ação difícil de desfazer | publicar, apagar, mexer em servidor ou mudar a estrutura do banco de dados | hard-to-undo action | publishing, deleting, touching a server or changing the database structure |
| token | a unidade em que a IA conta o texto que lê e escreve, cerca de 4 letras. Como a IA relê a conversa a cada pedido, os números ficam grandes rápido. Com plano, aparece só para dar ideia do volume: o plano não cobra por token. Quem paga pelo uso paga por token, e o relatório converte para dólar | token | the unit the AI counts the text it reads and writes in, about 4 letters. Since the AI rereads the conversation on each request, the numbers grow fast. With a plan, it is shown only to give an idea of volume: the plan does not charge per token. If you pay per use, you pay per token, and the report converts it to dollars |
| análise com IA | leitura feita pelo seu próprio Claude a partir do que você digitou. Usa um pouco do seu plano e pode errar | AI analysis | a reading done by your own Claude from what you typed. It uses a little of your plan and can be wrong |
| assunto | a parte do seu produto em que uma conversa trabalhou, segundo a IA: login, cobrança, relatórios | topic | the part of your product a conversation worked on, according to the AI: login, billing, reports |
| pedido vago | pedido que não diz o quê, onde ou como conferir se ficou certo | vague request | a request that does not say what, where or how to check that it came out right |

## 8. Special states

All with a friendly screen; none breaks the report.

| Situation | The report shows (pt-BR text / en text from `en.ts`) |
| :- | :- |
| No conversation found | what was searched for and what to do; no ratings (`state.noConversations`) |
| Fewer than 20 calls in the period | the numbers that exist and "pouco uso para dar nota" / "Too little use to give a rating"; suggests the 30-day period |
| Incomplete reading (`syncIncomplete`) | band at the top: "ainda lendo seu histórico; os números podem subir" / "Still reading your history; the numbers may go up." |
| Unread files or invalid lines above 1% | notice with the count and "atualize o ClaudIn" / "Update ClaudIn." |
| Unpriced models | cost "não calculado" / "not calculated", the list of models and "atualize o ClaudIn" / "Update ClaudIn." |
| Calls whose record does not say the model (`unknown`), when cost is not calculated | cost "não calculado" / "not calculated", that the history does not say the model, and that tokens and percentages do not change. No "update": it would not help, and `unknown` never appears as a model name |
| History format not recognized | "o Claude mudou a forma de guardar as conversas; esta versão do ClaudIn ainda não lê" / "Claude changed how it stores conversations; this version of ClaudIn cannot read it yet." |
| No `/insights` data | the "What Claude says" section explains how to generate it |
| No plan limit | the block disappears and the item goes into "not checked" |
| No git in the project | deliveries and rework "não disponíveis para este projeto" / "Deliveries and rework not available for this project." |
| Only one day of own history | Evolution explains that the charts grow with use |
| AI analyses running | blocks with "Analisando com o seu Claude…" / "Analyzing with your Claude…"; the page reloads by itself |
| AI refused or turned off | a discreet card with the command to turn it on; no empty AI block |
| AI partial, out of limit, blocked or failed | the matching sentence from 3.3, once, at the top of the first section with an AI block |
| AI analysis with no finding | the block does not appear |

## 9. How it turned out in M7

- **Sentences.** Each pillar and insight sentence has an id in `report/messages/` (`spend.*`, `performance.*`, `safety.*`, `insight.*`).
  - When the number is 1, the `<id>.one` variant, in the singular, is used.
  - Values are formatted by key name: `usd` and `usdPerDay` get `US$` or `$` depending on the language, and `pct` gets `%`. That is why the stored text has no currency symbol.
  - The first Token usage sentence is always the cost of the period (`spend.period-cost`). The second is the first finding or `spend.default`. (Superseded by D34 and D36: see sections 2.1 and 3.1.)
- **Finding of each action** ("What we found").
  - It is written as a list of numbers ("Guards in the settings: 0."). That way it does not depend on plurals, and no number is left without a label.
  - Variants in `action.<id>.found.<variant>`:
    - `check-before-publish`: `no-check`, `rework` and `both`;
    - `remove-broad-rules` and `review-extensions`: `no-names`, when there is no name to show.
  - The program list does not show "Bash", "PowerShell" nor the internal marker for an unknown program.
- **Commands not yet checked on this machine.**
  - The action texts use `/permissions`, `/autocompact`, `/model`, `/mcp`, `/hooks` and `/skills`, checked in the documentation.
  - The way to turn off a server from the `/mcp` list and the `CLAUDE_CODE_SUBAGENT_MODEL` variable follow this section and have not been seen working.
- **Anonymous mode file.**
  - `/claudin anon` writes `~/.claudin/report-anonimo.html`; the usual `report.html` does not change.
  - Projects become "projeto 1", "projeto 2" (en: "project 1", "project 2"), in order of cost over the longest period, and extensions become "extensão 1", "extensão 2" (en: "extension 1", "extension 2").
  - The secret locations disappear, and the `.env` file name becomes `.env`.
- **`/claudin done <n>`.**
  - Uses the numbering of the default period of the last report (global or project, whichever is most recent).
  - Also accepts the action id.
