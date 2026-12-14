# Formato observado: histórico do Claude Code

Gerado por `npm run probe` (dev/node-host/probe.ts) em 2026-12-14, Claude Code 2.1.346. Só nomes de campo, tipos, faixas de tamanho e contagens; valores só de campos de lista fechada. Caminhos de projeto não aparecem.

## 1. Inventário

| Item | Valor |
| :- | :- |
| pastas de projeto | 24 |
| arquivos de conversa (principais) | 87 |
| arquivos de subagente (.jsonl) | 109 |
| tamanho total (MB) | 1373.3 |
| maior arquivo (MB) | 172.6 |
| arquivos acima de 4 MiB | 41 |
| amostra lida: arquivos | 183 |
| amostra lida: MB | 1307.9 |
| amostra: linhas em arquivo principal | 59494 |
| amostra: linhas em arquivo de subagente | 28537 |

Outros arquivos encontrados em `projects/` (padrão de nome → quantidade):

| Padrão | Qtd |
| :- | :- |
| subagente <sessao>/subagents/*.meta.json | 109 |
| subagente <sessao>/subagents/agent-*.jsonl | 109 |
| <sessao>/*.md | 78 |
| <sessao>/<outra pasta>/ | 6 |
| subagente <sessao>/subagents/model-calls/*.jsonl.record | 4 |
| <sessao>/*.jsonl | 2 |
| <sessao>/memory/ | 1 |
| projeto *.md | 1 |

## 2. Tipos de linha e chaves de primeiro nível

**assistant** (19527 linhas): advisorModel, apiBlockIndex, cwd, effort, entrypoint, gitBranch, isSidechain, message, parentUuid, perTurnEffort, requestId, requestRef, requestedModel, sessionId, timestamp, type, userType, uuid, version, serverClassifierRequest (19479), madeBy (17111), promptCacheRequested (17111), dataFlowOn (17108), slug (17004), wireToolInputs (10860), agentId (9930), attributionAgent (9929), session_id (9597), toolInputStreamMs (9500), thinkingDisplay (6424), thinkingDurationMs (6424), toolLimits (4074), wireIngestContext (2444), attributionMcpServer (1205), attributionMcpTool (1205), attributionSkill (174), staysIfReplyIsCut (138), namesPlanFile (6)

**user** (12184 linhas): cwd, entrypoint, gitBranch, isSidechain, message, parentUuid, sessionId, timestamp, type, userType, uuid, version, promptId (12179), sourceToolAssistantUUID (10858), toolUseResult (10858), permissionDecision (10831), dataFlowOn (10670), slug (10573), serverClassifierContext (7808), agentId (6392), sandboxed (5816), session_id (4928), toolResultScreened (4113), toolLimits (2502), isMeta (624), origin (602), turnPosition (582), permissionMode (566), promptSource (566), mcpCallNotReadOnly (564), turnOrigin (555), rowSource (469), turnPromptId (469), turnCompanion (313), sentAtMs (205), queueSkipAttachments (174), toolEndsTurn (109), queueSkipSlashCommands (108), mcpMeta (98), imagePasteIds (87), isCompactSummary (34), isVisibleInTranscriptOnly (34), queueTranscriptOnly (20), toolDenialKind (17), joinedNoticeLengths (12), joinedNoticeOwn (12), joinedNoticeRunIds (12), toolResultRemedy (12), interruptedMessageId (6), resultEndsInWaitingNote (6), sourceToolUseID (5), summarizedTurnPromptUuids (4), toolResultFileRefusal (4), usageLimitNote (2), brief (1), queuePriority (1)

**api-request** (9344 linhas): cacheControl, id, keep, params, querySource, requestDigest, sessionId, shapeHash, tail, timestamp, type, version, base (9153), echoWireToolInputs (7924), thread (7924), agentId (4653), account (616)

**data-flow-records** (9321 linhas): records, sessionId, type, v, agentId (581), snapshot (146)

**api-request-blob** (8271 linhas): hash, message, sessionId, type, agentId (4236)

**attachment** (6969 linhas): attachment, cwd, entrypoint, gitBranch, isSidechain, parentUuid, sessionId, timestamp, type, userType, uuid, version, slug (6240), dataFlowOn (4487), renderedRole (3899), rendered (3897), session_id (3862), agentId (2603), toolLimits (621), renderedInHumanTurn (202), renderedBesideToolResult (125)

**last-prompt** (2828 linhas): leafUuid, sessionId, type, lastPrompt (2825), explicit (2)

**mode** (2758 linhas): mode, sessionId, type

**permission-mode** (2757 linhas): permissionMode, sessionId, type

**atis-latch** (2757 linhas): atis, sessionId, type

**ai-title** (2754 linhas): aiTitle, sessionId, type

**session-owner** (2192 linhas): accountUuid, organizationUuid, sessionId, type, via (395)

**agent-name** (1006 linhas): agentName, sessionId, type

**queue-operation** (994 linhas): operation, sessionId, timestamp, type, content (677), reason (254), commandUuid (231), deliveryId (231)

**api-request-route** (745 linhas): credential, provider, sessionId, type

**pr-link** (649 linhas): prNumber, prRepository, prUrl, sessionId, timestamp, type

**file-history-snapshot** (589 linhas): isSnapshotUpdate, messageId, snapshot, type

**frame-link** (584 linhas): artifactCount, sessionId, timestamp, type, frameUrl (9), path (9), title (9)

**system/turn_duration** (543 linhas): cwd, durationMs, entrypoint, gitBranch, isMeta, isSidechain, messageCount, parentUuid, sessionId, subtype, timestamp, type, userType, uuid, version, dataFlowOn (458), slug (441), pendingBackgroundAgentCount (173)

**file-history-delta** (216 linhas): backup, messageId, snapshotMessageId, timestamp, trackingPath, type

**api-request-shape** (198 linhas): sessionId, shape, shapeHash, timestamp, type, version, agentId (134)

**artifact-autoreact-ledger** (174 linhas): accountUuid, artifacts, sessionId, type, v

**tools-used** (123 linhas): sessionId, tools, type

**artifact-comment-monitor** (110 linhas): artifacts, sessionId, type, v

**cost-state** (103 linhas): hasUnknownModelCost, modelUsage, sessionId, startTime, totalAPIDuration, totalAPIDurationWithoutRetries, totalCostUSD, totalDuration, totalLinesAdded, totalLinesRemoved, totalToolDuration, type, modelCallCostUSD (1)

**system/away_summary** (100 linhas): content, cwd, entrypoint, gitBranch, isMeta, isSidechain, parentUuid, sessionId, subtype, timestamp, type, userType, uuid, version, slug (93), dataFlowOn (63)

**derived-from** (89 linhas): sessionId, sessions, type, v

**system/local_command** (75 linhas): commandRun, content, cwd, entrypoint, gitBranch, isMeta, isSidechain, level, parentUuid, sessionId, subtype, timestamp, type, userType, uuid, version, dataFlowOn (74), isDisplayOnly (74)

**system/compact_boundary** (34 linhas): compactMetadata, content, cwd, entrypoint, gitBranch, isSidechain, level, logicalParentUuid, parentUuid, sessionId, slug, subtype, timestamp, type, userType, uuid, version, isMeta (31), dataFlowOn (27), agentId (5), toolLimits (5)

**system/informational** (28 linhas): content, cwd, entrypoint, gitBranch, isMeta, isSidechain, level, parentUuid, sessionId, slug, subtype, timestamp, type, userType, uuid, version, dataFlowOn (21), tag (10)

**data-flow-incomplete** (8 linhas): codes, sessionId, type, v, agentId (2)

**fork-context-ref** (1 linhas): agentId, contextLength, parentLastUuid, parentSessionId, type

## 3. Chaves aninhadas

**user.message**: content (12184), role (12184)

**attachment**: type (6969), entries (2620), toolInputCopies (2534), text (1554), snapshot (503), filename (401), changes (357), contextRendering (278), echoWireToolInputs (278), reminderFold (278), systemPrompt (278), addedNames (256), removedNames (256), origin (246), prompt (246), source_uuid (246), snippet (235), commandMode (231), delivery_id (231), timestamp (231), content (216), rereadEntry (216), isInitial (208), addedLines (201), runId (192), displayPath (174), inlineTools (167), keptReminders (167), systemTurns (167), toolChangeHeader (167), rowSource (164), date (155), addedBlocks (148), identity (142), context (140), cliPrefix (139), organizationUuid (139), tools (139), files (133), commit (125), managedCommit (125), managedPr (125), pr (125), sendUserFileHint (125), url (125), names (115), skillCount (115), bashFirst (112), steerOnly (112), autoModeConsentFlow (110), bashFirstSteer (110), bypass (110), readdedNames (108), wireHiddenNames (108), surfacedDefinitions (100), surfacedNames (96), usage (95), finishExposedWork (94), addedTypes (93), builtInTypes (93), removedTypes (93), showConcurrencyNote (93), digests (87), builtInPluginTypes (79), contentWithoutServedSkills (69), savedCopyFraming (66), leadingTools (52), planFilePath (45), cutAtBoundary (30), planExists (30), pathOnly (29), isMeta (25), reminderId (25), changed (23), failedMcpServers (21), pendingMcpServers (21), humanTurn (19), isSubAgent (19), reminderType (19), blockHashes (16)

**api-request-blob.message**: content (8271), role (8271), output_config (138)

**assistant.message**: container (19527), content (19527), context_management (19527), diagnostics (19527), id (19527), input_transformations (19527), model (19527), role (19527), stop_details (19527), stop_reason (19527), stop_sequence (19527), type (19527), usage (19527)

**assistant.message.usage**: cache_creation (19527), cache_creation_input_tokens (19527), cache_read_input_tokens (19527), inference_geo (19527), input_tokens (19527), output_tokens (19527), service_tier (19527), speed (19527), fallback_credit (18818), iterations (18818), output_tokens_details (18818), server_tool_use (18818)

**message.usage.cache_creation**: ephemeral_1h_input_tokens (19527), ephemeral_5m_input_tokens (19527)

**compactMetadata**: cumulativeDroppedTokens (34), durationMs (34), postTokens (34), preTokens (34), preservedMessages (34), preservedSegment (34), trigger (34), preCompactDiscoveredTools (30), preCompactOrganizations (27), preCompactOrganizationsCoverStart (25), preCompactArtifactReadVersions (9), precomputed (9)

**cost-state.modelUsage[modelo]**: cacheCreationInputTokens (71), cacheReadInputTokens (71), costUSD (71), inputTokens (71), outputTokens (71), thinkingTokens (71), webSearchRequests (71), cacheCreationEphemeral1hInputTokens (46), cacheCreationEphemeral5mInputTokens (46)

## 4. Valores de campos de lista fechada

**attachment.type**: `deferred_tools_record` (2620), `total_tokens_reminder` (1241), `environment` (503), `prompt_snapshot` (278), `queued_command` (246), `edited_text_file` (235), `silent_turn_reminder` (171), `date` (155), `mcp_instructions_delta` (148), `model` (142), `session_context` (140), `credential_org` (139), `instructions` (133), `remote_session_change` (125), `skill_listing` (115), `auto_mode` (110), `deferred_tools_delta` (108), `agent_listing_delta` (93), `file` (93), `compact_file_reference` (73), `plan_mode` (19), `thinking_drop` (16), `plan_file_reference` (14), `invoked_skills` (13), `plan_mode_exit` (11), `directory` (8), `read_truncation_notice` (6), `task_status` (6), `command_permissions` (5), `auto_mode_exit` (2), `plan_mode_reentry` (1)

**compactMetadata.trigger**: `auto` (34)

**credential**: `login` (675), `unrecorded` (70)

**dataFlowOn**: `true` (32908)

**entrypoint**: `cli` (39238), `sdk-cli` (222)

**isCompactSummary**: `true` (34)

**isDisplayOnly**: `true` (74)

**isMeta**: `false` (777), `true` (624)

**isSidechain**: `false` (20530), `true` (18930)

**isVisibleInTranscriptOnly**: `true` (34)

**level**: `info` (109), `notice` (28)

**message.model**: `claude-opus-5-5` (19009), `claude-sonnet-5-5` (501), `claude-haiku-5-5` (17)

**message.role**: `assistant` (24715), `user` (13312), `system` (1955)

**message.stop_reason**: `tool_use` (18046), `end_turn` (772)

**message.type**: `message` (19527)

**message.usage.service_tier**: `standard` (19527)

**message.usage.speed**: `standard` (19527)

**operation**: `enqueue` (498), `remove` (254), `dequeue` (242)

**permissionMode**: `auto` (3232), `plan` (79), `default` (9), `acceptEdits` (3)

**provider**: `anthropic` (675), `unrecorded` (70)

**rowSource**: `local` (177), `harness` (165), `recorded` (127)

**subtype**: `turn_duration` (543), `away_summary` (100), `local_command` (75), `compact_boundary` (34), `informational` (28)

**type**: `assistant` (19527), `user` (12184), `api-request` (9344), `data-flow-records` (9321), `api-request-blob` (8271), `attachment` (6969), `last-prompt` (2828), `mode` (2758), `atis-latch` (2757), `permission-mode` (2757), `ai-title` (2754), `session-owner` (2192), `agent-name` (1006), `queue-operation` (994), `system` (780), `api-request-route` (745), `pr-link` (649), `file-history-snapshot` (589), `frame-link` (584), `file-history-delta` (216), `api-request-shape` (198), `artifact-autoreact-ledger` (174), `tools-used` (123), `artifact-comment-monitor` (110), `cost-state` (103), `derived-from` (89), `data-flow-incomplete` (8), `fork-context-ref` (1)

**userType**: `external` (39460)

**version**: `2.1.332` (21834), `2.1.337` (10666), `2.1.333` (2594), `2.1.303` (2399), `2.1.336` (2131), `2.1.302` (2087), `2.1.339` (1947), `2.1.306` (1125), `2.1.309` (1059), `2.1.310` (998), `2.1.341` (658), `2.1.330` (533), `2.1.345` (480), `2.1.308` (231), `2.1.346` (222), `2.1.326` (20), `2.1.340` (18)

## 5. Ferramentas e blocos

| Ferramenta | Pedidos |
| :- | :- |
| Bash | 10688 |
| Read | 3722 |
| mcp__<servidor>__<ferramenta> | 885 |
| Write | 634 |
| Edit | 568 |
| Grep | 174 |
| SubagentHandback | 124 |
| Agent | 109 |
| ToolSearch | 101 |
| SendMessage | 78 |
| WebFetch | 70 |
| Monitor | 64 |
| Glob | 32 |
| AskUserQuestion | 30 |
| TaskStop | 25 |
| WebSearch | 17 |
| Artifact | 14 |
| ExitPlanMode | 14 |
| Skill | 9 |
| ListAgents | 2 |
| bash | 1 |

| Tipo de bloco | Qtd |
| :- | :- |
| assistant: tool_use | 10860 |
| user: tool_result | 10859 |
| api-request-blob: tool_use | 6501 |
| assistant: thinking | 6424 |
| api-request-blob: text | 4257 |
| api-request-blob: thinking | 3800 |
| assistant: text | 2243 |
| api-request-blob: tool_result | 1674 |
| api-request-blob: tool_addition | 308 |
| user: text | 259 |
| user: image | 159 |
| api-request-blob: image | 23 |

| Blocos por linha | Linhas |
| :- | :- |
| assistant: 1 blocos | 19527 |
| user: 1 blocos | 10919 |
| api-request-blob: 1 blocos | 3098 |
| api-request-blob: 2 blocos | 2956 |
| api-request-blob: 3 blocos | 1495 |
| api-request-blob: >3 blocos | 634 |
| user: 2 blocos | 69 |
| user: 3 blocos | 30 |
| user: >3 blocos | 27 |
| api-request-blob: 0 blocos | 23 |

Chaves de `input` da ferramenta Bash: command (10688), description (6614), timeout (1035), run_in_background (132), timeout_ms (1)

Chaves de `toolUseResult` por ferramenta:

- **Bash**: interrupted (6351), isImage (6351), noOutputExpected (6351), stderr (6351), stdout (6351), bashEditDiff (1469), (toolUseResult é texto) (239), staleReadFileStateHint (208), backgroundTaskId (130), returnCodeInterpretation (80), backgroundCwdHint (64), persistedOutputPath (60), persistedOutputSize (60), timedOutAfterMs (47), backgroundOutputPath (36), gitOperation (34), subagentCapApplied (22), hiddenRunFailure (7), backgroundedToDeliverMessage (6)
- **Read**: file (2149), type (2149), (toolUseResult é texto) (4)
- **Write**: content (395), filePath (395), originalFile (395), structuredPatch (395), type (395), userModified (395), memdirStamped (21), (toolUseResult é texto) (2)
- **Edit**: filePath (284), newString (284), oldString (284), originalFile (284), replaceAll (284), structuredPatch (284), userModified (284), contentNotInModelContext (236), staleRecovered (6)
- **Agent**: agentId (100), canContinueAgent (100), prompt (100), resolvedModel (100), status (100), canReadOutputFile (98), description (98), isAsync (98), outputFile (98), (toolUseResult é texto) (3), agentType (2), content (2), harnessNoteCount (2), harnessSectionHash (2), harnessTailCount (2), toolStats (2), toolsUsed (2), totalDurationMs (2), totalTokens (2), totalToolUseCount (2), usage (2), adviceNotes (1), builtInFork (1), handback (1), handbackReport (1), savedFilesNote (1), toolsUsedLine (1)
- **Grep**: filenames (85), mode (85), numFiles (85), content (84), numLines (82), totalLines (82), appliedLimit (8), (toolUseResult é texto) (2), numMatches (2), totalFiles (1)
- **ToolSearch**: matches (84), query (84), total_deferred_tools (84)
- **SubagentHandback**: message (109), success (109)
- **WebFetch**: bytes (36), code (36), codeText (36), durationMs (36), result (36), url (36)
- **SendMessage**: message (39), pin (39), success (39), resumedAgentId (24), revivedAgentId (24)
- **Artifact**: artifact_id (9), audience (9), contract (9), liveSubscription (9), owned (9), path (9), seq (9), title (9), updated (9), url (9), version (9), icon (6), files_written (2), quickstart (2), (toolUseResult é texto) (1), files_removed (1)
- **Monitor**: persistent (34), taskId (34), timeoutMs (34), (toolUseResult é texto) (1)
- **Glob**: countIsComplete (16), durationMs (16), filenames (16), numFiles (16), totalMatches (16), truncated (16)
- **AskUserQuestion**: annotations (29), answers (29), questions (29)
- **TaskStop**: command (18), message (18), task_id (18), task_type (18)
- **WebSearch**: durationSeconds (11), query (11), results (11), searchCount (11)
- **ExitPlanMode**: filePath (7), isAgent (7), plan (7)
- **mcp**: (toolUseResult é texto) (19)
- **Skill**: commandName (5), success (5), allowedTools (1)
- **ListAgents**: listing (1), notes (1), sections (1)
- **bash**: (toolUseResult é texto) (1)

## 6. Configuração (só nomes de chave)

- `~/.claude.json`, chaves de primeiro nível: additionalModelCostsCache, additionalModelOptionsAnsweredAt, additionalModelOptionsCache, agentLastUsed, announcementImpressions, autoCompactOffer, autoCompactWindowsCache, autoModeEnvSetup, autoPermissionsNotificationCount, autoUpdates, autoUpdatesProtectedForNative, btwUseCount, cachedArtifactRoster, cachedExperimentData, cachedExperimentFeatures, cachedExtraUsageDisabledReason, cachedFeatureFlags, cachedFeatureFlagsAt, cachedGrowthBookFeatures, cachedGrowthBookFeaturesAt, changelogLastFetched, claudeAiMcpEverConnected, claudeCodeFirstTokenDate, clientDataCacheSlots, closedIssuesLastChecked, effortCalloutV2Dismissed, feedbackSurveyState, firstStartTime, fullscreenUpsellSeenCount, githubRepoPaths, githubWebConnectionStatusCache, groveChoiceSeenAt, groveConfigCache, hasCompletedOnboarding, hasOpenedAgentsView, hasResetAutoModeOptInForDefaultOffer, hasSeenAutoDefaultNotice, hasSeenAutoDefaultNudge, hasSeenAutoModeOutsideReadPrompt, hasSeenEffortMediumNudge, hasSeenTasksHint, hasUsedRemoteControl, hasVisitedPasses, installMethod, knownAccounts, lastClawdEntranceVersion, lastOnboardingVersion, lastPlanModeUse, lastReleaseNotesSeen, lowerAutoWindowAskedOf, lowerAutoWindowToldTo, machineID, mcpNeedsAuthNoticed, mcpServers, migrationVersion, modelAccessCache, numStartups, oauthAccount, officialMarketplaceAutoInstallAttempted, officialMarketplaceAutoInstalled, opusProMigrationComplete, orgModelDefaultCache, overageCreditGrantCache, passesEligibilityCache, passesLastSeenByOrg, passesLastSeenRemaining, passesUpsellSeenCount, penguinModeOrgEnabled, pluginUsage, privacyCheckupCache, projects, promoStartupSeenCount, promptQueueUseCount, pushNotifUpsellSeenCount, rcLongTurnNudgeSeenCount, rcLongTurnNudgeSeenKey, rcPermissionNudgeSeenCount, remoteControlUpsellSeenCount, remoteDialogSeen, replBridgePlaceholders, seenNotifications, showExpandedTodos, showSpinnerTree, skillUsage, sonnet1m45MigrationComplete, tipLifetimeShownCounts, tipsHistory, tipsHistoryByCommand, trainingConsentSettledAt, userID, versionBeforeUpdate, voiceFooterHintSeenCount, voiceLangHintLastLanguage, voiceLangHintShownCount
- `~/.claude.json` → `mcpServers` no topo: 1 servidores (nomes não listados aqui)
- `~/.claude.json` → `projects`: 31 entradas (chaves são caminhos; não listadas). Chaves de cada entrada: allowedTools (31), disabledMcpjsonServers (31), enabledMcpjsonServers (31), hasClaudeMdExternalIncludesApproved (31), hasClaudeMdExternalIncludesWarningShown (31), hasTrustDialogAccepted (31), lastGracefulShutdown (31), mcpContextUris (31), mcpServers (31), lastVersionBase (28), lastAPIDuration (27), lastAPIDurationWithoutRetries (27), lastCost (27), lastDuration (27), lastFpsAverage (27), lastFpsLow1Pct (27), lastLinesAdded (27), lastLinesRemoved (27), lastModelUsage (27), lastSessionId (27), lastToolDuration (27), lastTotalCacheCreationInputTokens (27), lastTotalCacheReadInputTokens (27), lastTotalInputTokens (27), lastTotalOutputTokens (27), lastTotalWebSearchRequests (27), lastStartTime (23), lastSessionMetrics (18), exampleFiles (11), exampleFilesGeneratedAt (10), hasUnseenTeamArtifacts (8), loggedAuthoredArtifactPaths (4), lastHintSessionId (2), lastSessionFirstPrompt (2), lastSessionModified (2). Entradas com `mcpServers` não vazio: 4
- `plugins/installed_plugins.json`:

```json
"(ausente)"
```

- `settings.json` do usuário, chaves: autoMode, permissions, skipAutoPermissionPrompt, skipWorkflowUsageWarning, tui, voice, voiceEnabled
- forma de `hooks` em `settings.json` do usuário (evento → forma do primeiro item):

```json
null
```

## 7. `usage-data/` (Q17 a Q19)

Sondagem do homelab, onde a pasta não existia. **A forma real, lida no Mac em 14/12/2026, está na seção 11.**

| Item | Qtd | Mais antigo | Mais novo |
| :- | :- | :- | :- |

session-meta lidos: 0; nome do arquivo igual a `session_id`: 0. Formas distintas:

facets lidos: 0. Chave → tipos (os valores dos campos de lista fechada vêm na seção 7.1, depois da conferência):

| Chave | Tipos |
| :- | :- |

## 8. `stats-cache.json` (Q26)

ausente ou ilegível.
## 9. Respostas

| # | Resposta (só números e nomes de campo) |
| :- | :- |
| Q1 | 9570 message.id distintos em linhas assistant; 6837 com mais de uma linha; usage diferente entre as linhas do mesmo id em 18. Distribuição de linhas por id: 2: 4447, 1: 2733, 3: 1996, 4: 256, 5: 75, >5: 63 |
| Q2 | message.usage.cache_creation presente em 19527 linhas; chaves: ephemeral_1h_input_tokens, ephemeral_5m_input_tokens |
| Q3 | permissionMode aparece em: permissionMode (3323), (linha de controle permission-mode) (2757). Por tipo de linha: permission-mode (2757), user (566) |
| Q4 | subagentes: padrões em §1; isSidechain verdadeiro em 18930 de 28537 linhas de subagente e em 0 de 59494 linhas de arquivo principal |
| Q5 | linhas com isCompactSummary: 34; linhas system/compact_boundary: 34; chaves de compactMetadata em §3 |
| Q6 | system/turn_duration: 543 linhas, em 9 de 183 arquivos |
| Q7 | Bash input: command, description, timeout, run_in_background, timeout_ms; toolUseResult por ferramenta em §5 |
| Q8 | ids com mais de um timestamp: 6837 de 6837 ids repetidos; blocos por linha em §5 |
| Q9 | nenhum caso |
| Q10 | nome do arquivo = sessionId em 83, diferente em 0; message.id em mais de um arquivo: 1 |
| Q11 | ver §6 (mcpServers no topo: 1; entradas de projeto com mcpServers: 4) |
| Q12 | ver §6 |
| Q13 | ver §6 |
| Q14 | chaves da linha session-owner: accountUuid, organizationUuid, sessionId, type, via; tipos em §2 |
| Q15 | claude-opus-5-5 (19009), claude-sonnet-5-5 (501), claude-haiku-5-5 (17) |
| Q16 | ver §5 |
| Q17 | ver §7 |
| Q18 | ver §7; nome do arquivo igual a session_id em 0 de 0 |
| Q19 | ver §7 e §7.1 |
| Q20 | 12533 resultados de ferramenta; com is_error: 6851 (54.7%); is_error verdadeiro: 285 (2.3%) |
| Q21 | linha user com [Request interrupted by user…]: 6 |
| Q22 | effort (19527), perTurnEffort (19527), message.usage.output_tokens_details.thinking_tokens (18818), message.content[].thinking (10224), params.output_config.effort (9344), params.thinking (9344), thinkingDisplay (6424), thinkingDurationMs (6424), message.output_config.effort (138), attachment.thinkingBlocksSent (16), attachment.thinkingTurnsSent (16), toolUseResult.usage.output_tokens_details.thinking_tokens (2) |
| Q23 | ver §2 e §3: chaves de attachment, de linhas de subagente e dos registros model-calls |
| Q26 | ver §8 |
| Q28 | nenhuma chave; ferramentas de agendamento em §5 |
| Q29 | conversas com subagentes sobrepostos no tempo: 3 de 5; maior número ao mesmo tempo: 5 |
| Q30 | ver §10 |

## 10. Linhas `user`: o que é texto digitado pela pessoa (Q30)

Classificação em ordem (a primeira regra que casa vence). Só contagens.

| Caso | Linhas |
| :- | :- |
| total de linhas user | 12184 |
| conteúdo em blocos não só de texto: image+text | 87 |
| isMeta verdadeiro | 363 |
| CANDIDATO: texto digitado pela pessoa | 314 |
|   candidato com tamanho 101-1k | 135 |
|   candidato com promptId | 314 |
|   candidato com origin | 314 |
|   candidato com tamanho 11-100 | 166 |
| com bloco tool_result | 4833 |
| texto começa com marca de comando <bash-input> | 8 |
| texto começa com marca de comando <bash-stdout> | 8 |
| aviso de interrupção [Request interrupted…] | 6 |
| isCompactSummary | 29 |
| em arquivo de subagente | 6392 |
| texto começa com outra marca <…> (nome não mostrado) | 65 |
| texto começa com marca de comando <command-name> | 77 |
|   candidato com tamanho 1k-100k | 11 |
|   candidato com tamanho 1-10 | 2 |
| texto começa com marca de comando <local-command-stdout> | 2 |

### 10.1 Cruzamento com `origin.kind` e `promptSource`

`origin.kind · promptSource · classificação acima` (só valores com forma de identificador; outros aparecem como `(outro)`).

| Combinação | Linhas |
| :- | :- |
| - · - · em arquivo de subagente | 6356 |
| - · - · com bloco tool_result | 4833 |
| - · - · isMeta verdadeiro | 263 |
| human · typed · CANDIDATO: texto digitado pela pessoa | 233 |
| peer · system · isMeta verdadeiro | 99 |
| human · typed · conteúdo em blocos não só de texto: image+text | 87 |
| human · suggestion_accepted · CANDIDATO: texto digitado pela pessoa | 78 |
| - · - · texto começa com marca de comando <command-name> | 77 |
| task-notification · system · texto começa com outra marca <…> (nome não mostrado) | 65 |
| - · - · isCompactSummary | 29 |
| coordinator · - · em arquivo de subagente | 24 |
| task-notification · - · em arquivo de subagente | 12 |
| - · - · texto começa com marca de comando <bash-input> | 8 |
| - · - · texto começa com marca de comando <bash-stdout> | 8 |
| - · - · aviso de interrupção [Request interrupted…] | 6 |
| human · queued · CANDIDATO: texto digitado pela pessoa | 3 |
| - · - · texto começa com marca de comando <local-command-stdout> | 2 |
| auto-continuation · system · isMeta verdadeiro | 1 |

## 11. `usage-data/` (Mac, 14/12/2026)

Criada pelo `/insights`. Lida só com nomes de arquivo, nomes de campo, tipos e valores de lista fechada. Texto livre só como tamanho.

- Raiz: `report.html` e `report-AAAA-MM-DD-HHMMSS.html` (um por execução, cerca de 67 KB). Com o idioma em português do Brasil, o relatório sai em inglês (Q36).
- `session-meta/<session_id>.json`: 30 arquivos, conversas de 27/10 a 14/12/2026; nome igual a `session_id` em 30 de 30. Campos: `session_id`, `project_path` (caminho: não ler), `start_time` (texto ISO), `duration_minutes`, `user_message_count`, `assistant_message_count`, `tool_counts` (objeto), `languages` (objeto), `git_commits`, `git_pushes`, `input_tokens`, `output_tokens`, `first_prompt` (conteúdo: nunca ler), `user_interruptions`, `user_response_times` (lista de números), `tool_errors`, `tool_error_categories` (objeto), `uses_task_agent`, `uses_mcp`, `uses_web_search`, `uses_web_fetch` (sim ou não), `lines_added`, `lines_removed`, `files_modified`, `message_hours` (lista de horas), `user_message_timestamps` (lista de textos ISO), `permission_mode`, `bash_would_prompt_count`, `file_edit_tool_count`, `destructive_command_count`, `organization_mark`, `transcript_mtime`.
- `facets/<session_id>.json`: 19 arquivos (só as conversas que o `/insights` analisou com IA); nome igual a `session_id` em 19 de 19. Campos e valores vistos:
  - `outcome`: `fully_achieved`, `mostly_achieved`, `partially_achieved`, `unclear_from_transcript`
  - `claude_helpfulness`: `essential`, `very_helpful`, `moderately_helpful`
  - `session_type`: `single_task`, `multi_task`, `iterative_refinement`, `exploration`
  - `primary_success`: `correct_code_edits`, `fast_accurate_search`, `good_debugging`, `good_explanations`, `multi_file_changes`, `proactive_help`
  - `user_satisfaction_counts` (rótulo → número): `satisfied`, `likely_satisfied`, `unclear`, `dissatisfied`
  - `friction_counts` (rótulo → número): `buggy_code`, `wrong_approach`, `misunderstood_request`, `user_rejected_action`, `environment_issues`, `external_service_issue`, `external_environment_blocker`, `tool_blocked`, `tool_limitation`, `tool_permission_blocked`
  - `goal_categories` (rótulo → número): rótulos abertos, escritos pela IA do Claude; tratar como texto
  - Texto livre, em inglês: `underlying_goal` (cerca de 200 caracteres), `friction_detail` (cerca de 140), `brief_summary` (cerca de 250), `claude_helpfulness` e os demais acima são rótulos

