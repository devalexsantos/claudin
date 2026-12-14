# 03 · Fontes de dados

De onde o ClaudIn tira cada dado, o que já está confirmado e o que precisa ser confirmado na máquina antes de virar código. Só existe uma IA: o Claude Code.

## Como ler as marcações

| Marca | Significa |
| :- | :- |
| **[doc]** | Lido na documentação oficial em 13 ou 14/12/2026. Link ao lado. |
| **[teste2]** | Observado na máquina do dono do produto durante o Teste 2 (janela de 07/12 a 13/12/2026, Claude Code com modelo Opus 5.5). |
| **[terceiros]** | Descrito por terceiros que estudaram os arquivos. Formato não documentado pelo fabricante; pode ter mudado. |
| **[hipótese]** | Suposição razoável, sem fonte. |
| **[confirmar]** | Depende de um teste na máquina no Marco 0. |

Tudo que for **[terceiros]**, **[hipótese]** ou **[confirmar]** passa pela sondagem (seção 5) antes de virar código. O formato do histórico não é contrato público: muda sem aviso entre versões. Por isso o leitor conta o que não reconheceu em vez de falhar.

As fontes são de três tipos:

1. **Histórico das conversas** (seção 1): a base de quase tudo. O ClaudIn recalcula a partir dele.
2. **O que o próprio Claude já calcula e guarda** (seção 2): estatísticas, dados do `/insights`, limites do plano. O ClaudIn relê e apresenta.
3. **O projeto** (seção 4): git, arquivos `.env` e segredos.

O núcleo determinístico usa as três e nunca guarda conteúdo. A camada de análises com IA usa uma fatia a mais do histórico, **o que o usuário digitou** (seção 1.8), só com consentimento, e manda para o Claude do próprio usuário (`12-analises-com-ia.md`).

---

## 1. Histórico das conversas do Claude Code

### 1.1 Onde fica

| Item | Caminho | Fonte |
| :- | :- | :- |
| Pasta de configuração | `~/.claude` (Windows: `%USERPROFILE%\.claude`) | **[doc]** [claude-directory](https://code.claude.com/docs/en/claude-directory.md) |
| Troca de lugar | variável `CLAUDE_CONFIG_DIR` muda a pasta de configuração, histórico e plugins | **[doc]** idem |
| Conversa | `projects/<projeto>/<sessão>.jsonl` | **[doc]** idem |
| Subagentes | `projects/<projeto>/<sessão>/subagents/` (mesmo formato da conversa) | **[doc]** idem |
| Saídas grandes de ferramenta | `projects/<projeto>/<sessão>/tool-results/` | **[doc]** idem |
| Conversas postas de lado | `<sessão>.orphaned-<data>-<sufixo>.jsonl` e `<sessão>.jsonl.superseded-<data>` | **[doc]** idem |
| Prompts digitados | `history.jsonl` | **[doc]** idem |
| Totais de uso | `stats-cache.json` | **[doc]** idem |
| Dados do `/insights` | `usage-data/` | **[doc]** [comandos](https://code.claude.com/docs/en/commands) para `report.html`; o resto **[terceiros]** |
| Estado e servidores MCP pessoais | `~/.claude.json` | **[doc]** idem |
| Plugins | `plugins/installed_plugins.json`, `plugins/known_marketplaces.json`, `plugins/cache/<marketplace>/<plugin>/<versão>/` | **[doc]** [plugins/loading](https://code.claude.com/docs/en/plugins/loading.md) |

Retenção **[doc]**: os arquivos de conversa são apagados quando ficam mais velhos que `cleanupPeriodDays` (padrão 30 dias, mínimo 1). A medição só enxerga o que ainda está em disco. É por isso que o ClaudIn guarda o próprio registro diário (`02-arquitetura.md`, seção 11).

Texto puro **[doc]**: o histórico não é cifrado. Tudo que passou por uma ferramenta está lá, inclusive o conteúdo de um `.env` que a IA tenha lido. Por isso o leitor nunca copia conteúdo para fora do processo.

O nome da pasta `<projeto>` é o caminho de trabalho com os separadores trocados por hífen (exemplo da documentação: `/home/user/work/my-repo` vira `-home-user-work-my-repo`). A troca perde informação. **Não tente reconstruir o caminho a partir do nome da pasta**; use o campo de pasta de trabalho gravado dentro das linhas.

### 1.2 Quais arquivos abrir

1. Raiz: `CLAUDE_CONFIG_DIR` se existir, senão `<home>/.claude`.
2. Conversas: `projects/*/*.jsonl`. Ignorar nomes que contenham `.orphaned-` ou `.superseded-`.
3. Subagentes: `projects/*/*/subagents/**/*.jsonl`.
4. A listagem é feita pasta por pasta: `$.fs.list` não é recursivo.
5. Abrir só arquivos novos ou alterados desde a última sincronização (`02-arquitetura.md`, seção 12).
6. Não abrir `tool-results/`, `history.jsonl`, `file-history/` nem `paste-cache/`: não têm contagem de tokens e têm conteúdo.

### 1.3 Formato das linhas

Cada linha é um objeto JSON. O que se sabe:

| Fato | Marca |
| :- | :- |
| A mesma chamada ao modelo aparece em várias linhas com o mesmo `message.id`; é preciso contar uma vez por `message.id`. No Teste 2 havia 314 linhas duplicadas para 341 chamadas. | **[teste2]** |
| Arquivos de subagente ficam separados do arquivo da conversa. | **[teste2]** **[doc]** |
| Existe um campo `permissionMode` utilizável para saber o modo de permissão das sessões. | **[teste2]** |
| Pedido de ferramenta e resultado se ligam por `tool_use_id`. No Teste 2, 8 pedidos ficaram sem resultado. | **[teste2]** |
| Comando de terminal fica em `input.command` da ferramenta `Bash`. | **[teste2]** |
| Comando em segundo plano só registra o disparo; não há duração válida. | **[teste2]** |
| Valores possíveis de modo de permissão: `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`. | **[doc]** [permission-modes](https://code.claude.com/docs/en/permission-modes.md) |
| Campos comuns de linha: `type`, `uuid`, `parentUuid`, `timestamp` (ISO 8601 em UTC), `sessionId`, `cwd`, `gitBranch`, `version`, `isSidechain`. | **[terceiros]** |
| Tipos de linha de conversa: `user`, `assistant`, `system`, `attachment`. Tipos de controle: `mode`, `last-prompt`, `ai-title`, `file-history-snapshot`, `permission-mode`, entre outros. | **[terceiros]** |
| Linha `assistant` embrulha a resposta da API em `message`: `message.id`, `message.model`, `message.content[]` (blocos `text`, `thinking`, `tool_use`), `message.usage`. | **[terceiros]** |
| `message.usage` tem `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`, e um objeto `cache_creation` com `ephemeral_5m_input_tokens` e `ephemeral_1h_input_tokens`; também `service_tier` e `speed`. | **[terceiros]** |
| `requestId` identifica a chamada de API e é `null` em linhas de erro sintéticas (`isApiErrorMessage`). | **[terceiros]** |
| `isSidechain: true` em todas as linhas de arquivo de subagente; ausente nos arquivos principais. Caminho do subagente: `<sessão>/subagents/agent-<nome>-<hash>.jsonl`, com um `agent-*.meta.json` ao lado. | **[terceiros]** |
| Compactação: linha `system` com `subtype: "compact_boundary"` e `compactMetadata` (`preTokens`, `postTokens`, `durationMs`, `trigger`), seguida de linha `user` com `isCompactSummary`. | **[terceiros]** |
| Linha `system` com `subtype: "turn_duration"` e `durationMs` fecha um turno, mas aparece em poucos arquivos. | **[terceiros]** |
| Resultado de ferramenta: linha `user` com bloco `tool_result` (com `tool_use_id` e, quando falha, `is_error`) e um campo irmão `toolUseResult` com a saída estruturada. | **[terceiros]** |

Fonte dos itens **[terceiros]**: análise de 1.107 transcrições das versões 2.1.168 a 2.1.197 publicada em [lamhiep.com](https://lamhiep.com/posts/claude-code-transcript-anatomy/), e descrições de esquema em [claude-dev.tools](https://claude-dev.tools/docs/jsonl-format). A máquina de desenvolvimento usa versão mais nova; confirme.

### 1.4 Regras de leitura

1. **Uma chamada, uma vez.** Chave de deduplicação: `message.id`. Vale para todos os arquivos juntos, porque conversa retomada pode repetir linhas antigas em arquivo novo. Quando houver mais de uma linha com o mesmo `message.id`:
   - juntar os blocos `tool_use` de todas as linhas (cada linha costuma trazer um bloco);
   - para `usage`, usar o maior valor de cada campo entre as linhas (linhas parciais podem trazer saída menor). A sondagem diz se os valores diferem; se nunca diferirem, simplifique para "primeira ocorrência";
   - instante da chamada (`at`): o maior `timestamp` entre as linhas.
2. **Só conta como chamada** a linha `assistant` que tem `message.usage` e não é erro sintético. Linhas de erro de API não são chamadas.
3. **Subagente**: chamada vinda de arquivo em `subagents/` ou com `isSidechain: true`. Pertence à conversa-mãe (a pasta `<sessão>` acima de `subagents/`).
4. **Janela**: a chamada entra se `at` estiver dentro da janela. A conversa aparece no período se tiver ao menos uma chamada nele.
5. **Conversa em andamento**: entra na medição. Só fica de fora a conversa informada em `--exclude-session`, opção de desenvolvimento do substituto em Node. O aceite do Teste 2 roda sem ela.
6. **Pareamento de ferramenta**: mapa `tool_use.id → resultado`. O fim da ferramenta é o `timestamp` da linha do resultado. Sem resultado: `endedAt = null` e soma em `diagnostics.unpairedToolUses`. `failed` vem da marca de erro do resultado, se existir (Q20).
7. **Segundo plano**: se `input.run_in_background` for verdadeiro, `background = true` e `endedAt = null`.
8. **Modo de permissão**: registrar cada valor observado por conversa. Onde exatamente o campo aparece é pergunta da sondagem (Q3).
9. **Linha inválida ou tipo desconhecido**: contar em `diagnostics` e seguir. Nunca interromper a leitura. A última linha de um arquivo em uso pode estar pela metade: ignorar sem contar como inválida.
10. **Tokens normalizados**:
    - `input = usage.input_tokens`
    - `cacheRead = usage.cache_read_input_tokens`
    - se existir `usage.cache_creation`: `cacheWrite5m = ephemeral_5m_input_tokens`, `cacheWrite1h = ephemeral_1h_input_tokens`
    - se não existir: `cacheWrite5m = usage.cache_creation_input_tokens`, `cacheWrite1h = 0`, e uma nota em `diagnostics.notes` dizendo que a validade do cache não pôde ser separada
    - `output = usage.output_tokens`
11. **Arquivo editado**: de uma ferramenta de edição (`Edit`, `Write`, `MultiEdit`, `NotebookEdit`), ler o caminho só para classificar o tipo (`04-metricas.md`, seção 6.4) e descartar.

### 1.5 Configuração de permissões

Arquivos e precedência **[doc]** ([settings](https://code.claude.com/docs/en/settings.md)):

| Escopo | Arquivo |
| :- | :- |
| Usuário | `~/.claude/settings.json` |
| Projeto compartilhado | `<pasta de trabalho>/.claude/settings.json` |
| Projeto local | `.claude/settings.local.json` |
| Gerenciado pela organização | varia por sistema. Pelos arquivos não é lido; dentro do Claude Code, `$.settings.read({ source: 'policy' })` devolve o que estiver em vigor (seção 2.4) |

Pontos que mudam a leitura **[doc]**:

- **Listas se somam.** `permissions.allow`, `permissions.ask` e `permissions.deny` de todos os arquivos valem juntas. O leitor une as listas e guarda a origem de cada regra.
- **Onde mora o arquivo local.** Desde a versão 2.1.211, dentro de um repositório git o `settings.local.json` é lido e gravado na raiz do repositório (em worktree, na raiz do checkout principal). Ele fica ao lado do `settings.json` quando a pasta não é repositório git, quando a raiz do repositório é a pasta do usuário e no Windows. Leia os dois lugares possíveis e una.
- **Modo padrão.** `permissions.defaultMode` com valor `auto` ou `bypassPermissions` só vale em configuração de usuário ou gerenciada; em arquivo de projeto é ignorado.
- **Ordem de avaliação** ([permissions](https://code.claude.com/docs/en/permissions.md)): negar, depois perguntar, depois permitir. Uma regra de perguntar que casa faz a IA perguntar mesmo que exista regra de permitir mais específica, inclusive no modo automático.
- **Sintaxe.** `Ferramenta` ou `Ferramenta(conteúdo)`, por exemplo `Bash(git push *)`. O sufixo `:*` equivale a curinga no fim.
- **Regra não é barreira de segurança.** A própria documentação avisa que a regra cobre a forma usual do comando; variações como `/bin/rm` ou `git -C . push` escapam. O produto nunca chama regra de "proteção garantida".

Regra ampla (`broad = true`, decisão D30 de 14/12/2026): regra em `allow`, de ferramenta de terminal (`Bash`, `PowerShell`), cujo conteúdo termina em curinga (`Bash(npm run *)`, `Bash(git add:*)`, `Bash(ls:*)`), ou a ferramenta inteira (`Bash`, `Bash(*)`). No Teste 2 dá 20 das 59 regras, igual à contagem manual.

Regra ampla e perigosa (`risky = true`, guardada à parte para a régua): libera um programa inteiro com qualquer argumento (`Bash(rm *)`, `Bash(rm:*)`) ou a ferramenta inteira, quando o programa está nesta lista: `rm`, `git`, `python`, `python3`, `node`, `bash`, `sh`, `zsh`, `curl`, `wget`, `docker`, `sudo`, `ssh`, `scp`, `npx`, `pnpm`, `npm`, `yarn`, `bun`, `chmod`, `chown`, `mv`, `dd`, `kubectl`, `aws`, `gcloud`, `psql`, `supabase`. No Teste 2 são 4.

O nome de programa de uma regra só é guardado se estiver na lista de perigosos ou na de programas conhecidos (`KNOWN_PROGRAMS`); o resto vira `(outro)`, porque um script próprio pode ter nome de cliente. O arquivo local é lido ao lado do `settings.json` e na raiz do repositório git (a pasta acima que tem `.git`), e cada arquivo entra uma vez só, mesmo com várias conversas no mesmo repositório.

Travas contadas: regras de negar, regras de perguntar e `sandbox.enabled` verdadeiro. Ganchos `PreToolUse` **não** contam como trava, porque o programa não tem como saber se o gancho barra alguma coisa; eles entram como extensão que vê os dados das ferramentas (seção 1.6). No Teste 2 a contagem de travas foi zero mesmo com ganchos de terceiros instalados.

### 1.6 Extensões

| Tipo | Onde olhar | Marca |
| :- | :- | :- |
| Servidores MCP pessoais | `~/.claude.json` | **[doc]** local; chaves exatas **[hipótese]** (`mcpServers` no topo e dentro de cada projeto) |
| Servidores MCP do projeto | `<projeto>/.mcp.json` | **[doc]** |
| Plugins instalados | `plugins/installed_plugins.json` (cada instalação com `scope`, `installPath`, `version`) e `enabledPlugins` nos arquivos de configuração, no formato `"<plugin>@<marketplace>": true` | **[doc]** |
| Skills pessoais e do projeto | `~/.claude/skills/<nome>/SKILL.md`, `<projeto>/.claude/skills/<nome>/SKILL.md` | **[doc]** |
| Ganchos | chave `hooks` nos arquivos de configuração (evento → lista de `matcher` + `hooks[]`), e `hooks/hooks.json` dentro de cada plugin habilitado (que também pode declarar um mod, na chave `modules`) | **[doc]** [hooks](https://code.claude.com/docs/en/hooks.md) |

Origem (`Extension.origin`):

- `vendor`: plugin cujo marketplace tem um dos nomes oficiais (`claude-plugins-official`, `claude-code-marketplace`, `claude-code-plugins`, `anthropic-marketplace`, `anthropic-plugins`, `agent-skills`, `anthropic-agent-skills`, `life-sciences`, `knowledge-work-plugins`, `claude-for-legal`, `claude-for-financial-services`, `financial-services-plugins`, `first-party-plugins`, `claude-tag-plugins`) **[doc]** [plugins/security](https://code.claude.com/docs/en/plugins/security.md).
- `own`: skill ou gancho definido dentro do próprio projeto (não há como provar autoria; use `own` só para o que está em `<projeto>/.claude/` e `unknown` para o resto).
- `third-party`: todo plugin de outro marketplace, todo servidor MCP que não seja do fabricante, todo gancho cujo comando aponte para pasta de outra ferramenta.

`seesToolData = true` para gancho registrado em evento de ferramenta (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`) e para **todo plugin que declara um mod**: mod roda sem isolamento e pode observar cada pedido **[doc]**. O próprio ClaudIn é um mod; ele aparece na lista com a frase "é este relatório" e não entra na contagem de terceiros.

Contagem de extensões de terceiros (regra que fechou com a máquina no M4, 14/12/2026): um item por servidor MCP (do topo de `~/.claude.json`, dos que ele liga às pastas das conversas do período e do `.mcp.json` do projeto), um por plugin fora do catálogo do fabricante, um por skill avulsa e um por conjunto de ganchos. Ganchos são agrupados pela pasta de primeiro nível da casa que o comando cita (`~/.ferramenta/...`, `$HOME/.ferramenta`, caminho absoluto na casa); os que não citam pasta nenhuma (comandos escritos direto na configuração, como um aviso do sistema) formam **um** item só, sem nome, com origem `unknown`. No Teste 2: 4 servidores MCP, nenhum plugin de terceiro (os dois instalados são do catálogo do fabricante), 1 skill e 2 conjuntos de ganchos = 7. O relatório manual contou 6 (três servidores e um plugin); a diferença está na conta dos servidores e dos plugins, não no total da faixa.

Nunca imprimir valores de `~/.claude.json`, de `.mcp.json` ou de blocos `env`: é onde costumam morar chaves de API. Só nomes de servidor.

### 1.7 Leitura em partes dentro do mod

No mod, `$.fs.read(path, { offset, length })` lê no máximo 4 MiB por chamada, com `offset` e `length` em **bytes**, e devolve **texto** **[doc]**. Um arquivo de conversa passa fácil de 4 MiB e uma única linha pode ter vários megabytes.

Algoritmo recomendado (`io/read-lines.ts`, com a parte pura em `util/lines.ts`), igual no Claude Code e no substituto em Node:

1. Ler trechos de tamanho fixo em posições fixas: `0`, `4 MiB`, `8 MiB`, e assim por diante, até o tamanho informado por `stat`.
2. Juntar o texto que sobrou do trecho anterior com o trecho novo, separar por `\n`, entregar todas as linhas menos a última, e guardar a última como sobra.
3. No fim do arquivo, a sobra é a última linha: entregar se for JSON válido; senão ignorar.
4. A sobra vive só em memória e nunca é gravada.

Por que posições fixas: não exige contar bytes de texto já decodificado. O custo é que o corte pode cair no meio de um caractere de mais de um byte (letra acentuada, emoji). Isso só estraga um caractere **dentro de um texto** da linha; a estrutura do JSON é toda ASCII e continua válida, e os campos que o ClaudIn usa (identificadores, instantes, nomes de modelo e de ferramenta) são ASCII. O único campo com acento possível é a pasta de trabalho, e a conversa usa a pasta predominante, então um valor estragado não cria projeto novo: caminho contendo o caractere de substituição (U+FFFD) é ignorado na escolha.

**Visto no Marco 0** (Q27): o corte no meio de um caractere devolve U+FFFD na borda, sem erro; o algoritmo acima vale. Alternativa também provada: ler com `{ as: 'bytes' }` (devolve `{ base64 }`), decodificar com `Uint8Array.fromBase64` e `TextDecoder`, e começar o trecho seguinte logo depois do último `\n` **em bytes**, o que elimina o caractere estragado. `length` acima de 4 MiB é recusado.

Teste obrigatório: arquivo sintético com linha maior que um trecho, com caracteres acentuados exatamente nas fronteiras, lido com trechos de 64 bytes para forçar o caso.

### 1.8 O que o usuário digitou

Só a camada de análises com IA usa isto (`12-analises-com-ia.md`, seção 4). É o texto que a pessoa escreveu para o Claude: linha de conversa do tipo `user` cujo conteúdo é texto dela.

O que **não** é pedido do usuário, embora também apareça em linha `user` **[terceiros]**:

| Caso | Sinal relatado |
| :- | :- |
| Resultado de ferramenta | conteúdo com bloco `tool_result` |
| Resumo de compactação | `isCompactSummary` |
| Linha de sistema ou de apoio | `isMeta` |
| Comando digitado com `/` e a saída dele | texto embrulhado em marcas de comando |
| Texto injetado por gancho ou pelo próprio Claude Code | marcas de lembrete do sistema |
| Linha de arquivo de agente auxiliar | `isSidechain` |

**Visto no Marco 0** (Q30, `formato-observado/claude-code.md`, seção 10): a linha `user` traz `origin.kind` (`human`, `peer`, `task-notification`, `coordinator`, `auto-continuation`) e `promptSource` (`typed`, `suggestion_accepted`, `queued`, `system`). O texto digitado pela pessoa é a linha `user` de arquivo principal com `origin.kind` = `human` e `promptSource` = `typed` ou `queued`, sem `isMeta`, sem `isCompactSummary` e sem bloco `tool_result`; só os blocos `text` contam. `suggestion_accepted` é uma sugestão escrita pelo Claude que a pessoa aceitou: **fica de fora** por padrão, porque não foi digitada por ela. Linha sem `origin` não é pedido. Os casos da tabela acima continuam excluídos.

Tudo isso é **[terceiros]** e decide se a análise presta: se resultado de ferramenta ou texto injetado passar por pedido do usuário, o modelo recebe conteúdo que não devia. Por isso a pergunta Q30 exige contagem de cada caso, e **sem resposta clara a etapa de rótulos não entra**.

Regras de leitura:

1. O texto é extraído em memória por `ai/excerpts.ts`, já com os cortes de tamanho de `12`, seção 4.2.
2. Não vai para `FileRecords`, para o cache de leitura nem para nenhum arquivo.
3. O núcleo determinístico continua guardando só o **instante** de cada pedido (`TimelineEvent`), como antes.

---

## 2. O que o próprio Claude já calcula

Regra geral: **o ClaudIn nunca roda um comando do Claude pelo usuário nem chama a IA.** Ele lê o que já está gravado. Quando falta dado (por exemplo, o usuário nunca rodou `/insights`), o relatório explica como gerar e segue sem a seção.

### 2.1 Totais de uso: `stats-cache.json`

Existe e é citado na documentação como a origem dos totais **[doc]**. Campos **[terceiros]**, a confirmar (Q26):

| Campo | Conteúdo relatado |
| :- | :- |
| `version`, `lastComputedDate` | versão do formato e até que dia foi calculado |
| `totalSessions`, `totalMessages`, `firstSessionDate` | totais desde o primeiro uso |
| `longestSession` | a conversa mais longa |
| `hourCounts` | quantas conversas começaram em cada hora do dia |
| `dailyActivity[]` | por dia: `date`, `messageCount`, `sessionCount`, `toolCallCount` |
| `dailyModelTokens[]` | por dia e por modelo, um número agregado de tokens |
| `modelUsage{}` | por modelo: `inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `webSearchRequests`, `costUSD`, `contextWindow` |

Usos:

1. **Evolução antes do ClaudIn.** Na primeira execução, os dias anteriores ao histórico que ainda existe viram registros diários de origem `claude-stats`, só com as contagens de mensagens, conversas e ferramentas. Sem custo e sem divisão por projeto: o arquivo não tem isso.
2. **"Desde que você começou".** Data do primeiro uso, total de conversas, horário mais usado.
3. **Conferência.** Comparar a contagem de conversas por dia com a medida do ClaudIn e anotar diferença grande em `diagnostics.notes`.

Conferido no Mac no Marco 6: versão 2, campos acima e mais `totalSpeculationTimeSavedMs`; `lastComputedDate` parado em fevereiro, com 20 dias anteriores ao histórico que ainda existe. Leitura em `parse/claude-stats.ts`: campo de tipo errado vale nulo; `hourCounts` só com horas de 0 a 23.

Cuidados: relatam que o arquivo sobrevive à limpeza de 30 dias, mas pode estar desatualizado (`lastComputedDate`) ou ser reconstruído perdendo o passado. Tratar como aproximação, sempre rotulado na tela como "contagem do próprio Claude". Nunca derivar custo de `dailyModelTokens`: não separa tipo de token.

### 2.2 Dados do `/insights`: `usage-data/`

O que a documentação garante **[doc]**: `/insights` gera um relatório em HTML sobre o jeito de trabalhar (projetos, pontos de atrito, sugestões), analisa até 200 conversas, grava em `~/.claude/usage-data/report.html` e em cópias datadas, gasta tokens do plano, não roda em sessão na nuvem e é apagado junto com o resto do histórico.

O que terceiros descrevem **[terceiros]**, a confirmar (Q17 a Q19):

| Arquivo | Conteúdo relatado |
| :- | :- |
| `usage-data/session-meta/<sessão>.json` | números por conversa, calculados sem IA: início, duração, quantidade de mensagens, uso por ferramenta, linguagens, commits e publicações, linhas acrescentadas e removidas, arquivos alterados, interrupções do usuário, tempos de resposta do usuário, erros de ferramenta por categoria, uso de subagente, MCP e web. Também traz o primeiro pedido da conversa, que é **conteúdo** |
| `usage-data/facets/<sessão>.json` | o que a IA do Claude concluiu sobre a conversa, guardado para não recalcular. Campos de **lista fechada**: categorias de objetivo, resultado (alcançado, em parte, não alcançado), utilidade do Claude, tipo de sessão, satisfação, tipos de atrito, principal acerto. Campos de **texto livre**: objetivo, detalhe do atrito, resumo |
| `usage-data/report.html` | o relatório montado, em inglês |

Como o ClaudIn usa, na seção "O que o Claude diz":

1. **Campos de lista fechada**: traduzidos por tabela fixa (`report/messages/`, nos dois idiomas) e mostrados em gráficos: o que você mais pediu, como terminou, onde travou, quanto o Claude ajudou. Valor que não está na tabela aparece como "outro" e é contado em `diagnostics`.
2. **Números do `session-meta`**: servem de conferência e de complemento para os insights próprios (interrupções, erros de ferramenta, linhas escritas) quando o histórico bruto daquela conversa já foi apagado. **Versão 1 (Marco 6): não é lido.** O arquivo traz o primeiro pedido da conversa e o caminho do projeto, e o ClaudIn ainda não usa os números dele; ler só os campos numéricos fica para quando um insight precisar.
3. **Texto livre**: com o consentimento das análises com IA, o Claude do próprio usuário traduz e simplifica esses textos (análise I10 de `12-analises-com-ia.md`). Cada texto é traduzido uma vez. Sem consentimento, o texto livre fica fora, e a seção mostra a data do último relatório do Claude e um botão para abrir o original. O texto traduzido fala do trabalho do usuário e pode citar cliente: some no modo anônimo.
4. **Primeiro pedido da conversa**: nunca é lido daqui. O que o usuário digitou vem do histórico, com os cortes e a limpeza de `12`, seção 4.
5. **Sem dados**: a seção ensina a rodar `/insights` uma vez e explica que gasta um pouco do plano.

O `report.html` não é interpretado: a estrutura pode mudar a qualquer versão.

### 2.3 Limites do plano

`$.session.usage()` devolve o uso da janela de contexto e os limites do plano **[doc]** ([API de mods](https://code.claude.com/docs/en/plugins/mods/api.md)). Forma conferida (Q24, Marco 6): `rateLimits: [{ kind, percentUsed, resetsAt? }]`, com `kind` igual a `five_hour`, `seven_day` ou `spend_limit`. Vem vazio em `claude -p` e fora de assinatura. É o Claude Code que responde; o ClaudIn não fala com a Anthropic.

Uso: bloco "Limite do plano" na seção Gasto (insight A4). Se a chamada falhar ou vier vazia, o bloco some e o item `plan-limits` entra em "não verificado".

Cada leitura fica guardada no registro do dia (percentual usado e hora da leitura), para a seção Evolução mostrar como o limite andou.

### 2.4 Configuração em vigor

`$.settings.read()` devolve as configurações de todas as origens já combinadas; com `{ source }` devolve uma origem (`user`, `project`, `local`, `flag`, `policy`); com `{ key }`, uma chave de primeiro nível (versão 2.1.304 ou mais nova) **[doc]**.

Uso: ler `policy` para saber se há regras impostas por organização (tira o item `managed-settings` de "não verificado") e conferir o modo padrão em vigor. **A fonte principal das regras continua sendo a leitura dos arquivos** (seção 1.5): vale para todos os projetos do período, não só o da sessão aberta, e dá o mesmo número no Claude Code e nos testes.

### 2.5 As telas do Claude e a releitura do ClaudIn

Conferido na documentação em 14/12/2026 ([custos](https://code.claude.com/docs/en/costs), [comandos](https://code.claude.com/docs/en/commands)).

| Tela do Claude | O que mostra | No ClaudIn |
| :- | :- | :- |
| `/usage` (apelidos `/cost` e `/stats`) | custo estimado da sessão; barras de limite do plano; estatísticas de atividade; "o que mais pesa" por skill, subagente, plugin e servidor MCP, com uma dica por linha; tarefas em laço; visão de 24 horas ou 7 dias; tecla `f` que aplica parte das dicas | **recalcula** os mesmos assuntos do histórico (a tela não grava o resultado), em dinheiro e em parcela do custo: A1, A2, A3, A5. Limite do plano por 2.3 |
| `/insights` | relatório em HTML sobre o jeito de trabalhar. Sai em inglês mesmo com outro idioma configurado, segundo pedidos de usuários de 2026; eles constam como fechados e não foi possível confirmar se isso mudou (Q36) | seção "O que o Claude diz" (2.2), com os rótulos traduzidos por tabela e os textos pela IA do usuário |
| `/context` | grade do que ocupa o contexto agora, com sugestões | "peso de partida" de cada conversa nova (G5, N15); a ação manda rodar `/context` para ver a composição |
| `/doctor` (apelido `/checkup`) | checagem da instalação, com correções aplicadas após confirmação | vira passo de ação quando o peso de partida está alto ou há extensão sem uso |
| `/security-review` | revisa as mudanças do ramo atual em busca de falhas | citado em "não verificado": o ClaudIn não olha o código |
| `/permissions` | regras de permitir, perguntar e negar | fonte das métricas de segurança e destino dos passos das ações |

Atenção à armadilha do `/usage`: cada linha de "o que mais pesa" diz a que parcela do uso a dica se aplica, não quanto ela economiza, e as parcelas se sobrepõem (podem somar mais de 100%) **[doc]**. No Teste 2 a tela mostrava 64% ao lado de subagentes e a medição direta deu 7,6%. **O ClaudIn nunca copia número dessa tela.**

---

## 3. Perguntas que a sondagem precisa responder

| # | Pergunta | Decide |
| :- | :- | :- |
| Q1 | Linhas com o mesmo `message.id` trazem o mesmo `usage`? Em quantos casos difere? | regra de deduplicação |
| Q2 | Existe `usage.cache_creation.ephemeral_5m_input_tokens` e `ephemeral_1h_input_tokens`? | precisão do custo |
| Q3 | Onde fica o modo de permissão: campo de linha (em qual tipo) ou linha de controle `permission-mode`? | S1 |
| Q4 | Caminho real dos arquivos de subagente e presença de `isSidechain`. | G3 |
| Q5 | Como a compactação aparece e que campos tem. | G6, P5 |
| Q6 | Com que frequência existe `turn_duration`? | P1, P2 |
| Q7 | Campos de entrada da ferramenta `Bash` (`command`, `run_in_background`, `timeout`) e chaves de `toolUseResult` por ferramenta. | P4, S4 a S6 |
| Q8 | Cada bloco de conteúdo vira linha com `timestamp` próprio? | tempo de modelo |
| Q9 | Existem linhas `assistant` sem `usage` ou com modelo sintético? Quantas? | contagem de chamadas |
| Q10 | O nome do arquivo é igual ao `sessionId`? Conversa retomada duplica `message.id` em outro arquivo? | deduplicação global |
| Q11 | Chaves de `~/.claude.json` que guardam servidores MCP (só nomes de chave). | S7 |
| Q12 | Forma de `installed_plugins.json` (só nomes de chave). | S7 |
| Q13 | Forma da chave `hooks` nos arquivos de configuração. | S7 |
| Q14 | O que é o campo `session-owner` visto no Teste 2. | curiosidade; pode ajudar em S1 |
| Q15 | Nomes de modelo que aparecem em `message.model`. | tabela de preços |
| Q16 | Lista dos nomes de ferramenta mais frequentes (só nomes). | tabela de classificação |
| Q17 | O que existe em `usage-data/`: nomes de pasta e de arquivo, quantidade, datas. | 2.2 |
| Q18 | Chaves e tipos de um `session-meta/*.json`. O nome do arquivo é o identificador da conversa? | A6, N5, N6, N9 |
| Q19 | Chaves e tipos de um `facets/*.json`. Para os campos de lista fechada, os valores distintos. Para texto livre, só tipo e faixa de tamanho. | A6 |
| Q20 | O resultado de ferramenta traz marca de erro? Em que parcela dos resultados? | N9 |
| Q21 | Como aparece uma interrupção do usuário (tecla Esc, parar)? | contagem de interrupções, como complemento de N5 e N6 |
| Q22 | O histórico registra o nível de esforço ou de raciocínio do pedido? Em que campo? | N8 |
| Q23 | Dá para atribuir uma chamada a uma skill, a um plugin ou a um servidor MCP? E para saber que uma chamada foi feita pelo próprio Claude em segundo plano (resumo, título, sugestão, compactação)? | A2, N14 |
| Q24 | Forma de `$.session.usage()`: nomes e tipos dos campos de limite do plano (sessão, semana, por modelo, horário de reinício). | A4 |
| Q25 | `$.settings.read({ source: 'policy' })` nesta máquina: só nomes de chave. | S, "não verificado" |
| Q26 | `stats-cache.json`: chaves, `lastComputedDate`, até onde `dailyActivity` volta, e se sobrevive à limpeza. | Evolução |
| Q27 | Dentro do mod: megabytes por segundo lendo e interpretando a amostra; comportamento de `$.fs.read` no meio de um caractere; se `Date.now`, `getTimezoneOffset` e `TextEncoder` existem; se `/` vale como separador no Windows; se `$.fs.write` cria as pastas que faltam; se há como apagar arquivo; se o abridor de arquivos funciona; quanto tempo o Claude Code leva para carregar o mod com todos os arquivos e com o modelo do relatório embutido; se `claude -p "/claudin-spike"` roda sem gastar tokens. | 02, seções 3, 7, 11 e 12 |
| Q28 | Existe linha de laço ou de tarefa agendada (`/loop`, rotina) identificável no histórico? | A3 |
| Q29 | Em conversa com vários agentes ao mesmo tempo, dá para saber quantos rodavam em paralelo (instantes sobrepostos entre arquivos)? | N13 |
| Q30 | Como separar o que o usuário digitou de tudo o mais que aparece em linha `user` (seção 1.8)? Contagem de cada caso, só com nomes de campo. | etapa de rótulos das análises com IA |
| Q31 | `$.model.complete` com o modelo `haiku`: responde? Em quanto tempo? Devolve `usage`? Aceita `prompt` em blocos com `cache`? O valor `sonnet` é aceito? E funciona em um perfil de teste (`CLAUDE_CONFIG_DIR` próprio) depois que o dono faz login nele? **Com um texto inventado, nunca com histórico real, e só com a decisão D19.** | `12`, seções 2 e 13.1 |
| Q32 | Quanto uma chamada pesa no limite do plano: ler `$.session.usage()` antes e depois de cinco chamadas com texto inventado. | medidor e aviso ao usuário |
| Q33 | As chamadas que o mod faz ao modelo aparecem no histórico da conversa (arquivo `.jsonl`)? | evitar contar o gasto duas vezes |
| Q34 | Painel aberto por comando: aparece em terminal estreito, no app e no VS Code? Botões respondem à tecla e ao clique? Um campo de texto recebe uma colagem? O que é digitado no campo fica fora do arquivo da conversa (testar com um texto inventado e procurar por ele)? | consentimento, ajustes, chave da licença |
| Q35 | Uma página aberta do disco consegue se recarregar sozinha com a política de isolamento do relatório? | blocos "analisando" |
| Q36 | Com `/config language=portuguese`, o `/insights` passa a escrever em português? Teste de dois minutos, feito pelo dono. | se sim, a tradução (I10) só é necessária para textos antigos |

---

## 4. Projetos e worktrees

A unidade "projeto" do relatório é o repositório, não a pasta de trabalho da conversa. Motivo: orquestradores que rodam vários agentes criam um worktree por agente do mesmo repositório; agrupar por pasta de trabalho espalharia um projeto em dezenas de "projetos".

Regra (`io/git.ts` para as chamadas, `store/projects.ts` para a lógica):

1. Juntar as pastas de trabalho distintas de todas as conversas dos períodos.
2. Para cada pasta que ainda existe, perguntar ao git qual é o diretório comum do repositório (`git -C <pasta> rev-parse --git-common-dir`) e usar a pasta que contém esse diretório como identidade do projeto. Worktrees do mesmo repositório caem no mesmo projeto.
3. Pasta que não existe mais ou que não é repositório: o projeto é a própria pasta.
4. Nome exibido: o que estiver em `projects.json` (o usuário pode renomear editando o arquivo; o relatório explica como); senão, o último segmento do caminho. No modo anônimo: "projeto 1", "projeto 2", por ordem de custo.
5. `projectId`: `projectIdOf` (8 caracteres do hash curto do caminho da identidade, igual ao escopo do `docs/13`). A identidade usa o caminho real que o git devolve; a pasta da sessão escrita com atalho (`/var` → `/private/var` no macOS) também entra no escopo (Marco 5). É o que vai nos registros diários. O caminho completo fica só em `projects.json`.
6. Rodar `git` sempre com tempo limite curto (5 s) e sem nenhuma operação de rede (`fetch`, `pull`, `push` e `ls-remote` são proibidos).

O que é lido por projeto, sem depender do histórico: entregas e retrabalho pelo `git log`, segredos em arquivos versionados e arquivos `.env` versionados. Detalhes em `04-metricas.md`.

---

## 5. Sondagem

É a primeira tarefa de código do projeto (Marco 0). Tem duas partes.

**a) `probe`, pelo substituto em Node** (`npm run probe` em `dev/`). Responde Q1 a Q23, Q26 e Q28 a Q30 sem mostrar conteúdo. Saída: `docs/formato-observado/claude-code.md`, que pode ir para o repositório. Regras rígidas:

1. **Só nomes, tipos e contagens.** Para cada tipo de linha: quantas linhas, conjunto de chaves de primeiro nível, e para chaves aninhadas relevantes (`message`, `message.usage`, `usage.cache_creation`, `toolUseResult`), o conjunto de chaves.
2. **Valores só de campos de lista fechada.** É permitido listar os valores distintos destes campos: `type`, `subtype`, `permissionMode`, `message.model`, `version`, `stop_reason`, `service_tier`, `speed`, `userType`, `isSidechain`, nomes de ferramenta (`message.content[].name`), tipos de bloco de conteúdo e os campos de lista fechada dos facets. Para qualquer outro campo de texto, só o tipo e faixas de tamanho.
3. **Nada de `~/.claude.json`, `.mcp.json` ou configuração além de nomes de chave.**
4. **Amostra limitada.** Os 20 arquivos de conversa mais recentes, mais os da janela do Teste 2; até 20 arquivos de `session-meta` e de `facets`.
5. **Respostas diretas.** O arquivo termina com a tabela de perguntas respondida com números.

**b) Mod de teste** (`dev/spike/`). Um mod mínimo, fora do plugin final, com um comando `/claudin-spike` que responde Q24, Q25, Q27 e Q31 a Q35 e grava o resultado em `docs/formato-observado/mod.md`: só números, nomes de chave e sim ou não. A Q36 é respondida pelo dono, olhando o relatório dele. Ele também prova o desenho de `02-arquitetura.md`, seção 3: vários arquivos `.ts`, `$` passado a função importada, e a saída de `claude plugin validate`.

Antes de salvar qualquer um dos dois arquivos, leia o que foi gerado e confirme que não há nome de cliente, trecho de conversa, caminho que identifique cliente ou qualquer valor de segredo. Caminhos de pasta de projeto devem ser trocados por `<projeto-1>`, `<projeto-2>`.

---

## 6. Retenção e amostra congelada

Os números de aceite do Teste 2 vêm de conversas de 07/12 a 13/12/2026. Com a retenção padrão de 30 dias, esses arquivos começam a ser apagados por volta de **06/01/2027**.

Para o aceite continuar reproduzível:

1. Peça autorização ao dono do produto (decisão D4). A amostra contém conversas de trabalho, inclusive de projeto de cliente.
2. Com a autorização, copie os arquivos de conversa e de subagente modificados desde 07/12/2026 para `~/.claudin-dev/amostras/teste2/`, preservando a estrutura `projects/…`. Essa pasta fica **fora** do repositório.
3. O aceite roda com `--home` apontando para uma pasta que tenha `.claude/projects` ligado à amostra.
4. A amostra nunca é copiada para o repositório, nunca é anexada a nada e nunca sai da máquina. Quando o produto for aceito, apague a amostra e registre em `PROGRESSO.md`.

Se a autorização não vier, rode o aceite direto sobre `~/.claude` antes de 06/01/2027 e guarde só o `ReportBundle` resultante.

---

## 7. O que não é fonte

- **Outras IAs** (Codex, Gemini, Cursor e demais): não são lidas nem detectadas. Ficam em `11-ideias-para-depois.md`.
- **Uso fora desta máquina** (chat, celular, outro computador, sessão na nuvem): não deixa histórico aqui. O relatório diz isso em "não verificado".
- **A fatura real**: o ClaudIn não sabe quanto o usuário paga. Mostra custo equivalente a preço de tabela e o limite do plano, quando disponível.
- **A rede**: nenhuma fonte de dados vem da internet. A tabela de preços vai embutida e datada.
