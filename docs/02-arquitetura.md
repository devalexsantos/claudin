# 02 · Arquitetura

> **Comandos em inglês, idioma e configuração (decisão 27, 14/12/2026):** os comandos passam a ser em inglês e o ClaudIn fala inglês ou português do Brasil. Onde este documento divergir, vale `docs/14-idioma-e-configuracao.md`.

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

Camadas, tipos, contratos e layout do repositório. Tudo aqui é decisão tomada, salvo o que estiver marcado **[confirmar]**, que o Marco 0 resolve. Se a máquina contradisser este documento, vale a máquina: registre em `PROGRESSO.md` e ajuste o documento no mesmo commit.

Fatos sobre o Claude Code marcados **[doc]** foram conferidos em 14/12/2026 em: [criar um mod](https://code.claude.com/docs/en/plugins/mods/create.md), [API de mods](https://code.claude.com/docs/en/plugins/mods/api.md), [desenhar na interface](https://code.claude.com/docs/en/plugins/mods/interface.md), [referência de mods](https://code.claude.com/docs/en/plugins/mods/reference.md) e [testar um mod](https://code.claude.com/docs/en/plugins/mods/test.md). O recurso é recente: **confira de novo antes de escrever código** e use as declarações de tipo que o Claude Code grava para a versão instalada.

## 1. Princípios

1. **O produto é um mod do Claude Code.** O código roda dentro do próprio Claude Code. O usuário não precisa de Node, nem de terminal, nem de nada além do Claude Code.
2. **Entrada e saída na borda, núcleo puro.** Poucas funções tocam o mundo (arquivo, processo, rede). Elas recebem o objeto `$` do mod. Todo o resto (interpretar linhas, classificar, medir, dar nota, montar o relatório) é função pura: recebe dados, devolve dados, não conhece `$`.
3. **Dois hospedeiros.** No Claude Code, `$` é o verdadeiro. Nos testes e no aceite, um substituto escrito em Node implementa o mesmo subconjunto. O núcleo é o mesmo arquivo nos dois.
4. **Números determinísticos; IA só na camada de análise.** Todo número sai de um programa: mesma entrada, mesma saída. A IA do próprio usuário dá nome a assuntos e escreve explicações, com consentimento, e o relatório funciona sem ela (`12-analises-com-ia.md`).
5. **Somente leitura.** O produto só escreve na própria pasta de dados (`~/.claudin/`).
6. **Conteúdo sob controle.** O núcleo determinístico não põe texto de conversa, código, argumento de comando nem valor de segredo em nenhuma saída. Só a camada de IA lê o que o usuário digitou, e só dentro do que `12-analises-com-ia.md` e `08-seguranca-e-privacidade.md` permitem.
7. **Rede só na licença; modelo só em um arquivo.** Um único arquivo chama `$.http.fetch`, e só para o endereço do fornecedor da licença. Um único arquivo chama `$.model.complete`, que usa o Claude do usuário. Nenhum dado do usuário vai para servidor nosso.
8. **O relatório é um arquivo.** Um HTML autossuficiente, sem pedido externo, com os dados embutidos.
9. **Falha com educação.** Formato desconhecido, arquivo corrompido ou histórico vazio nunca derrubam o relatório: viram contagem em `diagnostics` e uma frase honesta na tela.

## 2. Camadas

```text
plugins/claudin/hooks/register.ts      registra três ganchos e chama app/
        │
        ▼
app/         casos de uso: gerar relatório, rodar as análises com IA,       ← recebe $
        │      painéis (consentimento, ajustes, chave), licença, marcar ação
io/          as únicas funções que tocam o mundo                            ← recebe $
        │      listar e ler histórico, ler configuração, rodar git,
        │      ler e gravar em ~/.claudin, abrir o navegador, validar licença,
        │      pedir ao modelo do usuário
        ▼
─────────────────────────── daqui para baixo, tudo puro ───────────────────────────
parse/       linha do histórico → registros normalizados (sem conteúdo)
store/       registro diário, índice de arquivos lidos, junção de períodos
pricing/     tabela de preços datada e custo equivalente
classify/    ferramentas, comandos de terminal, risco, arquivos sensíveis
project/     entregas e retrabalho a partir da saída do git; segredos; .env
metrics/     gasto (G), ritmo (P), segurança (S)
insights/    insights novos (N) e dados do próprio Claude (A)
ai/          análises com IA: trechos do que o usuário digitou, limpeza, instruções,
             conferência da resposta, rótulos, assuntos, catálogo, achados escondidos, orçamento
scale/       régua (semáforo) e escolha das ações
license/     estado da licença a partir do que io/ leu
report/      monta o ReportBundle, injeta no modelo de HTML, catálogo de frases
privacy/     anonimização, saneamento, guarda de saída
model/       tipos comuns
```

Regras de dependência:

- **Só `app/` e `io/` recebem `$`.** Um teste falha se qualquer outro arquivo tiver um parâmetro chamado `$` ou a sequência `$.`.
- **Só `io/license-http.ts` contém `$.http.fetch`, e só `io/model.ts` contém `$.model.complete`.** Outros dois testes garantem.
- `ai/` é pura: monta o pedido e confere a resposta. Quem chama o modelo é `app/analyze.ts`, por `io/model.ts`.
- Nada em `plugins/claudin/` importa módulo do Node nem pacote do npm.

## 3. O que o Claude Code exige do código de um mod

Ao carregar um mod, o Claude Code analisa o código-fonte sem executá-lo (é o mesmo exame de `claude plugin validate`). Código que foge destas regras **não carrega** **[doc]**:

1. **Módulos ES.** `import` no topo do arquivo, por caminho relativo, só de arquivos dentro da pasta do plugin. Sem `require`, sem `import()` dinâmico, sem pacote do npm. O único import "solto" permitido é `claude-code` (tipos e utilitários). **Visto no Marco 0:** escrever o caminho **sem extensão** (`'./x'`). A validação checa tipos com a configuração dela, ignora o `tsconfig.json` do plugin e acusa TS5097 em `'./x.ts'`; sem extensão não há aviso e o módulo carrega.
2. **Toda chamada à API escrita por extenso**: `$`, o grupo e o método, como `$.fs.read(caminho)`. Proibido guardar `$` ou um grupo em variável (`const fs = $.fs`), desestruturar, ou acessar com nome calculado.
3. **Função que recebe `$`**: tem de ser declarada no nível mais alto do arquivo, com a palavra `function`. Pode estar em outro arquivo do plugin e ser importada (versão 2.1.299 ou mais nova). Passar `$` para método de objeto, para função declarada dentro de outra ou para função de seta importada é recusado.
4. **Nome de evento em `on(...)` é texto literal.** Não declarar outra variável chamada `on` dentro de `register`.
5. **`$.env.get` recebe o nome da variável como texto literal.**
6. **Sem APIs do Node e sem `setTimeout`.** Existem JavaScript padrão e APIs da web como `URL`, `TextEncoder`, `AbortController` e `crypto.subtle`. Temporizador é `$.clock.after` e `$.clock.every`. (No Marco 0, `setTimeout` existia dentro do mod; a regra continua: não usar.)
8. **Visto no Marco 0: pedido ao modelo escrito em literal.** Se o objeto passado a `$.model.complete` for uma variável, a validação lista `$.model.fork` entre as chamadas. O objeto é escrito por extenso dentro de `$.model.complete({ … })`.
7. Arquivos `.ts` são carregados direto, sem compilação. Para isso funcionar em qualquer carregador, usar só **sintaxe apagável**: nada de `enum`, `namespace`, propriedade declarada no construtor ou decorador (`erasableSyntaxOnly` no `tsconfig.json`).

Consequências para o desenho:

- As funções de `io/` e de `app/` são `export function nome($, ...)`. Dentro delas, as chamadas aparecem por extenso.
- Uma função de `io/` pode chamar outra função de `io/` passando `$` adiante. A documentação garante um nível (o gancho passa `$` a uma função importada); **o repasse em dois níveis é item da prova do Marco 0**.
- Fechamento que usa o `$` do escopo (como o retorno de chamada de um temporizador ou o `onPress` de um botão) é permitido; mantenha esses trechos mínimos. O exemplo oficial de painel faz as duas coisas: desestrutura o **resultado** de `$.ui.resolve(e)` e chama `$` dentro de `onPress`.
- O **Marco 0 valida este desenho** com um esqueleto real antes de qualquer outra coisa: vários arquivos `.ts`, `$` passado a funções importadas, e a saída de `claude plugin validate` conferida. Se a análise recusar, a saída é empacotar tudo em um arquivo só (seção 13).

## 4. Layout do repositório

```text
claudin/
├── .claude-plugin/
│   └── marketplace.json              catálogo; plugins[0].source = "./plugins/claudin"
├── plugins/
│   └── claudin/                      O PRODUTO. Tudo que está aqui vai para a máquina do usuário
│       ├── .claude-plugin/plugin.json
│       ├── hooks/
│       │   ├── hooks.json            { "modules": ["./register.ts"] }
│       │   └── register.ts           export function register(on, options)
│       ├── src/
│       │   ├── app/                  generate.ts, analyze.ts, panes.ts, settings.ts, hide.ts, activate.ts,
│       │   │                         mark-done.ts, args.ts, progress.ts
│       │   ├── io/                   paths.ts, history-files.ts, read-lines.ts, settings-files.ts,
│       │   │                         claude-own.ts, git.ts, data-dir.ts, open-report.ts,
│       │   │                         license-http.ts, model.ts, platform.ts
│       │   ├── host/types.ts         interface Host (o subconjunto de $ que o produto usa)
│       │   ├── model/                types.ts, window.ts
│       │   ├── parse/                session-line.ts, file-records.ts, assemble.ts, safety-config.ts,
│       │   │                         claude-stats.ts, insights-data.ts
│       │   ├── store/                days.ts, file-index.ts, projects.ts, actions-log.ts
│       │   ├── pricing/              prices.generated.ts, cost.ts
│       │   ├── classify/             activity.ts, shell.ts, risk.ts, sensitive-files.ts, tables.ts
│       │   ├── project/              deliveries.ts, secrets.ts, env-files.ts
│       │   ├── metrics/              spend.ts, performance.ts, safety.ts
│       │   ├── insights/             own.ts, claude.ts
│       │   ├── ai/                   types.ts, excerpts.ts, redact.ts, prompts/*.ts, validate.ts, labels.ts,
│       │   │                         topics.ts, catalog.ts, findings.ts, budget.ts, usage.ts
│       │   ├── scale/                thresholds.ts, ratings.ts, actions/catalog.ts, actions/select.ts
│       │   ├── license/              types.ts, state.ts, providers/*.ts
│       │   ├── report/               bundle.ts, html.ts, summary.ts, template.generated.ts, messages/pt-BR.ts,
│       │   │                         debug-html.ts (página provisória, só até o Marco 9)
│       │   ├── privacy/              anonymize.ts, sanitize.ts, output-guard.ts
│       │   ├── util/                 lines.ts, time.ts, hash.ts, errors.ts
│       │   └── version.ts
│       ├── tests/                    *.test.ts: testes no ambiente real do mod (claude plugin test)
│       └── tsconfig.json
├── dev/                              ferramentas de desenvolvimento. NÃO vai para o usuário
│   ├── package.json                  typescript, vitest, tsx
│   ├── node-host/                    shim.ts (o $ de mentira, em Node), fake-model.ts (modelo de mentira),
│   │                                 main.ts (linha de comando)
│   ├── data/prices.json              fonte da tabela de preços
│   ├── scripts/                      gen-prices.ts, embed-template.ts, gen-fixtures.ts, check-mod.ts, sync-version.ts
│   ├── spike/                        mod de teste do Marco 0
│   └── test/
│       ├── fixtures/                 históricos sintéticos (gerados por script)
│       ├── unit/  golden/  privacy/  parity/
│       └── acceptance/teste2.expected.json
├── report-ui/                        interface do relatório (React + Vite). NÃO vai para o usuário;
│   │                                 o resultado compilado vira src/report/template.generated.ts
│   ├── package.json  index.html
│   ├── src/                          main.tsx, App.tsx, sections/, components/, charts/, theme/, data/
│   └── fixtures/                     ReportBundle de exemplo para desenvolver sem medir
├── docs/
├── plan.md  CLAUDE.md  PROGRESSO.md
├── README.md                         instalação e uso, em português, para o usuário final
└── CHANGELOG.md
```

Por que o plugin não fica na raiz: a raiz tem `CLAUDE.md` e o projeto de desenvolvimento. Dentro de `plugins/claudin/` **não pode existir `package.json`**: com `package.json` e lockfile na raiz do plugin, o Claude Code tentaria instalar dependências na máquina do usuário **[doc]**.

Por que o núcleo mora dentro da pasta do plugin: um mod só importa arquivos de dentro dela.

Sem pasta `bin/` (impede instalação em outras superfícies do Claude **[doc]**) e sem skill (cada uso gastaria um turno da IA).

Arquivos gerados que entram no repositório: `prices.generated.ts`, `template.generated.ts`, `version.ts`. Um teste confere que estão em dia com as fontes.

Fora do repositório (`.gitignore`): `plugins/claudin/.claude-plugin/types/`, que o Claude Code grava com as declarações de tipo da versão instalada quando o plugin é carregado com `--plugin-dir` **[doc]**.

## 5. Glossário: termo do produto → nome no código

Código, identificadores, chaves de JSON e nomes de arquivo em inglês. Todo texto que o usuário lê mora em `report/messages/pt-BR.ts`.

| Termo na tela (pt-BR) | No código | Observação |
| :- | :- | :- |
| conversa | `session` | um arquivo principal de histórico |
| pedido à IA | `call` (`ModelCall`) | uma resposta da API, contada uma vez |
| agente auxiliar | `isSubagent` | chamada feita por subagente |
| contexto | `contextTokens` | entrada + escrita de cache + leitura de cache |
| peso de partida | `baseContext` | contexto da primeira chamada de uma conversa nova |
| releitura depois de pausa | `coldResume` | chamada que regrava mais da metade do contexto no cache |
| custo equivalente | `costUsd` | tokens × preço de tabela da API; não é a fatura |
| atividade | `activity` | o que a IA estava fazendo |
| entrega | `delivery` | publicação identificada no git |
| retrabalho | `rework` | correção feita até 48 h depois de uma entrega |
| modo de permissão | `permissionMode` | como a IA pede (ou não) confirmação |
| regra ampla | `broadAllowRule` | regra que libera um programa inteiro sem pergunta |
| trava | `guard` | regra de negar ou perguntar, ou isolamento ligado |
| extensão | `extension` | servidor MCP, plugin, skill ou gancho de terceiros |
| pilar | `pillar` | `spend`, `performance` (na tela: Ritmo), `safety` |
| nota | `rating` | `green`, `yellow`, `red`, `unrated` |
| régua | `thresholds` | limites que viram nota |
| ação | `action` | recomendação com passo a passo |
| registro do dia | `DayRecord` | resumo guardado de um dia |
| período | `period` | `7d`, `30d` ou personalizado |
| não verificado | `notVerified` | o que o programa não consegue checar |

## 6. Modelo comum (`src/model/types.ts`)

Tipos de referência. O construtor pode acrescentar campos; remover ou mudar o sentido de um campo exige atualizar este documento.

```ts
export type Pillar = 'spend' | 'performance' | 'safety';
export type Rating = 'green' | 'yellow' | 'red' | 'unrated';

/** Categorias de atividade, na ordem de avaliação (a primeira que casar vence). */
export type Activity =
  | 'publish'      // publicação: git push, deploy, abrir ou mesclar PR
  | 'remote'       // servidor remoto: ssh, banco remoto, nuvem
  | 'web'          // requisição web e pesquisa
  | 'test-build'   // testes, build, lint, checagem de tipos
  | 'wait'         // espera: sleep, acompanhar execução em segundo plano
  | 'browser'      // navegador automatizado
  | 'docs'         // leitura e escrita de documentos
  | 'code'         // ler, buscar e editar código; git local
  | 'agent'        // subagentes, skills, busca de ferramentas, lista de tarefas
  | 'mcp'          // ferramenta externa por MCP que não caiu em outra categoria
  | 'script'       // script avulso
  | 'conversation' // chamada sem nenhuma ferramenta
  | 'other';       // o que sobrou (meta: menos de 10% do custo)

export interface TokenCounts {
  input: number;         // entrada que não veio do cache nem foi escrita nele
  cacheWrite5m: number;  // escrita de cache com validade de 5 minutos
  cacheWrite1h: number;  // escrita de cache com validade de 1 hora
  cacheRead: number;     // leitura de cache
  output: number;        // saída, incluindo raciocínio
}

export interface ShellCommand {
  /** Primeiro programa útil do comando: "git", "curl", "rm". Nunca a linha inteira. */
  program: string;
  activity: Activity;
  risk: {
    destructive: boolean;
    remote: 'none' | 'read' | 'change' | 'unknown';
    sendsData: boolean;
    /** Mexe em banco de dados de forma estrutural: migração, reset, DROP, ALTER. */
    databaseChange: boolean;
  };
}

/** Tipo de arquivo sensível tocado por uma ferramenta de edição. Nunca o caminho. */
export type SensitiveFileKind =
  | 'env' | 'ai-permissions' | 'ai-hooks' | 'ci-pipeline' | 'deploy-script' | 'database-migration';

export interface ToolUse {
  id: string;
  /** Nome bruto da ferramenta ("Bash", "Edit", "mcp__servidor__ferramenta"). */
  name: string;
  activity: Activity;
  startedAt: number;              // epoch em ms
  /** null quando não há resultado pareado ou quando rodou em segundo plano. */
  endedAt: number | null;
  background: boolean;
  /** true quando o resultado veio marcado como erro; null se o histórico não informa. */
  failed: boolean | null;
  /** Preenchido só para ferramentas de terminal. Um item por comando da linha. */
  shell: ShellCommand[] | null;
  /** Preenchido só para ferramentas de edição de arquivo. */
  sensitiveFile: SensitiveFileKind | null;
}

export interface ModelCall {
  sessionId: string;
  /** Identificador único da chamada (message.id). */
  callId: string;
  at: number;                      // epoch em ms do fim da resposta
  requestedAt: number | null;      // evento que disparou a chamada, quando dá para saber
  /** O que disparou: pedido do usuário, resultado de ferramenta, ou o próprio Claude em segundo plano. */
  trigger: 'user' | 'tool' | 'background' | 'unknown';
  model: string;                   // identificador bruto, como está no histórico
  /** Nível de esforço, se o histórico registrar. */
  effort: string | null;
  tokens: TokenCounts;
  contextTokens: number;           // input + cacheWrite5m + cacheWrite1h + cacheRead
  isSubagent: boolean;
  /** A que extensão a chamada pode ser atribuída, se o histórico permitir. */
  attributedTo: { kind: 'skill' | 'plugin' | 'mcp-server' | 'subagent-type'; name: string } | null;
  speed: 'standard' | 'fast' | 'unknown';
  toolUses: ToolUse[];
}

export type TimelineEventKind = 'user-prompt' | 'assistant' | 'tool-result' | 'compaction' | 'interruption';

export interface TimelineEvent { at: number; kind: TimelineEventKind; }

export interface Session {
  id: string;
  projectPath: string;             // pasta de trabalho predominante
  startedAt: number;               // primeiro evento do arquivo; pode ser anterior à janela
  startedInWindow: boolean;
  calls: ModelCall[];              // só as da janela, cada uma contada uma vez
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  compactions: number;
}

export interface PermissionRule {
  list: 'allow' | 'ask' | 'deny';
  rule: string;                    // texto da regra, ex.: "Bash(git push *)". Não é segredo
  origin: string;                  // arquivo de onde veio, relativo à casa do usuário ou ao projeto
  broad: boolean;
}

export interface Extension {
  kind: 'mcp-server' | 'plugin' | 'skill' | 'hook';
  name: string;
  origin: 'vendor' | 'third-party' | 'own' | 'unknown';
  /** true quando recebe os dados de cada uso de ferramenta. */
  seesToolData: boolean;
}

export interface SafetyConfig {
  rules: PermissionRule[];
  guards: { kind: 'deny-rule' | 'ask-rule' | 'sandbox'; description: string }[];
  extensions: Extension[];
  defaultMode: string | null;
}

/** O que sobra de um arquivo de conversa depois de lido. É o que vai para o cache. Sem conteúdo. */
export interface FileRecords {
  schemaVersion: 1;
  sessionId: string;
  isSubagentFile: boolean;
  calls: ModelCall[];              // ainda sem deduplicar entre arquivos
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  cwdCounts: Record<string, number>;
  compactions: number;
  /** Segredos prováveis vistos durante a leitura: só tipo e dia. */
  secretsSeen: { type: string; day: string; likely: boolean }[];
  counters: { invalidLines: number; unknownLineTypes: Record<string, number>; unknownTools: Record<string, number>; unpairedToolUses: number };
}

export interface Diagnostics {
  filesRead: number;
  filesSkipped: number;
  filesFromCache: number;
  invalidLines: number;
  unknownLineTypes: Record<string, number>;
  unknownTools: Record<string, number>;
  unpairedToolUses: number;
  unpricedCalls: number;
  /** true quando a sincronização ainda não terminou. */
  syncIncomplete: boolean;
  notes: string[];
}
```

Regras do modelo:

- **Tempo em epoch ms.** A conversão para dia local acontece só nas métricas e no relatório, com `utcOffsetMinutes` do contexto (seção 7).
- **`ShellCommand` não guarda argumentos; `sensitiveFile` não guarda caminho; `FileRecords` não guarda texto.** O leitor extrai o sinal e descarta a linha.
- **Uma chamada, uma vez.** A deduplicação vale para o conjunto inteiro de arquivos.
- Os campos `failed`, `trigger`, `effort` e `attributedTo` dependem da sondagem (`03-fontes-de-dados.md`, Q20 a Q23). Se o histórico não informar, ficam `null` ou `'unknown'` e o insight correspondente some da tela.

## 7. Contrato do hospedeiro

### 7.1 `Host`: o subconjunto de `$` que o produto usa (`src/host/types.ts`)

Mesmos nomes do `$` real. Formas conferidas na documentação em 14/12/2026; **o Marco 0 alinha este arquivo com as declarações de tipo da versão instalada** e acrescenta um teste de compilação que prova que o `$` real serve onde se pede `Host`.

```ts
export interface Host {
  fs: {
    exists(path: string): Promise<boolean>;
    stat(path: string): Promise<{ size: number; mtimeMs: number }>;
    /** Uma pasta, sem recursão. mtimeMs vale 0 para o que não é arquivo. */
    list(path: string): Promise<{ name: string; kind: string; size: number; isLink: boolean; mtimeMs: number }[]>;
    /** Até 4 MiB por chamada. offset e length em bytes (versão 2.1.326 ou mais nova). Devolve texto. */
    read(path: string, range?: { offset: number; length: number }): Promise<string>;
    /** Não é atômico. */
    write(path: string, text: string): Promise<void>;
  };
  process: {
    /** Lista de argumentos, sem interpretador. Rejeita se o programa não iniciar ou estourar o tempo (30 s por padrão). */
    run(argv: string[], init?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
  clock: {
    now(): Promise<number>;
    after(ms: number, fn: () => void | Promise<void>): { cancel(): void };
  };
  env: { get(name: string): Promise<string | undefined> };
  http: {
    /** 30 s, corpo de até 4 MiB, até 5 redirecionamentos. */
    fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }):
      Promise<{ status: number; ok: boolean; headers: Record<string, string>; text: string }>;
  };
  session: {
    /** Uso da janela de contexto e limites do plano. Forma exata: sondagem Q24. */
    usage(): Promise<unknown>;
  };
  settings: { read(opts?: { source?: string; key?: string }): Promise<unknown> };
  model: {
    /** Pedido isolado ao Claude do usuário, cobrado no plano dele. Sem ferramentas, sem a conversa aberta. */
    complete(req: {
      model: string;
      system?: string;
      prompt: string | { text: string; cache?: boolean }[];
      maxTokens?: number;
      timeoutMs?: number;
    }): Promise<{
      isAnswered: boolean;
      text?: string;
      reason?: string;
      usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number };
    }>;
  };
  ui: {
    status(text: string): void;
    toast(text: string): void;
    /** Linha discreta na conversa, que o Claude não lê. */
    log(text: string): void;
    /** Abre um painel. focus, closeOnEscape e holdToasts só aceitam true; para não usar, omitir. */
    open(def: { id: string; title?: string; focus?: true; closeOnEscape?: true; holdToasts?: true; rows?: number }):
      Promise<{ isPlaced: boolean; reason?: string }>;
    close(def: { id: string }): Promise<void>;
    /** Devolve os elementos que a superfície atual sabe desenhar (Box, Text, Button...). */
    resolve(e: unknown): Record<string, (props: Record<string, unknown>) => unknown>;
    invalidate(what: 'ui.render'): void;
  };
  command: { register(def: { name: string; description: string; argumentHint?: string }): Promise<void> };
}
```

Qualquer coisa fora desta interface é proibida no produto. Em especial: `$.model.fork` (mandaria a conversa aberta inteira), `$.prompt.*`, `$.session.messages`, `$.session.send`, `$.tool.*`, `$.mcp.*`, `$.agent.*`, `$.env.set`, `$.process.spawn`, `$.process.open`, `$.store.*`. O aceite confere isso na saída de `claude plugin validate` (`08-seguranca-e-privacidade.md`, seção 6).

### 7.2 Contexto das funções puras

O que as funções puras precisam saber do ambiente chega em um objeto simples, montado por `app/`:

```ts
export interface RunContext {
  now: number;                                   // epoch ms
  /** Quanto somar ao UTC para chegar à hora local, em minutos. Negativo a oeste: Brasília = -180. */
  utcOffsetMinutes(at: number): number;          // nos hospedeiros: -new Date(at).getTimezoneOffset()
  home: string;
  claudeDir: string;                             // CLAUDE_CONFIG_DIR ou <home>/.claude
  dataDir: string;                               // CLAUDIN_HOME ou <home>/.claudin
  platform: 'darwin' | 'win32' | 'linux';
  surface: string;                               // 'terminal', 'desktop'... vindo de session.start
  isInteractive: boolean;                        // falso em `claude -p`
  toolVersion: string;
}
```

Nos testes, `utcOffsetMinutes` e `now` são fixos.

### 7.3 Detalhes que mudam o código

- **Plataforma.** Não existe `process.platform` no mod. Windows: `$.env.get('OS')` igual a `Windows_NT`. Fora isso, `$.process.run(['uname', '-s'])` devolve `Darwin` ou `Linux`.
- **Pasta do usuário.** `$.env.get('HOME')`; no Windows, `$.env.get('USERPROFILE')`.
- **Caminhos.** Sempre absolutos, montados por `io/paths.ts`. No mod, caminho relativo resolve contra a pasta de trabalho da sessão, por isso nunca usar relativo. Confirmar se `/` vale como separador no Windows **[confirmar]** (Q27).
- **Criar pasta.** `$.fs.write` cria as pastas que faltam (visto no Marco 0, Q27); o caminho alternativo abaixo fica só como registro. Se não criar: `mkdir -p` por `$.process.run` no macOS e no Linux, `cmd /c mkdir` no Windows.
- **Git em outra pasta.** `git -C <pasta> ...`, com `timeoutMs` de 5.000.
- **Relógio.** `Date.now()` e `getTimezoneOffset()` são JavaScript padrão; existem no mod (visto no Marco 0, Q27). Numa máquina em UTC, `getTimezoneOffset()` dá 0, o que não distingue "a pessoa está em UTC" de "a máquina está em UTC".
- **Toda chamada `$` é um evento** que outro mod (por exemplo, o de uma organização) pode observar, alterar ou recusar **[doc]**. Chamada recusada vira erro tratado, com frase honesta na tela.
- **Leitura em partes e acentos.** `offset` e `length` são em bytes e o retorno é texto: um corte pode cair no meio de um caractere acentuado. Algoritmo e teste em `03-fontes-de-dados.md`, seção 1.7.

### 7.4 O substituto em Node (`dev/node-host/shim.ts`)

Implementa `Host` com `node:fs/promises`, `child_process.execFile`, `fetch` e variáveis de ambiente. `ui.status`, `ui.toast` e `ui.log` escrevem na saída de erro; `ui.open` devolve `{ isPlaced: false }`; `session.usage` devolve `null`; `command.register` não faz nada; `model.complete` responde pelo modelo de mentira (`fake-model.ts`), sem rede. Serve a três coisas: testes com arquivos de verdade, aceite do Teste 2 e desenvolvimento rápido. **Não é entregue ao usuário.**

Teste de paridade (`dev/test/parity/`): o mesmo histórico sintético pequeno gera o mesmo `ReportBundle`, byte a byte, pelo substituto em Node e pelos testes do ambiente real do mod.

## 8. Fluxo de `/claudin`

1. `register.ts` recebe `command.run`, chama `app/generate.ts` passando `$` e o texto digitado. **A primeira coisa** que `app/generate.ts` faz é ler `license.json` e perguntar a `license/state.ts`; sem licença `active` ou `grace`, devolve a mensagem de compra e ativação e para, sem ler o histórico, sem gravar e sem chamar o modelo (não há versão gratuita; `10`, seção 2). Exceções: `activate`, `license` e `ai delete`.
2. `io/` monta o `RunContext`. Escopo (`13-escopo-por-projeto.md`): sem `global`, `io/project-root.ts` pega a pasta da sessão (`$.session.cwd()`), acha a raiz do git e as cópias de trabalho; pasta pessoal ou raiz do disco devolvem o aviso e param antes de ler. Feito no Marco 3.5.
3. **Sincronizar** (seção 12): `io/history-files.ts` lista os arquivos de conversa; `store/file-index.ts` diz quais mudaram; para cada um, `io/read-lines.ts` entrega linhas a `parse/file-records.ts`, e o resultado é gravado em `cache/files/`.
4. `parse/assemble.ts` monta as conversas dos períodos a partir do cache; `model/scope.ts` deixa só as do escopo (pasta predominante igual a uma raiz ou abaixo dela). Projeto sem conversa em nenhum período: só o aviso, sem relatório.
5. `io/settings-files.ts` e `io/git.ts` leem configuração e projetos; `parse/safety-config.ts` e `project/*` interpretam.
6. `io/claude-own.ts` lê o que o próprio Claude guarda (estatísticas, dados do `/insights`, limites do plano); `parse/claude-stats.ts` e `parse/insights-data.ts` interpretam.
7. `metrics/*` e `insights/*` calculam por período.
8. `store/days.ts` devolve os registros diários a regravar e os que fecham; `io/data-dir.ts` grava.
9. `scale/*` dá as notas e escolhe as ações.
10. (A licença é conferida antes do passo 2: ver o passo 1.)
11. `report/bundle.ts` monta o `ReportBundle`, que passa por `privacy/output-guard.ts`.
12. `report/html.ts` injeta o bundle no modelo; `io/data-dir.ts` grava `report.html` e `last.json` (projeto: em `projects/<id>/`; global: na raiz de `~/.claudin/`).
13. `io/open-report.ts` abre o arquivo no navegador (`open` no macOS, `cmd /c start "" <arquivo>` no Windows, `xdg-open` no Linux).
14. O gancho devolve o resumo de `report/summary.ts`.

Depois que o relatório com os números já abriu (`12-analises-com-ia.md`):

15. Se o usuário ainda não respondeu sobre a IA e a sessão é interativa, `app/panes.ts` abre o painel de consentimento.
16. Com consentimento, `app/analyze.ts` roda em passos agendados: `ai/excerpts.ts` tira os trechos do que o usuário digitou, `ai/redact.ts` limpa, `io/model.ts` pede ao modelo, `ai/validate.ts` confere, e os rótulos são gravados. Depois `ai/catalog.ts` monta as análises do período.
17. O relatório é regravado com o campo `ai` preenchido. A página, que mostrava "analisando", se recarrega sozinha.
18. Se for dia de revalidar a licença, isso acontece por último.

## 9. Comandos

Há **um** comando, `/claudin`, com argumentos. Em português, com apelido em inglês.

| Digitado | Faz |
| :- | :- |
| `/claudin` | sincroniza, gera o relatório do escopo padrão (o projeto da pasta da sessão, salvo ajuste) dos últimos 7 e 30 dias e abre no navegador, se o ajuste deixar |
| `/claudin global` | o mesmo, com todos os projetos juntos e o que é da máquina inteira (`13`, seção 3.3). Pode vir antes de `period` |
| `/claudin project` | o projeto da pasta, mesmo com o escopo padrão em todos os projetos |
| `/claudin period YYYY-MM-DD YYYY-MM-DD` | acrescenta ao relatório um período personalizado, do começo do primeiro dia ao fim do segundo, em hora local |
| `/claudin config` | painel de ajustes: idioma, abrir a página sozinho, escopo padrão, período padrão; no M8, as análises com IA (`14`, seção 3.4) |
| `/claudin anon` | gera o relatório com "projeto 1", "projeto 2" no lugar dos nomes, para compartilhar |
| `/claudin done <n>` | registra que a ação n foi aplicada hoje, para o antes e depois |
| `/claudin activate [key]` | abre um painel com um campo para colar a chave da licença, ou recebe a chave direto |
| `/claudin deactivate` | libera a ativação desta máquina |
| `/claudin license` | mostra o estado da licença e a data da última medição |
| `/claudin hide <code>` | esconde um achado das análises com IA |
| `/claudin ai on`, `ai off`, `ai delete`, `ai on <I1…I10>`, `ai off <I1…I10>` | liga as análises com IA (vale como consentimento); desliga; apaga o que a IA escreveu e desliga; liga ou desliga um tipo de análise |
| `/claudin help` | lista estes comandos, no idioma da pessoa |

Comandos sempre em inglês; os textos, no idioma escolhido (`docs/14`). Palavra desconhecida, inclusive os nomes antigos em português, mostra a ajuda.

Como isso é feito no mod **[doc]**:

- Registro em `session.start`: `$.command.register({ name: 'claudin', description, argumentHint })`. O Claude Code espera esse gancho antes do primeiro pedido, então ele **só registra o comando**, guarda `surface` e `isInteractive` do evento e devolve `next(e)`. O registro lança erro se o nome estiver ocupado; por isso fica dentro de `try`.
- Execução em `on('command.run', { command: 'claudin' }, ...)`. O texto digitado depois do nome chega em `e.args` (texto vazio quando não há nada).
- O gancho devolve `{ text, isTextDisplayOnly: true }` **sem chamar `next`** e o comando é registrado **sem `immediate`**: assim o resumo aparece na conversa e o Claude não lê, então não entra no contexto. Isso exige a versão 2.1.326 ou mais nova; antes dela o Claude lê o texto.
- O Claude Code põe o nome do plugin na frente do texto (`claudin: ...`). O resumo não repete o nome.
- Um terceiro gancho, `on('ui.render', { component: 'Pane' }, ...)`, desenha os painéis do próprio ClaudIn (consentimento, ajustes, chave da licença). Ele confere `e.requestId` e devolve `next(e)` para qualquer painel que não seja nosso.
- O mod registra **só** esses três ganchos. Nada em `tool.call`, `http.fetch`, `turn.step`, `telemetry.log` ou mensagens.

Esqueleto de `hooks/register.ts`:

```ts
import { generate } from '../src/app/generate.ts';
import { isOurPane, renderPane } from '../src/app/panes.ts';

let surface = 'terminal';
let isInteractive = true;

export function register(on) {
  on('session.start', async ($, e, next) => {
    surface = e.surface ?? surface;
    isInteractive = e.isInteractive ?? isInteractive;
    try {
      await $.command.register({
        name: 'claudin',
        description: 'Relatório do seu trabalho com o Claude: gasto, ritmo e segurança',
        argumentHint: ARGUMENT_HINT, // '[global|project] [period YYYY-MM-DD YYYY-MM-DD] | config | help' (docs/14)
      });
    } catch {
      // nome ocupado ou registro recusado: o comando não aparece; nada mais a fazer aqui
    }
    return next(e);
  });

  on('command.run', { command: 'claudin' }, async ($, e) => {
    const text = await generate($, { args: e.args, surface, isInteractive });
    return { text, isTextDisplayOnly: true };
  });

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isOurPane(e.requestId)) return next(e);
    return renderPane($, e);
  });
}
```

**Sem abrir uma conversa** **[doc]**: `claude -p "/claudin"` no terminal roda o comando e imprime o resumo. É assim que quem prefere terminal usa, e é assim que os testes de ponta a ponta rodam. Nesse modo não há temporizador depois que o comando termina: a sincronização faz o que cabe no tempo e avisa para rodar de novo se faltar (seção 12).

**Linha de comando de desenvolvimento** (`dev/node-host/main.ts`, pelo substituto em Node):

```text
npx tsx dev/node-host/main.ts <comando> [opções]

  report      gera o relatório (padrão)          --from <data>  --to <data>  --anon  --no-open
  json        imprime o ReportBundle             --exclude-session <id>
  sync        só sincroniza
  probe       inventário do formato real, sem conteúdo (Marco 0)
  activate <chave> · deactivate · status · done <n> · help
  --home <pasta>  --utc-offset <minutos>  --now <instante>  --profile
```

`--from` e `--to` aceitam data (`AAAA-MM-DD`) ou instante completo com fuso; é o que o aceite do Teste 2 usa. Data sem hora em `--to` significa o fim daquele dia, igual ao comando `periodo`. `--exclude-session` deixa de fora uma conversa e só serve para desenvolvimento (por exemplo, tirar da conta a conversa em que o próprio ClaudIn está sendo construído). **O aceite roda sem essa opção.** No mod, a conversa em andamento entra na medição: o comando não ocupa turno da conversa, então ela é trabalho de verdade. Se os pedidos que o próprio ClaudIn faz ao modelo aparecerem no histórico (Q33), o leitor os reconhece e os trata à parte (`12-analises-com-ia.md`, seção 7.1).

Erro interno: mensagem de uma linha em português ("O ClaudIn encontrou um erro e parou. Nada foi alterado na sua máquina. Código: CL-xxx."), detalhe técnico em `~/.claudin/errors.log`, sem nenhum conteúdo de conversa.

## 10. O que o relatório recebe: `ReportBundle`

Contrato entre o núcleo e a interface. `schemaVersion` muda quando um campo é removido ou muda de sentido.

```ts
export interface ReportBundle {
  schemaVersion: 1;
  tool: { name: 'claudin'; version: string };
  generatedAt: string;
  locale: 'pt-BR';
  anonymous: boolean;
  /** Projeto da sessão ou tudo (`13`). Sem caminho: identificador e nome da pasta. */
  scope: { kind: 'project'; id: string; name: string } | { kind: 'global' };
  /** Só existe relatório com licença: 'active' ou 'grace'. */
  license: { state: 'active' | 'grace' };
  /** '7d' sempre; '30d' sempre; 'custom' quando pedido. */
  periods: PeriodReport[];
  /** Até 400 dias, para a seção Evolução. */
  days: DayRecord[];
  claude: ClaudeOwnData;
  /** Análises com IA. Definido em 12-analises-com-ia.md, seção 11. */
  ai: AiBundle;
  /** Ações marcadas com `/claudin done`, com o antes e depois de 7 dias de cada lado (`05`, seção 6). */
  actionsLog: { id: string; markedDoneOn: string; comparison: Comparison }[];
  prices: { verifiedAt: string };
  notVerified: string[];
  diagnostics: Diagnostics;
}

export interface PeriodReport {
  id: '7d' | '30d' | 'custom';
  window: { from: string; to: string; days: number; activeDays: number };
  sessions: number;
  calls: number;
  spend: SpendMetrics;
  performance: PerformanceMetrics;
  safety: SafetyMetrics;
  insights: OwnInsights;
  /** `ratings` por projeto (N7): só em projeto com 20 pedidos ou mais no período; senão null. */
  projects: (ProjectReport & { ratings: Record<Pillar, RatingResult> | null })[];
  ratings: Record<Pillar, RatingResult>;
  /** Todas as ações disparadas, já em ordem: as três primeiras são as do Início. */
  actions: SelectedAction[];
}

export interface RatingResult {
  rating: Rating;
  /** Até duas frases (id da frase e os números que entram nela), em ordem de prioridade. */
  headlines: { id: string; values: Record<string, number | string> }[];
  /** Ids dos achados da régua que dispararam, para auditoria. */
  findings: string[];
}

export interface ActionGain { kind: 'at-least' | 'up-to' | 'per-10k-base'; pct: number; }

export interface SelectedAction {
  n: number;                                   // número mostrado
  id: string;                                  // identificador estável no catálogo
  pillar: Pillar;
  scope: 'claude-code' | 'project';
  risk: 'low' | 'medium' | 'assisted';
  gain: ActionGain | null;
  values: Record<string, number | string>;     // números que entram no texto; `variant` escolhe o texto do achado
  /** Marcada como feita há menos de 14 dias: fica fora da numeração (n = 0) e aparece em "acompanhando". */
  following: boolean;
}

export type Comparison =
  | { state: 'early'; daysLeft: number }
  | { state: 'compared'; before: number | null; after: number | null;
      direction: 'better' | 'worse' | 'same' | 'unknown'; thresholdsChanged: boolean };

export interface DayRecord {
  schemaVersion: 1;
  day: string;                                 // AAAA-MM-DD, dia local
  /** true quando o dia já saiu do histórico do Claude e não será mais recalculado. */
  closed: boolean;
  /** 'measured' = calculado das conversas; 'claude-stats' = só os totais que o Claude guarda. */
  origin: 'measured' | 'claude-stats';
  /** Contagens do próprio Claude para o dia, quando existem (03, seção 2.1). Único dado em dia 'claude-stats'. */
  claudeStats: { messages: number; sessions: number; toolCalls: number } | null;
  /** Vazio em dia de origem 'claude-stats'. */
  byProject: {
    projectId: string;
    calls: number;
    sessions: number;
    costUsd: number | null;
    tokens: TokenCounts;
    byModel: { model: string; calls: number; costUsd: number | null }[];
    longContextCostUsd: number | null;         // chamadas com contexto acima de 150 mil
    rereadExtraCostUsd: number | null;         // G6
    helperCostUsd: number | null;              // agentes auxiliares
    activeMinutes: number | null;
    waitingMinutes: number | null;             // N10
    userPrompts: number;
    deliveries: number;
    reworks: number;
    publishes: number;
    publishesWithoutCheck: number;
    highImpact: { kind: HighImpactKind; count: number; inUnattendedMode: number }[];
    sensitiveFileEdits: number;
    toolResults: number;
    toolFailures: number | null;
  }[];
  sessionsStarted: number;
  startingWeightMedian: number | null;
  sessionsByMode: Record<string, number>;
  overlappingPublishes: number;                // N13
  /** Retrato da configuração e dos projetos, gravado só no dia em que houve medição. */
  snapshot: {
    guards: number; broadRules: number; thirdPartyExtensions: number;
    envFilesTracked: number; secretsLikely: number; thresholdsVersion: number;
  } | null;
  /** Última leitura do limite do plano no dia. */
  planLimits: PlanLimits | null;
  /** Versão da régua com que o dia foi medido; o antes e depois avisa quando muda entre os dois lados. */
  thresholdsVersion: number;
}
```

Como ficou no Marco 7:

- `locale` é `'pt-BR' | 'en'` (M3.6).
- Dia **fecha** quando a leitura do histórico terminou inteira e o dia tem 2 dias ou mais (`CLOSE_AFTER_DAYS`). Dia de hoje e de ontem é medido de novo a cada execução. Dia fechado nunca é trocado; dia aberto é trocado pela medição nova, mas `snapshot` e `planLimits` antigos ficam quando a nova execução não os tem.
- `snapshot` só é gravado em execução **global**: no escopo de projeto o retrato seria só de uma parte. Os dias `claude-stats` entram só onde não há registro.
- No escopo de projeto, `days` traz só a parte do projeto em cada dia.

`SpendMetrics`, `PerformanceMetrics`, `SafetyMetrics`, `ProjectReport`, `OwnInsights`, `ClaudeOwnData`, `PlanLimits` e `HighImpactKind` estão em `04-metricas.md`, junto de cada métrica. `AiBundle` está em `12-analises-com-ia.md`.

O registro diário guarda só o que é preciso para a seção Evolução e para o antes e depois das ações (`05-regua-frases-acoes.md`, seção 6). Métrica que não está nele não tem histórico além do que o Claude ainda guarda.

A interface nunca calcula métrica. Ela só soma registros diários para os gráficos de evolução e escolhe qual `PeriodReport` mostrar.

## 11. Armazenamento local

Única pasta em que o produto escreve: `~/.claudin/` (Windows: `%USERPROFILE%\.claudin\`). A variável `CLAUDIN_HOME` troca o lugar.

```text
~/.claudin/
├── report.html                 último relatório
├── last.json                   último ReportBundle
├── days/AAAA-MM-DD.json        um DayRecord por dia; guarda os 400 mais recentes
├── index.json                  arquivos de conversa já lidos: caminho, tamanho, data, hash
├── cache/files/<hash>.json     FileRecords de cada arquivo de conversa que ainda existe
├── projects.json               projetos encontrados e o nome que o usuário deu a cada um
├── report-anonimo.html         relatório de /claudin anon (o report.html de sempre não muda)
├── actions.json                ações marcadas como feitas, com a data
├── settings.json               idioma, abrir a página, escopo e período padrão (M3.6); consentimento da IA, faixa, tipos desligados, limites (M8)
├── license.json                chave, identificador da ativação, última validação
├── ai/                         rótulos, assuntos, resultados, traduções, achados escondidos, uso
└── errors.log
```

Regras:

- **Fora da pasta `ai/`**, nada aqui tem texto de conversa, código, linha de comando ou valor de segredo. A pasta `ai/` guarda o que a IA escreveu sobre o trabalho do usuário e tem regras próprias (`12-analises-com-ia.md`, seção 9). `last.json` e `report.html` trazem esses textos quando as análises estão ligadas.
- `license.json` tem a chave da licença e **nunca** é copiado para o relatório.
- `cache/files/` só existe para acelerar: pode ser apagado a qualquer momento. Entrada de arquivo que sumiu do histórico do Claude é apagada na sincronização seguinte. A entrada é apagada com `$.fs.remove`, liberado pelo dono (D28) só dentro de `~/.claudin/`, por `io/data-dir.ts` com a trava de caminho (`14`, seção 3.5). Entradas vazias de versões antigas continuam ignoradas.
- `days/` é o histórico do produto. **Dia fechado nunca é recalculado nem apagado** antes dos 400 dias.
- Na primeira execução, o núcleo grava os dias que o histórico do Claude ainda tem (cerca de 30) e, para trás, os totais de `stats-cache.json` com origem `claude-stats` (`03-fontes-de-dados.md`, seção 2.1).
- `$.fs.write` não é atômico **[doc]**. `report.html`, `last.json` e `settings.json` são gravados em `<nome>.tmp` e trocados com `$.fs.rename` (D28, `14`, seção 3.5). Mesmo assim, todo arquivo lido de `~/.claudin/` passa por `JSON.parse` dentro de `try`, e arquivo ilegível é tratado como ausente e refeito.
- Todo arquivo tem `schemaVersion`, para migrar depois.

`$.store` do mod não é usado: os dados precisam valer também para o substituto em Node e para `claude -p`.

## 12. Sincronização e orçamento de tempo

Fatos **[doc]**: um gancho tem limite de **tempo de execução própria** por evento: 40 segundos a partir da versão 2.1.339 e 10 segundos antes dela. O tempo passado dentro de uma chamada da API de mods não conta; o tempo de `JSON.parse` conta. Gancho que estoura o limite é descartado. `$.clock.after(ms, fn)` chama `fn` uma vez, fora de qualquer evento e sem iniciar turno da IA; temporizadores param quando o módulo recarrega.

O histórico de 30 dias pode ter centenas de megabytes, e não se sabe a velocidade do ambiente em que o mod roda. Por isso:

1. **Incremental.** Só arquivo novo ou alterado (tamanho ou data diferentes do `index.json`) é lido. Arquivo alterado é relido inteiro.
2. **Em partes.** `io/read-lines.ts` lê cada arquivo em trechos de até 4 MiB e entrega linhas completas; uma linha pode atravessar vários trechos.
3. **Em passos curtos.** Um passo lê arquivos até gastar **2 segundos** de relógio e devolve o controle. O que já foi lido fica gravado em `cache/files/`.
4. **Dois caminhos em sessão interativa:**
   - *Pouco a ler* (até 20 MB pendentes): o gancho `command.run` faz tudo, gera o relatório, abre e devolve o resumo.
   - *Muito a ler* (primeira vez, ou semanas sem rodar): o gancho devolve na hora "Lendo seu histórico pela primeira vez. O relatório abre sozinho quando terminar." e a leitura continua em passos agendados com `$.clock.after`, com o andamento em `$.ui.status`. Ao terminar: grava o relatório, abre no navegador e avisa com `$.ui.toast` e `$.ui.log`.
5. **Em `claude -p`** (`isInteractive` falso): o gancho lê por até 6 segundos de execução, grava, e devolve o relatório se terminou ou "Li {pct}% do histórico. Rode o comando de novo para continuar." se não terminou.
6. **Sem concorrência.** Uma variável do módulo marca sincronização em andamento; um segundo `/claudin` só responde com o andamento.
7. **Retomável.** Se a sessão fechar no meio, o próximo `/claudin` continua de onde parou.
8. **Sem trabalho escondido.** O mod não lê nada sem o usuário ter rodado o comando. Aquecer o cache no início de cada sessão só entra por decisão do dono (D12), se o Marco 0 mostrar que não há outro jeito, e com aviso ao usuário.
9. **Transparente.** Relatório gerado com leitura incompleta traz `diagnostics.syncIncomplete` e a tela Início avisa.

**As análises com IA vêm depois e não atrasam nada.** O relatório com os números abre primeiro. As chamadas ao modelo rodam em passos agendados, cada uma esperando a resposta (esse tempo de espera não conta no limite do gancho), com os limites de `12-analises-com-ia.md`, seção 7. Em `claude -p`, rodam dentro do próprio comando.

O substituto em Node repete os passos até acabar, sem agendamento.

Metas: segunda execução no mesmo dia em menos de 5 s; primeira execução sobre o histórico do Teste 2 em menos de 30 s no Node. **Medido no Marco 0**: 131 MB/s de relógio (250 MB/s de execução própria) lendo em bytes com retomada exata, sobre cerca de 732 MB; a primeira leitura da janela do Teste 2 cabe num gancho, em menos de 6 s. Os passos curtos continuam valendo para máquinas mais lentas (`formato-observado/mod.md`, seção 6). Se o mod for lento demais para um histórico real (mais de 3 minutos na primeira vez), as saídas estão em `plan.md`, Marco 0.

Leitura eficiente: extrair os campos necessários e descartar a linha; nunca manter conteúdo em memória; só tratar linha gigante sem `JSON.parse` completo se a medição mostrar necessidade.

## 13. Tecnologia e build

| Item | Decisão |
| :- | :- |
| Linguagem | TypeScript, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax`. Imports relativos sem extensão (ver seção 3, item 1) |
| Produto | os arquivos `.ts` de `plugins/claudin/`, carregados direto pelo Claude Code. **Sem empacotador e sem dependência.** Quem instala consegue ler tudo |
| Reserva | se o Marco 0 mostrar que vários arquivos não carregam, ou carregam devagar: empacotar `hooks/register.ts` e `src/` em um único `hooks/register.js` (módulo ES, sem minificar) com esbuild, conferindo que as funções que recebem `$` continuam declaradas com `function` no nível mais alto |
| Interface do relatório | React e TypeScript, compilados pelo Vite em **um** HTML (JavaScript e CSS embutidos). Gráficos em SVG próprios; sem biblioteca de gráfico e sem biblioteca de animação, salvo justificativa em `PROGRESSO.md`. `dev/scripts/embed-template.ts` transforma esse HTML em `src/report/template.generated.ts` |
| Testes | vitest em `dev/` (lógica pura, com o substituto em Node) e `claude plugin test` em `plugins/claudin/tests/` (ligação com o Claude Code, no ambiente real) |
| Rede | só `io/license-http.ts`. Um teste falha se `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource` ou `sendBeacon` aparecer em `plugins/claudin/src/` fora desse arquivo, ou em `report-ui/src/` |
| Modelo | só `io/model.ts`, só com consentimento, só nas faixas `fast` e `balanced`. Um teste falha se `$.model.` aparecer em outro arquivo |
| Processos | só `git` (leitura, com tempo limite), `uname`, `mkdir` e o abridor de arquivos do sistema |
| Node | só na máquina de desenvolvimento (versão 22 ou mais nova) |

Scripts em `dev/package.json`:

| Script | Faz |
| :- | :- |
| `npm run typecheck` | `tsc --noEmit` sobre `plugins/claudin/` e `dev/` |
| `npm test` | vitest: unitários, dourados, privacidade, paridade, análises com o modelo de mentira |
| `npm run test:mod` | `claude plugin test`, rodado de dentro de `plugins/claudin/` |
| `npm run validate` | `claude plugin validate ../plugins/claudin --strict` e conferência das linhas `hooks:`, `calls:` e `env reads:` contra a lista permitida (`dev/scripts/check-mod.ts`) |
| `npm run build` | compila `report-ui`, gera `template.generated.ts`, `prices.generated.ts` e `version.ts` |
| `npm run check` | typecheck + test + test:mod + validate + conferência de que os arquivos gerados estão em dia |
| `npm run probe` | sondagem do formato real (Marco 0) |
| `npm run acceptance` | aceite do Teste 2 contra a amostra local, com as análises com IA desligadas |
| `npm run eval:ai` | avaliação das análises com o modelo de verdade, sobre o conjunto sintético (`12-analises-com-ia.md`, seção 13.1). **Fora do `check`**: gasta o plano do dono e só roda com a decisão D19 |

Em `report-ui/`: `npm run dev` (abre o relatório com um bundle de exemplo de `fixtures/`), `npm run build`, `npm test`.

A versão aparece em três lugares e tem de ser a mesma: `dev/package.json`, `plugins/claudin/.claude-plugin/plugin.json` e `src/version.ts`. `dev/scripts/sync-version.ts` lê do primeiro e escreve nos outros.
