# 13 · Escopo por projeto

> Implementado no Marco 3.5 (14/12/2026): `model/scope.ts`, `io/project-root.ts`, argumento `global`, arquivos em `projects/<id>/`. As seções 3.2 (o que é só do global), 3.4 (registro diário e análises por escopo) e 3.5 entram nos marcos que criam essas partes.

Decisão do dono em 14/12/2026, depois do Marco 3. **Este documento vale sobre os outros** onde eles falarem de "tudo" ou de "projeto" como filtro. Cada marco, ao ler os documentos dele, aplica o que está aqui e corrige o documento que tocar.

## 1. A mudança

Antes: o `/claudin` media todas as conversas da máquina, e projeto era um filtro do relatório (M9, M10) e uma nota a mais (N7).

Agora: **o `/claudin` é sobre o projeto em que a pessoa está.** Rodado dentro de um projeto, mostra como **aquele projeto** gasta, onde ele fica lento ou se repete e como está a segurança ao desenvolver nele, com dicas e ações para ele. A visão de tudo continua existindo, mas só quando a pessoa pede.

A experiência que o dono quer: abrir o Claude no projeto, rodar `/claudin` e ver aquele projeto.

"Segurança" continua sendo a do jeito de trabalhar com a IA (o que ela fez sem perguntar, publicações, arquivos sensíveis, segredos no histórico), não a segurança da aplicação.

## 2. As respostas do dono

| Pergunta | Resposta |
| :- | :- |
| Como escolher entre projeto e tudo | **Projeto por padrão.** `/claudin` mostra o projeto da pasta da sessão; `/claudin global` mostra tudo |
| O que é "o projeto" | **O repositório inteiro**: a raiz do git e tudo abaixo dela, inclusive subpastas e as cópias de trabalho (worktrees) do mesmo repositório. Sem git: a pasta da sessão e as subpastas |
| Fora de um projeto, ou projeto sem conversas | **Só avisar**: diz que não achou conversas deste projeto e ensina `/claudin global`. Não lê nem grava nada além do necessário para saber isso |
| O que é da máquina inteira | **Só no global**: regras de permissão do usuário, extensões instaladas pelo usuário, ganchos do usuário, limite do plano, dados do `/insights` e do `/stats`. O relatório do projeto mostra só o que é do projeto |

## 3. Regras

### 3.1 Qual é o projeto

1. Pasta da sessão: `$.session.cwd()` na hora do comando (chamada nova na lista permitida, só leitura).
2. Raiz: `git rev-parse --show-toplevel` nessa pasta. Cópias de trabalho: `git worktree list --porcelain` (só os caminhos). Sem git, ou se o `git` falhar: a própria pasta.
3. Uma conversa é do projeto quando a pasta predominante dela (`Session.projectPath`) é a raiz, uma subpasta da raiz, ou uma cópia de trabalho do mesmo repositório e suas subpastas.
4. A pasta pessoal do usuário (`~`) e a raiz do disco nunca são projeto: o comando avisa e ensina `/claudin global`.
5. O identificador do projeto no relatório, no pacote e no nome da pasta em `~/.claudin/projects/` é o hash curto da raiz (`projectIdOf`). O caminho nunca vai para o relatório nem para o pacote. O cache interno de leitura guarda a pasta de cada conversa (`cwdCounts`, `docs/02`), como já guardava antes: é o que liga a conversa ao projeto.
6. Nome mostrado: o nome da pasta da raiz, no topo do relatório e no resumo (**confirmado pelo dono em 14/12/2026**). Nunca o caminho. No modo anônimo, "este projeto".

### 3.2 O que entra no relatório do projeto

| Pilar | Do projeto | Só no global |
| :- | :- | :- |
| Gasto | G1 a G8, A1, N1 a N4, N8, N15 a N17, só com as conversas do projeto | A4 (limite do plano), A5 (`stats-cache.json`), A6 (`/insights`), comparação entre projetos |
| Ritmo | P1 a P7, N5, N6, N9, N10, N13 (paralelo entre conversas do mesmo projeto) | — |
| Segurança | S1 (modo das conversas do projeto), S2 e S7 **só as regras e extensões do próprio projeto** (`.claude/settings.json` e `.mcp.json` do repositório), S4 a S6, S8 (segredos no histórico das conversas do projeto), S9, N11, N12 | regras, extensões e ganchos do usuário (`~/.claude/`), S3 (travas do usuário) |
| Análises com IA | o catálogo roda só sobre o que foi digitado nas conversas do projeto | I10 (textos do `/insights`) |

Peso de partida (G5, N15) continua por conversa do projeto, mesmo que parte do peso venha de configuração do usuário: o número é medido, não atribuído.

### 3.3 Global

`/claudin global` é o relatório de hoje: todas as conversas, mais o que é só do global. Mostra também a divisão por projeto (identificador e, na tela, o nome da pasta).

### 3.4 Arquivos em `~/.claudin/`

- Projeto: `~/.claudin/projects/<id>/report.html` e `last.json`.
- Global: `~/.claudin/report.html` e `last.json`, como hoje.
- Cache de leitura: **um só**, compartilhado. A leitura do histórico é a mesma; muda só o filtro depois.
- Registro diário (M7): uma linha por dia **por projeto** e uma global, para a Evolução funcionar nos dois.
- Análises com IA (`~/.claudin/ai/`): separadas por escopo, para o "não gerar de novo" valer por projeto.

### 3.5 Amostra mínima

Um projeto tem menos dados que a máquina inteira, e vai cair mais vezes em "sem dado suficiente". As amostras mínimas de `docs/04` ficam como estão; a tela do projeto precisa de um estado vazio caprichado ("ainda pouco uso neste projeto") e mostra o que houver.

## 4. Aceite

O Teste 2 tem os números por conversa: "projeto A" (230 chamadas, 37,93 mi de tokens, contexto máximo 290 mil) e "projeto B" (107 chamadas, 16,65 mi, 270 mil). O aceite agrupa por projeto e confere que existem projetos com esses números, sem nomes: `projeto-1` e `projeto-2`. **Resultado no Mac (14/12/2026):** a conversa de medição é do mesmo repositório do projeto A: projeto-1 = 234 chamadas e 38,18 mi (37,93 + 0,25); projeto-2 = 107 e 16,65 mi.

## 5. Impacto no plano

- Novo marco **M3.5 · Escopo por projeto**, antes do M4 (`plan.md`, seção 6).
- M4 e M5 medem segurança e projeto já no escopo do projeto; o que é do usuário vai para o global.
- M6 (o que o próprio Claude calcula) passa a ser quase todo do global.
- M7: a nota do relatório do projeto **é** a nota do projeto (N7 deixa de ser um extra).
- M8: as análises rodam por escopo.
- M9 e M10: o relatório abre no projeto; o seletor de projeto vira a troca entre "este projeto" e "global" (por comando, não por página: cada escopo tem a sua página).
- Textos: frases e ações falam "neste projeto" (`docs/05`).
