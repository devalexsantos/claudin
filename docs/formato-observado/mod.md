# Formato observado: o mod dentro do Claude Code

Prova do Marco 0, feita em 14/12/2026 com o mod de teste `dev/spike/` (`claudin-spike`), carregado só com `--plugin-dir`. Claude Code 2.1.346, Linux (Ubuntu, kernel 6.8), máquina sem tela (sem `DISPLAY`, sem navegador). Nada foi instalado no perfil do dono e a configuração do Claude não foi alterada. Tudo o que o mod gravou ficou em `~/.claudin/spike/`.

Legenda: **provado** (rodou nesta máquina), **não provado aqui** (depende de tela ou do dono; roteiro na seção 9), **divergência** (a máquina contradiz os documentos; correção registrada em `PROGRESSO.md`).

## 1. Carga e validação

| Item | Resultado |
| :- | :- |
| Vários arquivos `.ts` com `import` relativo | **provado**. 12 arquivos, três níveis de pasta. |
| `export function f($)` em outro arquivo, e `f` repassando `$` a uma terceira, em outro arquivo | **provado**. A validação aceita e mostra a cadeia: `$.fs.read (via readBench, listHistory, …)`. |
| `claude plugin validate` lista ganchos e chamadas | **provado**. As notas trazem `hooks:`, `calls:`, `env reads:` e `env writes:` por arquivo de módulo. `--json` dá a mesma coisa em `contents[].notes`. |
| Extensão no `import` | **divergência**. A validação checa tipos com a configuração dela, não com o `tsconfig.json` do plugin, e acusa TS5097 em todo `import './x.ts'`. Sem extensão (`'./x'`), não há aviso e o módulo carrega. Com `.js` também carrega. Adotado: **import relativo sem extensão**. |
| `$.model.fork` aparecendo em `calls:` | **divergência**. Quando o pedido a `$.model.complete` é uma variável (montada antes, passada a um ajudante), a validação lista `$.model.fork` entre as chamadas. Com o objeto literal escrito dentro de `$.model.complete({ … })`, a lista mostra só `$.model.complete`. Vira regra de `io/model.ts` e é conferido pela lista permitida. |
| Tipo do parâmetro `on` | Sem `import type { On } from 'claude-code'`, a validação acusa TS7006. Com ele, zero avisos de tipo. |
| `--strict` | Com o tipo de `on` e sem extensão no `import`, `claude plugin validate --strict` passa (sobram avisos do diretório de plugins: README, LICENSE, ícone, que são do Marco 12). |
| Declarações de tipo | Só são gravadas em `.claude-plugin/types/` em sessão interativa com `--plugin-dir`. Essa sessão parou na pergunta de confiança da pasta, que **não foi aceita** (aceitar grava configuração). Usada, enquanto isso, a declaração pública (`mods/types/claude-code.d.ts` do repositório do Claude Code), copiada para `.claude-plugin/types/claude-code/index.d.ts`, que está no `.gitignore`. O teste de compilação `dev/test/guards/host-compat.ts` prova que o `$` dela serve onde se pede `Host`. **Refazer com a declaração gravada pela máquina** quando o dono abrir a sessão interativa. |
| `setTimeout` | **divergência** pequena: existe dentro do mod (é uma função). A regra continua: não usar; usar `$.clock.after`. |

## 2. Teste do mod (`claude plugin test`)

**provado**. Quatro testes no mod de teste e dois no esqueleto do produto, todos com resultado positivo.

- Substitutos usados: `on('fs.read' | 'fs.write' | 'process.run' | 'model.complete' | 'session.usage' | 'command.register', …)` devolvendo `{ value }`; `mock.clock`; `mock.env`.
- `$.session.start(...)` no teste precisa de alguém que responda `session.start` por baixo: `on('session.start', ($, e) => ({ cwd: e.cwd }))`. Sem isso, o teste falha com "no implementation for session.start".
- `$.command.run({ command, args })` exige `origin` e `presentation` no tipo. No teste, passa com `as never`.

## 3. Comando e conversa

| Item | Resultado |
| :- | :- |
| `/claudin-spike` com `isTextDisplayOnly: true` | **provado**. |
| `claude -p "/claudin-spike" --plugin-dir ./dev/spike` | **provado**: cerca de 2,9 s, **zero tokens**. O `.jsonl` da sessão tem 0 linhas `assistant`, 0 linhas com `usage`, e `cost-state.totalCostUSD` = 0. |
| O texto devolvido entra no contexto da IA? | **Não**. Ele fica só numa linha `system` / `local_command` com `isDisplayOnly: true`. As linhas `user` da sessão são `isMeta` ou marcas de comando. |
| Linhas que a sessão do comando grava | `session-owner`, `derived-from`, `api-request-route` (`provider`, `credential`), `queue-operation`, `data-flow-records`, `last-prompt`, `cost-state`. Campos novos na linha `user`: `rowSource`, `promptId`, `sentAtMs`, `dataFlowOn`, `entrypoint`. |
| `/claudin` do esqueleto | `claude -p "/claudin" --plugin-dir ./plugins/claudin` com `CLAUDIN_HOME` de teste responde "claudin: em construção…" e sai com 0. |

## 4. Ambiente dentro do mod (Q27)

| Item | Resultado |
| :- | :- |
| `Date.now` | existe; igual a `$.clock.now()` (diferença 0). |
| `getTimezoneOffset` | existe; deu 0. A máquina está em UTC, e `Intl` também diz UTC. **O fuso da pessoa não pode ser deduzido só daqui numa máquina em UTC**: ver `docs/02`, fuso. |
| `TextEncoder`, `TextDecoder`, `crypto.subtle`, `Uint8Array.fromBase64`, `atob` | existem. |
| `HOME` | definido. `OS` ausente (Linux). `uname -s` por `$.process.run` devolve `Linux`. |
| `/` como separador no Windows | **não provado** (máquina Linux). |

## 5. Arquivos (`$.fs`)

| Item | Resultado |
| :- | :- |
| `$.fs.write` cria as pastas que faltam | **sim**. |
| `$.fs.read` com faixa que corta um caractere | devolve U+FFFD na borda cortada (os dois lados testados). Não dá erro. |
| Leitura depois do fim | devolve `""`. |
| `length` acima de 4 MiB (4194304) | recusado ("host check"). As partes de leitura têm, no máximo, 4 MiB. |
| `{ as: 'bytes' }` | devolve `{ base64 }`. Junto com `Uint8Array.fromBase64` e `TextDecoder`, permite retomar no último fim de linha **em bytes**, sem a ambiguidade do U+FFFD. |
| `kind` em `$.fs.list` e `$.fs.stat` | `'file'`, `'dir'` ou `'other'`. **Não é `'directory'`**. |
| `$.fs.stat` | `{ isLink, kind, mtimeMs, size, version }`; `version` pode faltar. |
| Apagar e renomear | existem `$.fs.remove` (arquivo e pasta vazia) e `$.fs.rename` (substitui o destino, cria as pastas). **Fora da lista permitida atual**; a inclusão é decisão do dono (seção 7). |

## 6. Velocidade de leitura

Histórico desta máquina: 132 arquivos de conversa e de subagente, 1429 MB, o maior com 172,6 MB, 43 acima de 4 MiB, 22 pastas de projeto. Janela do Teste 2 (arquivos alterados desde 07/12/2026, 03:00 UTC): cerca de 732 MB.

| Modo | Tempo total | Tempo do mod | MB/s (total) | MB/s (mod) |
| :- | :- | :- | :- | :- |
| bytes (base64, `fromBase64`, `TextDecoder`, retomada exata) | 5,6 s | 2,9 s | 131 | 250 |
| texto (só vazão) | 3,8 s | 1,7 s | 192 | 438 |

61,6 mil linhas interpretadas com `JSON.parse`, 0 inválidas, 10.730 linhas `assistant` com `usage`, linha mais longa com cerca de 2,65 milhões de caracteres. **A primeira leitura da janela cabe em um gancho, muito abaixo de 40 s.** O desenho em etapas de `docs/02` continua valendo para máquinas mais lentas, mas deixa de ser necessário aqui.

## 7. Recarga da página (Q35)

Teste em `dev/spike/reload/q35.ts`, com Chromium sem tela (Playwright, cópia local já existente), página aberta do disco com a política de isolamento do relatório (CSP com `sha256` dos dois scripts, sem rede).

| Item | Resultado |
| :- | :- |
| A página se recarrega sozinha e vê o arquivo regravado | **provado**. 0 pedidos de rede, 0 violações de política. |
| Script do corpo rodando antes do fim do arquivo | **divergência**: um script no fim do `<body>` roda antes de o leitor chegar ao comentário de fim, e a página se achava incompleta para sempre. Correção: o script principal roda em `DOMContentLoaded` e confere que `document.lastChild` é o comentário `CLAUDIN_END`. |
| Arquivo lido pela metade (corte em 50%, 85% e 99,9%) | **se recupera**, com um script de guarda no `<head>`: ele marca uma recarga em 1 s, e o script principal a desfaz quando o arquivo está inteiro. |
| Corte em 15% (antes do script de guarda) | **fica parado**. Nenhum script chegou. |
| Saída recomendada | Gravar num arquivo ao lado e trocar com `$.fs.rename`, que é atômico: a página nunca vê arquivo pela metade. Precisa da decisão do dono sobre a lista permitida. Sem ela: guarda no `<head>` o mais cedo possível, mais o botão "atualizar". |

## 8. Abertura no navegador, módulo grande e modelo

| Item | Resultado |
| :- | :- |
| Módulo com 250 KB de texto embutido | **sem custo mensurável** na abertura. 15 rodadas intercaladas: p25 de 1,684 s contra 1,696 s, e mínimo de 1,661 s contra 1,652 s. |
| Abridor de arquivos (`xdg-open` por `$.process.run`) | O mod consegue chamar. Nesta máquina sai com 3 (`www-browser` não encontrado), porque não há tela. **Não provado aqui que o navegador abre.** Em qualquer caso, o produto mostra o caminho do relatório quando o abridor falha. |
| `$.session.usage()` em `claude -p` | `rateLimits: []` antes e depois das chamadas ao modelo; `cost.usd` presente. **A Q32 precisa de sessão interativa.** |
| `$.settings.read({ source: 'policy' })` (Q25) | `[]`, sem chaves. Configuração do usuário e a combinada: `autoMode`, `permissions`, `skipAutoPermissionPrompt`, `skipWorkflowUsageWarning`, `tui`, `voice`, `voiceEnabled` (só nomes). |

**Modelo (D19).** 5 chamadas, só com texto inventado na hora (frases sobre girassóis e um marcador `CLDPROVA7731`).

| Chamada | Modelo devolvido | Tempo | `usage` |
| :- | :- | :- | :- |
| `haiku`, texto | `claude-haiku-5-5` | 1376 ms | entrada 38, saída 76 (o haiku pensa por padrão) |
| `haiku`, blocos com `cache`, 1ª | `claude-haiku-5-5` | 1714 ms | criação de cache 19.713 |
| `haiku`, blocos com `cache`, 2ª | `claude-haiku-5-5` | 2095 ms | leitura de cache 19.713 |
| `sonnet`, texto | `claude-sonnet-5-5` | 1328 ms | saída 7 |
| `haiku`, `schema` e `effort: 'low'` | `claude-haiku-5-5` | — | `isSchemaApplied: true`, saída 17 |

Todas responderam, e todas certas. Custo das cinco (`cost-state.modelCallCostUSD`): **US$ 0,002948**.

**Q33.** As chamadas **não aparecem** no `.jsonl` da conversa: 0 linhas com o marcador, 0 linhas com `usage`. Elas ficam em `<sessao>/subagents/model-calls/calls.jsonl.record`, em linhas `attachment` do tipo `model_call`, com `source: 'complete'`, o nome do plugin, `sent.model` e `came.usage`, `requestId` e `stop_reason`. **O texto do pedido não é gravado** (0 marcadores no arquivo). Conclusão: o leitor tem de ler esse arquivo para somar o gasto das análises e separá-lo no medidor, e não há risco de contar duas vezes.

## 9. O que falta, e depende do dono

Roteiro para uma sessão interativa, `claude --plugin-dir ./dev/spike`, em que **o dono** aceita a pergunta de confiança da pasta:

1. `/claudin-spike pane` no terminal estreito, no app e no VS Code: o painel aparece? `S` e `N` respondem à tecla e ao clique? `F` fecha?
2. No campo do painel, colar `ZEBRA-CANARIO-7781` e apertar Enter. Depois, a sessão de construção conta, sem mostrar mais nada, quantas vezes o marcador aparece no `.jsonl` da conversa (Q34).
   **Feito em 14/12/2026 no Herdr (terminal, 212 colunas).** Sem `autoFocus`, o teclado fica na caixa do Claude. Com `Select` e `Input` marcados `autoFocus`, a lista anda com as setas e escolhe com Enter, e o campo recebe a colagem; a máscara `***` é feita pelo mod (o `Input` não tem modo de senha). O marcador: 0 vezes no `.jsonl` da conversa e 0 no `~/.claude/history.jsonl`. Falta: terminal estreito, app, VS Code e clique.
3. Q31 e Q32 juntas, para caber no teto da D19 (5 chamadas feitas, 5 restantes): num perfil de teste (`CLAUDE_CONFIG_DIR=<pasta nova> claude --plugin-dir ./dev/spike`), o dono faz login e roda `/claudin-spike usage`, depois `/claudin-spike model --d19` (5 chamadas com texto inventado), depois `/claudin-spike usage` de novo. Se o perfil de teste não der, o mesmo no perfil normal responde só a Q32.
   **Feito em 14/12/2026 no perfil de teste `~/claudin-perfil-teste`.** Login funcionou; as 5 chamadas responderam certo (1,0 a 2,0 s; cache criado e lido; `schema` aplicado; `sonnet` aceito). `rateLimits`: `five_hour` 2% e `seven_day` 35%, iguais antes e depois, com `resetsAt`. Teto da D19 no Marco 0 esgotado (10 de 10).
4. O orquestrador que o dono usa: o mod carrega nele? **Herdr: sim (14/12/2026).**
5. `/config language=portuguese` e `/insights` (Q36, dois minutos). **Feito em 14/12/2026: com o idioma em português do Brasil, o relatório sai inteiro em inglês.**
6. Onde o dono usa o Claude Code e se lá há navegador: esta máquina não tem. **Mac: sim, o `open` abriu a página (14/12/2026).**
