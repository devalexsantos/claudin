# 06 · Plugin e distribuição

> **Comandos em inglês, idioma e configuração (decisão 27, 14/12/2026):** os comandos passam a ser em inglês e o ClaudIn fala inglês ou português do Brasil. Onde este documento divergir, vale `docs/14-idioma-e-configuracao.md`.

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

Como o ClaudIn chega ao usuário: um plugin do Claude Code do tipo **mod**, instalado por um catálogo (marketplace) em um repositório git.

Marcações de fonte iguais às de `03-fontes-de-dados.md`. Os fatos sobre mods foram conferidos em 14/12/2026; os sobre plugins e catálogos, em 13/12/2026.

## 1. O que é entregue

| Peça | O que é |
| :- | :- |
| `plugins/claudin/` | o plugin: manifesto, `hooks/hooks.json`, `hooks/register.ts`, o núcleo em `src/` e os testes em `tests/` |
| `.claude-plugin/marketplace.json` | catálogo que aponta para o plugin |
| `README.md` | instalação e uso, em português |

Não é entregue: `dev/`, `report-ui/`, `docs/`. O catálogo aponta para a subpasta do plugin e só ela é copiada para a máquina do usuário **[doc]**.

Por que mod e não as alternativas:

| Alternativa | Por que não |
| :- | :- |
| Skill que manda a IA rodar um programa | cada uso gasta um turno da IA e relê a conversa inteira; exige Node instalado; a descrição da skill ocupa contexto em toda conversa. É exatamente o peso que o produto ensina a cortar |
| Servidor MCP | as descrições das ferramentas ocupam contexto em toda conversa; exige processo rodando |
| Programa de terminal avulso | o público não usa terminal e pode não ter Node (o Claude Code é distribuído como programa nativo) |
| App de computador | descartado pelo dono em 14/12/2026 |

O mod roda dentro do Claude Code, registra um comando que **não passa pela conversa com a IA** e não acrescenta ferramenta nenhuma ao contexto. As análises com IA são pedidos isolados que o plugin faz ao Claude do usuário, depois que ele autoriza (`12-analises-com-ia.md`); também não entram na conversa aberta.

## 2. O que o usuário precisa ter

| Requisito | Detalhe |
| :- | :- |
| Claude Code **2.1.326 ou mais novo** | abaixo disso não há leitura de arquivo em partes nem texto de comando escondido da IA **[doc]** |
| Recomendado: 2.1.339 ou mais novo | limite de tempo de gancho de 40 s em vez de 10 s **[doc]** |
| Um navegador | para abrir o relatório |
| Para as análises com IA | que a conta permita o modelo rápido do Claude. Sem isso o relatório funciona, só sem elas |
| Nada mais | sem Node, sem conta, sem terminal |

Onde o mod **não** roda **[doc]**, e o que o README diz em cada caso:

| Situação | O que acontece |
| :- | :- |
| Claude Code aberto com `--safe-mode` ou `--bare`, ou com `disableAllHooks` ligado | o comando `/claudin` não aparece |
| Organização que bloqueia mods instalados pelo usuário (planos Team e Enterprise podem carregar uma guarda) | o comando não aparece ou as leituras são recusadas; o ClaudIn mostra a frase de erro e não insiste |
| Sessão do app de computador por WSL ou SSH | mods não rodam |
| Sessão na nuvem | não há histórico local para ler |
| Versão antiga do Claude Code | o comando não aparece, ou aparece e responde "Atualize o Claude Code: o ClaudIn precisa da versão 2.1.326 ou mais nova" |

Como o ClaudIn sabe que a versão é antiga: a primeira leitura em partes de um arquivo maior que 4 MiB falha. Esse erro vira a frase acima (código `CL-010`).

Onde roda: terminal (2.1.287 ou mais novo), aba Code do app de computador (2.1.286) e extensão do VS Code (2.1.299) **[doc]**. Confirmar no Marco 0 que roda **dentro do orquestrador que o dono usa**.

## 3. Arquivos do plugin

`plugins/claudin/.claude-plugin/plugin.json` (texto do Marco 12, com o argumento da decisão D36):

```json
{
  "name": "claudin",
  "displayName": "ClaudIn",
  "version": "0.1.0",
  "description": "Relatório do seu trabalho com o Claude Code, feito na sua máquina: quanto dá para economizar de tokens, como o trabalho rende e que risco corre. Em português e inglês.",
  "author": { "name": "A DEFINIR" },
  "keywords": ["tokens", "economia", "relatorio", "seguranca", "vibe-coding"]
}
```

`plugins/claudin/hooks/hooks.json`:

```json
{
  "description": "ClaudIn: registra o comando /claudin",
  "modules": ["./register.ts"]
}
```

`.claude-plugin/marketplace.json`:

```json
{
  "name": "claudin",
  "description": "ClaudIn: relatório do seu trabalho com o Claude Code, com foco em economia de tokens",
  "owner": { "name": "A DEFINIR" },
  "plugins": [
    {
      "name": "claudin",
      "source": "./plugins/claudin",
      "description": "Relatório do seu trabalho com o Claude Code: economia de tokens, ritmo e segurança. Feito na sua máquina."
    }
  ]
}
```

Regras **[doc]** ([criar plugin](https://code.claude.com/docs/en/plugins/create.md), [manifesto](https://code.claude.com/docs/en/plugins/manifest-reference.md), [criar marketplace](https://code.claude.com/docs/en/plugins/create-marketplace.md), [referência de mods](https://code.claude.com/docs/en/plugins/mods/reference.md)):

- Dentro de `.claude-plugin/` só vai o manifesto. O resto fica na raiz do plugin.
- `hooks/hooks.json` com a chave `modules` é o que faz do plugin um mod. A lista tem **um** caminho, relativo ao próprio `hooks.json`. O módulo exporta `register(on, options)`.
- `name` do plugin em minúsculas com hífen, sem espaço. Não pode começar com `claude-`, `anthropic-`, `anthropics-` nem `cc-plugin-`.
- Nome de comando: letras, dígitos, `_` e `-`, até 64 caracteres, e não pode ser o de um comando nativo.
- O nome da entrada no catálogo tem de ser igual ao `name` do manifesto do plugin.
- `source` relativo começa com `./` e é contado a partir da raiz do catálogo.
- Nome do catálogo: algo que outro autor dificilmente escolheria. Os nomes oficiais (lista em `03-fontes-de-dados.md`) e os que imitam um catálogo oficial são recusados. `claudin` é sugestão; o dono decide. Como o nome lembra "claude", **testar adicionando o catálogo de verdade** (`claude plugin marketplace add ./`) e não só validando: há nome que a validação aceita e a adição recusa.
- `version` no manifesto prende o usuário naquela versão até o número mudar. Subir a versão a cada lançamento. Não colocar `version` também na entrada do catálogo.
- Não usar os campos `engines` e `network` do manifesto: versões antigas do Claude Code rejeitam ou avisam. **Visto no Marco 12:** a validação do 2.1.347 sugere declarar em `network.hosts` os endereços que o plugin alcança. Decidir com o adaptador de verdade (D6), conferindo se a versão mínima aceita o campo.
- **Sem `package.json` na raiz do plugin** (o Claude Code tentaria instalar dependências), sem `CLAUDE.md` (não é carregado e gera aviso), sem pasta `bin/`.
- Plugin de catálogo é **copiado** para `~/.claude/plugins/cache/<catálogo>/<plugin>/<versão>/`. Arquivos fora da pasta do plugin não vão junto.
- O manifesto pode declarar `userConfig`; os valores chegam em `options` de `register`. Não é usado: os ajustes ficam em `~/.claudin/settings.json` e a chave da licença é colada em um painel (`10-licenca-e-venda.md`, seção 5).

## 4. Como o usuário instala

Dentro de uma conversa do Claude Code **[doc]** ([instalar plugins](https://code.claude.com/docs/en/plugins/install.md)):

```text
/plugin marketplace add <dono>/<repositório>
/plugin install claudin@claudin
```

Ou em um comando só (Claude Code 2.1.275 ou mais novo):

```text
/plugin install claudin --marketplace <dono>/<repositório>
```

Depois, em qualquer conversa: `/claudin`.

O que saber:

- O comando fica `/claudin`, sem prefixo: comando registrado por mod aparece na lista com o nome dado **[doc]**.
- A instalação mostra um aviso padrão de que plugins podem rodar código na máquina. O README explica o que o ClaudIn faz e não faz, e como conferir (seção 6).
- Catálogo de terceiros **não atualiza sozinho** por padrão. Para atualizar: `/plugin marketplace update claudin`, ou ligar a atualização automática em `/plugin`, aba Marketplaces. O README pede para ligar, porque o Claude muda o formato do histórico sem aviso e o ClaudIn precisa acompanhar.
- Repositório privado exige que a máquina do usuário já tenha credencial do git para ele. Para um produto vendido a leigos, isso não serve: o catálogo é público (decisão D2) e o que se vende é a chave.
- Para uma pessoa só (piloto): enviar a pasta do plugin ou um `.zip` dela, e abrir com `claude --plugin-dir <pasta>`.

## 5. Desenvolvimento

Comandos **[doc]** ([comandos de plugin](https://code.claude.com/docs/en/plugins/cli-reference.md), [criar um mod](https://code.claude.com/docs/en/plugins/mods/create.md), [testar um mod](https://code.claude.com/docs/en/plugins/mods/test.md)):

```bash
# carrega o plugin só nesta sessão, sem instalar. Em sessão interativa, recarrega sozinho
# quando um arquivo do módulo muda e grava as declarações de tipo em .claude-plugin/types/
claude --plugin-dir ./plugins/claudin

# roda o comando sem abrir conversa e imprime o resumo
claude -p "/claudin" --plugin-dir ./plugins/claudin

# valida o manifesto e faz a mesma análise do código que o Claude Code faz ao carregar
claude plugin validate ./plugins/claudin --strict
claude plugin validate .

# roda os testes *.test.ts do plugin, sem sessão, sem login e sem rede
cd plugins/claudin && claude plugin test

# o que o plugin acrescenta ao contexto de toda conversa
claude --plugin-dir ./plugins/claudin plugin details claudin

# instalar do catálogo local, como um usuário faria (caminho relativo tem de começar com ./)
claude plugin marketplace add ./
claude plugin install claudin@claudin
claude plugin list

# desfazer o teste
claude plugin marketplace remove claudin
```

Cuidados:

- `--plugin-dir` aponta para uma pasta protegida: nos modos `default` e `acceptEdits`, o Claude Code pede aprovação a cada edição que a IA faz nos arquivos do mod **[doc]**. É o comportamento desejado.
- O teste de instalação pelo catálogo local grava na configuração de plugins do usuário da máquina. Faça em um perfil de teste (variável `CLAUDE_CONFIG_DIR` apontando para uma pasta vazia) ou desfaça em seguida. Não deixe o plugin de desenvolvimento instalado no perfil do dono sem ele saber.
- Cada recarga roda `register` de novo: variáveis do módulo voltam ao valor inicial.
- `claude plugin validate` aceita `--json` a partir da versão 2.1.259. Se `--strict` falhar só por metadado ausente (`author`, por exemplo), preencha o campo em vez de tirar o `--strict`.
- A validação não pega todo erro de digitação em nome de evento. Depois de validar, confira que `/claudin` aparece na lista ao digitar `/`.

### 5.1 Testes no ambiente real do mod

Arquivos `plugins/claudin/tests/*.test.ts`, com o kit `claude-code/testing` **[doc]**:

- `test(nome, async ($, on) => { ... })`. O `$` do teste **faz o papel do Claude Code**: `$.command.run({ command: 'claudin', args: '' })` dispara o evento e devolve o que o gancho devolveu.
- `on('fs.read', ($, e) => ({ value: ... }))` responde no lugar do Claude Code a cada chamada que o mod faz. `e.path` chega como caminho absoluto. Para `process.run`, `e.argv` e `e.init`.
- Resposta de chamada da API: `{ value: ... }`; para fazer a chamada falhar: `{ deny: 'motivo' }`.
- `mock.clock(on)` devolve um relógio que o teste avança (`clock.advance(ms)`, `clock.settle()`); sem ele, `$.clock.now()` falha. `mock.env(on, { HOME: '/casa' })` responde `$.env.get`.
- Modelo: `on('model.complete', () => ({ value: { isAnswered: true, text: '...', usage } }))`. Nenhum modelo de verdade roda em teste.
- Painéis: `const ui = await $.ui.mount({ plugin, component: 'Pane', requestId, surface, viewport, props })` desenha o painel pelo gancho `ui.render`; `ui.press({ key })` aperta um botão, `ui.input({ key, text })` digita em um campo, `ui.find(...)` procura um elemento.
- **Registrar todos os substitutos antes da primeira chamada em `$`.**
- `session.start` não roda sozinho: para testar o registro do comando, disparar `$.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })` com substitutos para `session.start` e `command.register`.
- Limite de 5 segundos por teste, ajustável com `{ timeoutMs }`.
- Chamada sem substituto falha com `no implementation for <nome>` e o gancho é pulado; **o teste pode passar mesmo assim**. Por isso todo teste confere um resultado positivo, nunca só a ausência de erro.
- Um arquivo de teste pode importar arquivos do próprio plugin, então funções puras também podem ser testadas aqui.

O que testar aqui está em `07-testes-e-aceite.md`, seção 6.

## 6. O que a validação tem de mostrar

`claude plugin validate ./plugins/claudin` imprime, entre outras, linhas `hooks:`, `calls:` e `env reads:` com tudo que a análise encontrou no código **[doc]**. Para o ClaudIn, o resultado esperado é exatamente:

| Linha | Conteúdo esperado |
| :- | :- |
| `hooks:` | `session.start`, `command.run{command=claudin}`, `ui.render{component=Pane}` |
| `calls:` | `$.command.register`, `$.fs.exists`, `$.fs.stat`, `$.fs.list`, `$.fs.read`, `$.fs.write`, `$.fs.rename` e `$.fs.remove` (só em `src/io/data-dir.ts`, com a trava de caminho dentro de `~/.claudin/`: decisão D28, `docs/14`, seção 3.5), `$.process.run`, `$.clock.now`, `$.clock.after`, `$.env.get`, `$.http.fetch`, `$.model.complete`, `$.session.usage`, `$.session.cwd` (pasta da sessão, para o escopo por projeto: `docs/13`), `$.session.surfaces` (em que telas a sessão desenha na hora do comando: o app e a extensão rodam pelo SDK e chegam ao `session.start` como um `-p`; M13), `$.settings.read`, `$.ui.status`, `$.ui.toast`, `$.ui.log`, `$.ui.open`, `$.ui.close`, `$.ui.resolve`, `$.ui.invalidate` |
| `env reads:` | `HOME`, `USERPROFILE`, `CLAUDE_CONFIG_DIR`, `CLAUDIN_HOME`, `OS` |
| `env writes:` | linha ausente |

**Visto no Marco 0:** as listas saem nas notas de cada arquivo de módulo (`./register.ts calls: …`, com `(via …)` quando a chamada vem de função importada) e também em `--json`, em `contents[].notes`. Sem chamada de ambiente, a linha diz `nothing`. `--strict` passa com `on` tipado (`import type { On } from 'claude-code'`) e `import` sem extensão; antes do Marco 12 sobram só os avisos do diretório de plugins (README, LICENSE, ícone).

`dev/scripts/check-mod.ts` roda a validação e compara com `dev/mod-allowlist.json`. Durante a construção, o que a validação encontra tem de estar **contido** na lista (por exemplo, `$.model.complete` e os painéis só aparecem no Marco 8, e `$.http.fetch` no Marco 11). A partir do Marco 12, tem de ser **igual**. Qualquer chamada fora da lista faz o `npm run check` falhar até a lista ser atualizada de propósito, com justificativa em `PROGRESSO.md`.

Isso é também o argumento de confiança para o usuário: o README ensina a rodar o comando e a ler as três linhas.

## 7. README do usuário

Em português, uma página, nesta ordem:

1. O que é, em duas frases, e uma imagem do relatório.
2. O que ele lê e o que ele não faz: só lê; nada passa por nós; os números saem de um programa; as análises com IA usam o seu próprio Claude, só depois que você autoriza, leem só o que você digitou e mostram quanto gastaram; a única conexão com a gente é a checagem da licença.
3. Requisito: versão do Claude Code. Como conferir (`claude --version`) e como atualizar.
4. Instalação (dois comandos) e como ligar a atualização automática.
5. Uso: `/claudin`, `/claudin activate`, `/claudin done`, `/claudin config`, `/claudin anon`. Como ligar, desligar e apagar as análises com IA.
6. Como ler o relatório: as três notas, o que é custo equivalente, o que significa "não verificado".
7. Limites: só Claude Code e só esta máquina; cerca de 30 dias de detalhe; ritmo é experimental; não é auditoria de código.
8. "O comando não aparece": versão antiga, modo seguro, organização que bloqueia.
9. Como conferir o que o plugin faz (`claude plugin validate`) e onde está o código.
10. Como desinstalar e onde ficam os dados (`~/.claudin/`).
11. Licença: o ClaudIn é só pago (sem licença, não faz nada); como comprar, quantas máquinas, o que "vitalício" cobre.

## 8. Lançamento

Lista de conferência. Os itens marcados **(dono)** não são feitos pela sessão de construção: ela prepara os comandos e para.

1. `npm run check` passa em `dev/` e `npm test` passa em `report-ui/`.
2. Versão nova em `dev/package.json`; `sync-version` propaga.
3. Tabela de preços conferida na página oficial; `verifiedAt` atualizado.
4. `CHANGELOG.md` atualizado.
5. Validação do plugin e do catálogo com `--strict`; lista permitida da seção 6 conferida.
6. Teste manual com `--plugin-dir` no macOS e no Windows, no terminal e no app.
7. Orçamento da seção 9 medido e anotado.
8. Testes de privacidade passam (`07-testes-e-aceite.md`).
9. Commit e etiqueta `vX.Y.Z` locais.
10. **(dono)** Criar o repositório remoto público e enviar o código.
11. **(dono)** Instalar a partir do repositório em uma máquina limpa e rodar.
12. **(dono)** Definir o texto de licença do código (o repositório é público, mas isso não o torna livre) e os termos de venda.
13. **(dono)** Configurar o produto e a chave na plataforma de venda e testar uma compra de verdade.

**Como ficou no Marco 12:**
- **`npm run release`** (em `dev/`) monta a pasta publicável, por padrão `release/` e fora do git. Leva o catálogo, os READMEs com `assets/`, `LICENSE` e `CHANGELOG.md`, e do plugin só o manifesto, `hooks/` e `src/`, sem o fornecedor de teste. Ficam de fora `tests/`, `tsconfig.json` e os tipos gerados.
- **Antes de montar, o script recusa enquanto houver bloqueio:** o fornecedor de teste em uso (D6), a página de compra, o autor e o dono do catálogo (D2) e o `LICENSE`. Depois de montar, confere que não há chave de teste nem pacote, e roda `claude plugin validate --strict` na pasta e no plugin. `npm run release -- --dry-run` monta mesmo com bloqueios, marcado "NÃO PUBLICAR".
- **Proposta para o dono:** o repositório público do catálogo recebe **esta pasta montada**, e não o repositório de desenvolvimento. Este repositório tem `PROGRESSO.md`, `CLAUDE.md`, a sondagem e anotações da máquina do dono.

## 9. Orçamento do próprio produto

Um produto que manda enxugar tem de ser leve.

| Medida | Como medir | Limite |
| :- | :- | :- |
| Contexto sempre presente | linha `Always-on` de `claude plugin details claudin` | zero, ou só a descrição do comando (até 40 tokens) |
| Tokens por uso, sem as análises com IA | conferir no histórico que `/claudin` não gerou chamada ao modelo | zero |
| Gasto das análises com IA | medidor de `12-analises-com-ia.md`, seção 7.1, em uma semana real do dono | anotar; a meta é ficar em um ou dois centavos de dólar por relatório na faixa rápida, e zero na segunda execução do mesmo dia |
| Tempo a mais para abrir uma sessão | medir com e sem o plugin, dez vezes | até 150 ms |
| Tamanho da pasta do plugin | soma dos arquivos | até 2 MB |
| Tamanho do relatório | `report.html` com 400 dias | até 1,5 MB |
| Resumo na conversa | contar caracteres | até 400 caracteres |

**Medido no Marco 12 (15/12/2026, Mac, Claude Code 2.1.347):**
- **Contexto sempre presente:** `~0 tok`.
- **Pasta do plugin:** 1,2 MB nos arquivos versionados; sem os testes, menos ainda.
- **Relatório com 400 dias de registro diário:** 675 KB.
- **Resumo na conversa:** 347 caracteres no exemplo `high-impact`.
- **Tempo a mais para abrir uma sessão:** cerca de 50 ms. É a diferença das medianas de 10 execuções de `claude -p` contra um mod mínimo (5,17 s contra 5,12 s), na faixa do ruído.
- **Gasto das análises com IA numa semana real:** fica para o dono (M13).

Se o tempo de abertura passar do limite por causa do modelo do relatório embutido, a saída é a reserva de `02-arquitetura.md`, seção 13.

## 10. Fatos conferidos e versões mínimas

| Fato | Versão mínima do Claude Code | Fonte |
| :- | :- | :- |
| Mods no terminal | 2.1.287 | [create](https://code.claude.com/docs/en/plugins/mods/create.md) |
| Mods na aba Code do app | 2.1.286 | [interface](https://code.claude.com/docs/en/plugins/mods/interface.md) |
| Mods na extensão do VS Code | 2.1.299 | idem |
| Passar `$` a função importada de outro arquivo | 2.1.299 | [create](https://code.claude.com/docs/en/plugins/mods/create.md) |
| `$.settings.read` com `{ key }` | 2.1.304 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| `$.fs.read` em partes, com `offset` e `length` | 2.1.326 | [reference](https://code.claude.com/docs/en/plugins/mods/reference.md) |
| Texto de comando que o Claude não lê (`isTextDisplayOnly`) | 2.1.326 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| Limite de 40 s de execução própria por gancho | 2.1.339 | [reference](https://code.claude.com/docs/en/plugins/mods/reference.md) |
| `$.model.complete` com `prompt` em blocos e marca de cache | 2.1.292 | [api](https://code.claude.com/docs/en/plugins/mods/api.md) |
| Painel aberto por comando do usuário aparece em qualquer largura | — | [interface](https://code.claude.com/docs/en/plugins/mods/interface.md) |
| `Box`, `Text` e `Button` em todas as superfícies; `Input` e `Select` no terminal, no app e no VS Code | — | idem |
| `claude plugin validate` com `--strict` | — | [cli-reference](https://code.claude.com/docs/en/plugins/cli-reference.md) |
| `claude plugin validate --json` | 2.1.259 | idem |
| `--plugin-dir` com pasta ou `.zip` | — | [create](https://code.claude.com/docs/en/plugins/create.md) |
| `/plugin install <plugin> --marketplace <fonte>` na conversa | 2.1.275 | [install](https://code.claude.com/docs/en/plugins/install.md) |
| `claude plugin install <plugin> --marketplace <fonte>` no terminal | 2.1.292 | idem |
| `/plugin install plugin@catálogo` instala no escopo do usuário sem etapa de confirmação | 2.1.339 | idem |
| Catálogo de terceiros com atualização automática desligada por padrão | — | [host-marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md) |
| Plugin copiado para `~/.claude/plugins/cache/…`; versão antiga apagada 14 dias depois | — | [loading](https://code.claude.com/docs/en/plugins/loading.md) |
| Dependências Node só são instaladas se a raiz do plugin tiver `package.json` e lockfile | — | idem |
| Pasta `bin/` no plugin impede instalação no claude.ai e no Cowork | — | [components](https://code.claude.com/docs/en/plugins/components.md) |
| `claude plugin details` mostra custo `Always-on` e `on-invoke` | — | [measure](https://code.claude.com/docs/en/plugins/measure.md) |

A máquina onde este plano foi escrito tinha Claude Code 2.1.346. Confira a versão da máquina de desenvolvimento (`claude --version`) e a do piloto antes de depender de qualquer item com versão mínima.
