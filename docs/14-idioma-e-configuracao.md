# 14 · Comandos em inglês, idioma e configuração

> Decisão do dono em 14/12/2026, depois do Marco 3.5 (decisão 27 de `plan.md`). **Implementado no Marco 3.6**, menos o que é do M8 em diante (seção 4). **Este documento vale sobre os outros** onde eles falarem de nome de comando, de idioma ou de ajustes. Marco: **M3.6**.

## 1. A mudança

1. **Os comandos são em inglês, para todo mundo.** O idioma escolhido não muda os comandos. Como o produto ainda não foi lançado, os nomes em português saem sem apelido.
2. **O ClaudIn fala inglês ou português do Brasil**, à escolha da pessoa. O idioma vale para **tudo que ela lê**: o resumo no terminal, os avisos, os painéis, a página do relatório e os textos que a IA escreve.
3. **A primeira execução abre a configuração inicial** com o idioma já sugerido. A pessoa confirma com Enter ou troca.
4. **`/claudin config`** abre o painel de ajustes: idioma, análises com IA, abrir a página sozinho, escopo padrão e período padrão.
5. **`$.fs.rename` e `$.fs.remove` entram na lista permitida**, só para caminhos dentro de `~/.claudin/` (decisão D28 do dono).

## 2. Respostas do dono

| Pergunta | Resposta |
| :- | :- |
| O idioma vale para quê? | Para tudo que a pessoa lê: terminal, painéis, relatório e análises com IA |
| Como é a primeira vez? | O painel pergunta, já com o idioma do Claude da pessoa marcado |
| O que entra no `/claudin config`? | Idioma, análises com IA (ligar, desligar e faixa), abrir a página sozinho, escopo padrão, período padrão |
| Quando? | Num marco novo, M3.6, antes do M4 |
| Apagar e renomear em `~/.claudin/`? | Liberar os dois |

## 3. Regras

### 3.1 Comandos

| Comando | Faz | Antes |
| :- | :- | :- |
| `/claudin` | relatório do projeto da pasta da sessão (ou do escopo padrão, se a pessoa mudou) | igual |
| `/claudin global` | todos os projetos juntos | igual, sem `tudo`, `todos` |
| `/claudin project` | o projeto da pasta, mesmo com o escopo padrão em `global` | novo |
| `/claudin period YYYY-MM-DD YYYY-MM-DD` | acrescenta um período personalizado | `periodo` |
| `/claudin anon` | relatório com "projeto 1", "projeto 2" no lugar dos nomes | `anonimo` |
| `/claudin done <n>` | registra que a ação n foi aplicada hoje | `feito` |
| `/claudin config` | painel de ajustes (seção 3.4) | `ajustar` |
| `/claudin activate [key]` | painel para colar a chave da licença, ou a chave direto | `ativar` |
| `/claudin deactivate` | libera a ativação desta máquina | `desativar` |
| `/claudin license` | estado da licença | `licenca` |
| `/claudin hide <code>` | esconde um achado das análises com IA | `ocultar` |
| `/claudin ai on`, `ai off`, `ai delete` | liga as análises com IA (vale como consentimento); desliga; apaga o que a IA escreveu e desliga | `ia ligar`, `ia desligar`, `ia apagar` |
| `/claudin ai on <I1…I10>`, `ai off <I1…I10>` | liga ou desliga um tipo de análise | `ligar`, `desligar` |
| `/claudin help` | lista os comandos, no idioma da pessoa | `ajuda` |

- Palavra desconhecida: mostra a ajuda, no idioma da pessoa. Não tenta adivinhar.
- Os comandos aceitam maiúsculas e minúsculas (`Global` = `global`).
- A dica do comando (`argumentHint`) é em inglês e não muda com o idioma: `[global|project] [period YYYY-MM-DD YYYY-MM-DD] | config | help`.
- A descrição do comando (`description`) é registrada no idioma salvo; antes da primeira configuração, em inglês.

### 3.2 Idiomas

- Códigos: `en` e `pt-BR`. Outro idioma depois é só um catálogo novo.
- **Sugestão na primeira vez:** a chave `language` da configuração do Claude da pessoa (`$.settings.read()`, já na lista permitida). Se o texto tiver "portug" ou começar com `pt`, sugere `pt-BR`; qualquer outro valor, ou nenhum, sugere `en`. Só essa chave é olhada, e o valor não é guardado nem mostrado.
- **Antes de haver configuração** (por exemplo, em `claude -p`, sem painel), vale a sugestão, sem gravar nada.
- **Catálogos:** `src/report/messages/en.ts` e `src/report/messages/pt-BR.ts`, com as **mesmas chaves**. Um teste falha se faltar chave em um deles, se sobrar, ou se os marcadores (`{calls}`, `{from}`…) forem diferentes.
- **Regras de escrita:** as de `docs/05`, seção 1, valem nos dois idiomas: sem jargão (nada de "token", "cache", "commit" na tela), frases curtas, nunca dizer que algo está seguro, nunca dizer por quê. O glossário de `docs/05` ganha a coluna em inglês.
- **Números e datas** seguem o idioma: `1,234.5` e `12/14/2026` em `en`; `1.234,5` e `14/12/2026` em `pt-BR`. A moeda continua dólar (D13).
- **Relatório HTML:** o pacote leva `locale`; a página usa só o catálogo daquele idioma, embutido no momento de gerar. A página continua sem pedido de rede.
- **IA:** as instruções de `src/ai/prompts/` dizem em que idioma escrever (`{language}` no pedido) e mudar isso sobe `labelVersion`. Os rótulos do `/insights` traduzidos por tabela existem nos dois idiomas. Em inglês, os textos livres do `/insights` não precisam de tradução (I10 só traduz quando o idioma é `pt-BR`).
- **Trocar de idioma** não apaga nada; as análises com IA já gravadas ficam no idioma em que foram feitas até a próxima geração. O relatório seguinte já sai no idioma novo.

### 3.3 Configuração inicial

> **Decisão D37 (15/12/2026):** sem licença, a configuração inicial vira o primeiro passo do painel de ativação: idioma e, em seguida, a chave (`docs/10`, seção 2). Com a licença já ativa e o idioma ainda não escolhido, vale o que está abaixo.

Na primeira execução **interativa** do `/claudin`, antes de ler o histórico:

1. Painel com a lista de idiomas, a sugestão marcada (setas e Enter, o desenho conferido no Marco 0). O comando responde na hora ("Escolha o idioma do ClaudIn no painel…") e nada do histórico é lido antes da escolha. Escolhido o idioma, o painel fecha e o relatório pedido é gerado, com o aviso de pronto. Esc ou fechar: nada é gravado e nenhum relatório sai; o próximo `/claudin` pergunta de novo. Se o painel não abrir, segue com a sugestão, sem gravar, e o resumo começa avisando como mudar.
2. Depois do idioma, o painel de consentimento das análises com IA (`docs/12`), já no idioma escolhido.
3. Grava `~/.claudin/settings.json` e segue para o relatório.

Em `claude -p` (sem painel), não pergunta: usa a sugestão e as análises com IA ficam desligadas.

### 3.4 `/claudin config`

Painel com uma lista; cada linha mostra o valor atual e Enter abre as opções daquela linha.

| Ajuste | Opções | Padrão |
| :- | :- | :- |
| Idioma | English, Português (Brasil) | a sugestão da seção 3.2 |
| Análises com IA | ligadas, desligadas | desligadas até o consentimento |
| Faixa das análises com IA | rápida, equilibrada (mais cara) | rápida (D7) |
| Abrir a página sozinho | sim, não (só mostra o caminho) | sim |
| Escopo padrão do `/claudin` | este projeto, todos os projetos | este projeto (D26) |
| Período que a página abre primeiro | 7 dias, 30 dias | 7 dias |

- Ligar as análises com IA aqui **é** o consentimento: o painel mostra o mesmo texto do consentimento de `docs/12` antes de gravar.
- Tudo mora em `~/.claudin/settings.json`, com `schemaVersion`. Valor desconhecido ou arquivo ilegível vira o padrão, sem erro.
- Em `claude -p`, `/claudin config` mostra os valores atuais e explica que os ajustes se fazem numa sessão normal do Claude.

### 3.5 Apagar e renomear

- `$.fs.rename` e `$.fs.remove` entram na lista permitida (`dev/mod-allowlist.json` e `docs/06`, seção 6) e só são chamados por **um** arquivo de `src/io/`, com uma guarda que recusa qualquer caminho fora de `~/.claudin/` (ou de `CLAUDIN_HOME`) e qualquer caminho com `..`. Teste da guarda obrigatório, inclusive com `~/.claude/`.
- Usos: gravar `report.html`, `last.json`, `settings.json` e os arquivos de `ai/` em `<nome>.tmp` e renomear (troca de uma vez só); apagar entradas do cache de arquivos que sumiram do histórico; `/claudin ai delete` apaga os arquivos de `ai/` (menos `usage.json`).

## 4. Impacto nos marcos

| Marco | Muda |
| :- | :- |
| **M3.6 (novo)** | tudo deste documento que não depende de IA nem de licença: comandos em inglês, os dois catálogos, números e datas por idioma, configuração inicial (só o idioma; o consentimento entra no M8), `/claudin config` com os ajustes que já existem, `settings.json`, apagar e renomear com a guarda, troca atômica dos arquivos |
| M4 a M7 | toda frase nova nasce nos dois catálogos |
| M8 | consentimento no fluxo da configuração inicial; ajustes de IA no `/claudin config`; instruções com `{language}`; a avaliação sintética cobre os dois idiomas dentro das 60 chamadas da D19 (proposta: 40 em `pt-BR` e 20 em `en`) |
| M9 e M10 | a página nos dois idiomas; o teste visual roda nos dois |
| M11 | `activate`, `deactivate` e `license` nos dois idiomas |
| M12 | README em inglês e em português; a página de venda é do dono |

## 5. O que é do dono

- Revisar o texto em inglês dos catálogos, como revisa o português (conferência do M3.6 e do M10).
