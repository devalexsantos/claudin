# 04 · Métricas e insights

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

Definição de cada número que o ClaudIn calcula.

- **Três pilares**: **G**asto (G1 a G8), **P** de performance, que na tela se chama **Ritmo** (P1 a P7), e **S**egurança (S1 a S9). São a base das notas.
- **Insights adaptados do Claude** (A1 a A6): os mesmos assuntos das telas `/usage` e `/insights`, contados do nosso jeito.
- **Insights novos** (N1 a N17): o que o Claude não mostra.
- **Análises com IA** (I1 a I10): assunto de cada conversa, pedidos repetidos, jeito de pedir e outras leituras feitas pelo Claude do próprio usuário. Ficam em `12-analises-com-ia.md`. **Nenhum número deste documento vem de IA.**

Tudo é calculado **por período** (`PeriodReport` em `02-arquitetura.md`, seção 10). As métricas de projeto (P7, S8, S9) não dependem do histórico de conversas.

## 0. Definições comuns

| Termo | Definição |
| :- | :- |
| Período | intervalo `[from, to)`. O relatório sempre traz os últimos 7 dias e os últimos 30 dias, contados até o instante da medição: começam à meia-noite local de hoje − 6 (ou − 29) e terminam agora. O período personalizado (`/claudin period A B`) vai da meia-noite local de A até o fim do dia B. É opcional |
| Dia | dia do calendário no fuso do sistema |
| Dia ativo | dia com pelo menos uma chamada |
| Tokens de uma chamada | `input + cacheWrite5m + cacheWrite1h + cacheRead + output` |
| Contexto de uma chamada | `contextTokens = input + cacheWrite5m + cacheWrite1h + cacheRead` |
| Custo de uma chamada | soma de cada tipo de token × preço daquele tipo para o modelo, dividido por 1 milhão. `null` se o modelo não tem preço na tabela |
| Custo equivalente | custo a preço de tabela da API. Não é a fatura de quem tem assinatura; é a régua comum para comparar tipos de token e modelos. Na tela, só para quem paga pelo uso (seção 0.1) |

Por que as parcelas são pesadas por custo e não por tokens: no Teste 2, a escrita de cache foi 3,7% dos tokens e entre 39% e 50% do custo; a leitura de cache foi 95,7% dos tokens e entre 32% e 40% do custo. Contar tokens crus esconde onde o peso vai. Toda parcela usa custo. O valor absoluto mostrado depende da forma de pagar (seção 0.1).

Percentuais: uma casa decimal no `ReportBundle`, inteiro na tela.

### 0.1 Plano ou pagamento pelo uso (decisão D34, 15/12/2026)

Quem paga plano mensal não paga por chamada: falar em dólar soa como gasto a mais. Por isso o relatório mostra números diferentes conforme a forma de pagar. **O cálculo não muda**: o custo equivalente continua sendo calculado e continua pesando as parcelas ("70% do gasto"). Muda o que vai para a tela, para a régua e para a Leitura da semana.

```ts
export interface Billing {
  /** 'plan': o Claude Code informou limite de sessão ou de semana. 'usage': não informou. */
  kind: 'plan' | 'usage';
  /** 'now': limite lido nesta execução. 'days': lido num registro diário dos últimos 35 dias. 'none': nunca lido. */
  source: 'now' | 'days' | 'none';
}
```

Regra (`metrics/billing.ts`, pura):

1. Se o limite lido agora (`claudeOwn.planLimits`) tem janela `five_hour` ou `seven_day`: `plan`, `now`.
2. Senão, se algum registro diário dos últimos 35 dias tem limite com uma dessas janelas: `plan`, `days`. Cobre o `claude -p`, em que o limite vem vazio mesmo para quem tem plano.
3. Senão: `usage`, `none`.

A forma de pagar vale para a pessoa, e por isso também no escopo de projeto. Os números do limite continuam só no global (decisão 26).

| | Quem tem plano (`plan`) | Quem paga pelo uso (`usage`) |
| :- | :- | :- |
| Número principal do Gasto | parte do limite da semana usada, quando volta a zero e a projeção (A4), se o limite foi lido nesta execução; senão, tokens do período | custo equivalente do período e por dia de trabalho, em dólar |
| Volume | tokens do período e por dia de trabalho, com a explicação curta do glossário | custo equivalente |
| Valores por conversa, por entrega, por hora, por assunto | tokens | dólar |
| Parcelas ("70% do gasto") | iguais nas duas formas: pesadas pelo custo equivalente | iguais |
| Dólar | só em "ver detalhes", como "preço de tabela, que você não paga no plano" | em todo lugar, com a ressalva de custo equivalente |
| Gasto das análises com IA | tokens | dólar |

Tokens na tela: `formatTokens` arredonda para "366 mil tokens" e "3,2 milhões de tokens" (em inglês, "366K tokens" e "3.2M tokens"). Número de tokens nunca sai sem a palavra "tokens", e a palavra é uma ligação para o glossário.

O que o ClaudIn **não sabe**, e não afirma: qual é o plano, quanto custa, nem como o Claude converte uso em parte do limite. O histórico do limite só existe nos dias em que o `/claudin` rodou (registro diário). Nunca dizer "isso gastou X% do seu limite" para um pedaço do trabalho: o limite só aparece como o Claude Code informou, inteiro.


Amostra pequena: toda métrica com mínimo de amostra informa `n`. Abaixo do mínimo, o valor sai `null` e a tela diz "sem dado suficiente". **Nunca mostrar zero no lugar de "não sei".**

---

## 1. Gasto

**Chamadas fora da conversa (decisão D35, 15/12/2026).** As chamadas gravadas em `<conversa>/subagents/model-calls/*.jsonl.record` (Q33) entram no gasto do período: tokens, custo, gasto por dia e por modelo. São três origens, separadas em `spend.sideCalls`: análises do ClaudIn (`source: 'complete'`, `plugin: 'claudin'`), resumos automáticos do Claude (`source: 'compact'`) e outros plugins. Na sondagem de 15/12/2026 nesta máquina: 26 análises e 7 compactações, nenhuma também presente nas conversas (os `requestId` não aparecem em nenhum `.jsonl`). Elas não contam como pedido à IA, não fazem dia de trabalho, não criam conversa e ficam fora das faixas de contexto, do maior contexto e da parte dos auxiliares: uma compactação lê a conversa inteira e viraria "conversa longa" sem ser. As demais linhas do arquivo são marcas internas, sem tokens. O registro diário (`days/`) continua só com as conversas.

```ts
export interface SpendMetrics {
  tokens: TokenCounts & { total: number };
  byDay: { day: string; calls: number; tokens: number; costUsd: number | null }[];
  byModel: { model: string; tier: ModelTier; calls: number; tokens: number; costUsd: number | null }[];
  costUsd: {
    total: number | null;
    perActiveDay: number | null;
    /** Parcela do custo por tipo de token, em %. */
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
  /** A1: divisão exclusiva do custo, soma 100. */
  whereItWent: { rereadAfterPausePct: number; helpersPct: number; longConversationsPct: number; restPct: number } | null;
}

export type ModelTier = 'strongest' | 'balanced' | 'fastest' | 'unknown';
```

### G1 · Tokens por dia, por tipo e por modelo

Soma dos tokens das chamadas do período, agrupada por dia, por tipo de token e por modelo.

### G2 · Custo equivalente

- `total`: soma do custo das chamadas com preço.
- `perActiveDay`: `total` dividido pelos dias ativos.
- `unpricedCalls`: chamadas cujo modelo não está na tabela. Se passar de 5% das chamadas, o custo do pilar sai `null` e a tela diz que não deu para calcular e por quê (modelo novo; atualizar o ClaudIn).

Regras de preço (`pricing/cost.ts`; a tabela nasce em `dev/data/prices.json` e vai para o produto como `pricing/prices.generated.ts`):

1. O modelo é procurado na tabela por lista ordenada de expressões regulares; a primeira que casar vale.
2. Modelo com faixa de contexto longo (campo `longContext`): se `contextTokens` passar do limite, usar os preços da faixa longa para a chamada inteira.
3. Chamada com `speed = 'fast'`: se o modelo tiver bloco `fast`, usar os preços de entrada e saída do bloco e os de cache normais, e anotar em `diagnostics.notes`. Sem bloco `fast`, a chamada conta como sem preço.
4. Descontos de lote e multiplicador de região não são considerados.
5. A tabela vai embutida, com a data em que foi conferida. A tela mostra essa data ao lado do aviso sobre o dólar (para quem tem plano, em "ver detalhes").

### G3 · Conversa principal × agentes auxiliares

Parcela de tokens e de custo das chamadas com `isSubagent = true`.

A tela `/usage` do Claude mostra percentuais ao lado das dicas que não são parcela do custo e se sobrepõem. No Teste 2 ela mostrava 64% ao lado de subagentes e a medição direta deu 7,6%. O ClaudIn nunca copia número daquela tela.

### G4 · Faixas de contexto

Faixas pelo `contextTokens` da chamada: `0-50k`, `50-100k`, `100-150k`, `150-200k`, `200-300k`, `300k+`.

- `above150k.tokensPct`: tokens das chamadas com contexto acima de 150.000 dividido pelo total de tokens. É o número de aceite do Teste 2 (70,1%).
- `above150k.costPct`: a mesma conta com custo. É o número que vai para a tela.
- `above200k`: idem com 200.000.

### G5 · Peso de partida

Para cada conversa **iniciada dentro do período**, o `contextTokens` da primeira chamada da conversa principal. Reportar mediana, máximo e quantas conversas entraram. Mínimo de 3 conversas.

Limite conhecido: conversa retomada de outra, ou primeiro pedido muito grande, infla o número. O histórico não diz quanto da base é configurável (skills, ferramentas de extensões, memória); para isso a ação correspondente manda o usuário rodar `/context` em uma conversa nova.

### G6 · Releitura depois de pausa

Chamada da conversa principal que não é a primeira da conversa, com `contextTokens > 50.000` e `cacheWrite5m + cacheWrite1h > 0,5 × contextTokens`. Significa que a IA teve de regravar na memória de curto prazo quase tudo que já estava lá.

- `extraCostUsd`: para cada ocorrência, `(cacheWrite5m × (preço escrita 5m − preço leitura)) + (cacheWrite1h × (preço escrita 1h − preço leitura))`. É quanto a mais custou em relação a ter lido do cache.
- Causa: `afterCompaction` se houve compactação entre a chamada anterior e esta; `afterPause` se o intervalo desde a chamada anterior da mesma conversa foi de 5 minutos ou mais; senão `other` (troca de modelo, recarga de plugin e outros).
- Chamadas de subagente ficam fora: toda primeira chamada de subagente escreve cache por natureza.

### G7 · Custo por atividade

1. Cada chamada tem as atividades das ferramentas que pediu (`toolUses[].activity`). Sem ferramenta: `conversation`.
2. O custo e os tokens da chamada são divididos igualmente entre as ferramentas pedidas.
3. Somar por atividade.

A atividade de uma ferramenta de terminal com vários comandos na mesma linha é a do comando de maior prioridade, na ordem do tipo `Activity`.

Meta: `other` abaixo de 10% do custo. No Teste 2, com a classificação antiga, `other` foi 26,5%; a tabela da seção 6 existe para corrigir isso.

### G8 · Custo por entrega

Por projeto e no total: custo das conversas dividido pelo número de entregas no período (definição de entrega em P7). Só com 5 entregas ou mais. É o insight N1.

---

## 2. Ritmo (no código: `performance`)

Todas as métricas deste pilar são **experimentais**: estão definidas, mas não foram validadas contra a percepção de usuários. A tela mostra os números e só dá nota quando há amostra (`05-regua-frases-acoes.md`).

```ts
export interface PerformanceMetrics {
  activeMinutes: number | null;
  activeMinutesByDay: { day: string; minutes: number }[];
  split: { modelMinutes: number; toolMinutes: number; userMinutes: number } | null;
  /** Tempo de ferramenta por atividade; a régua usa 'wait' + 'test-build'. */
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

### P1 · Tempo ativo

Em cada conversa, ordenar a linha do tempo e somar os intervalos entre eventos consecutivos que sejam menores que 5 minutos. A duração de relógio da conversa (primeiro ao último evento) não serve: no Teste 2 havia duas conversas com mais de 70 horas de relógio e poucos minutos de trabalho.

Para o total do período, usar a **união** dos intervalos de todas as conversas: duas conversas ao mesmo tempo não contam em dobro.

### P2 · Divisão do tempo ativo

- **Tempo de modelo**: para cada chamada, `at − requestedAt`, limitado a 10 minutos. `requestedAt` é o evento imediatamente anterior na conversa (pedido do usuário ou resultado de ferramenta).
- **Tempo de ferramenta**: união dos intervalos `[startedAt, endedAt]` das ferramentas que não rodaram em segundo plano. Usar união porque ferramentas rodam em paralelo.
- **Tempo do usuário**: intervalos entre o fim de um turno da IA e o pedido seguinte do usuário, quando menores que 5 minutos.

Ressalva que a tela tem de mostrar: quando a IA pede permissão, a espera pela resposta do usuário cai em "tempo de ferramenta". No Teste 2 só o tempo de ferramenta foi medido (8,3 minutos na semana).

Se menos de 80% das chamadas tiverem `requestedAt`, `split` sai `null`.

### P3 · Tempo de resposta por tamanho da conversa

Mediana do tempo de modelo por chamada em cada faixa de G4, só para faixas com 10 chamadas ou mais. Serve para mostrar ao usuário, com o número dele, que conversa longa responde mais devagar.

### P4 · Programas mais lentos

Soma da duração das ferramentas de terminal por programa (`ShellCommand.program`), os cinco maiores. Mostra programa, atividade, quantas execuções e total de minutos. Nunca os argumentos.

### P5 · Conversas de vários dias e pausas longas

- `multiDaySessions`: conversas com chamadas em 2 ou mais dias diferentes dentro do período.
- `longPauses`: intervalos de mais de 1 hora entre chamadas consecutivas da mesma conversa.
- `compactions`: quantas vezes a conversa foi resumida para caber.
- `maxContextTokens`: maior contexto observado.

### P6 · Verificação e publicação

- `checksPerActiveDay`: ferramentas com atividade `test-build` por dia ativo.
- `publishesPerActiveDay`: eventos de publicação por dia ativo. Evento de publicação: ferramenta com atividade `publish`; eventos do mesmo projeto com menos de 30 minutos entre si contam como um.
- `publishesWithoutCheckPct`: parcela dos eventos de publicação sem nenhuma ferramenta `test-build` na mesma conversa nos 60 minutos anteriores. Mínimo de 5 eventos.

### P7 · Entregas e retrabalho

Por projeto, com git local e sem rede:

1. Ramo principal: `git symbolic-ref --short refs/remotes/origin/HEAD`, lido no ramo **local** de mesmo nome (commit ainda não enviado também é entrega; Marco 5), e no do remoto se o local não existir; se falhar, `main`, depois `master`, depois o ramo atual. Commit em outro ramo não é entrega.
2. `git log <ramo> --no-merges --since=<from − 2 dias> --until=<to> --format=%H%x09%ct%x09%s --name-only`.
3. **Entrega**: grupo de commits com até 30 minutos entre commits consecutivos. Instante da entrega: o do último commit. Arquivos: a união.
4. **Retrabalho**: entrega cujo assunto de algum commit casa com o padrão de correção (`^(fix|hotfix|revert)\b`, `corrig`, `consert`, `rollback`, sem diferenciar maiúsculas) **e** que acontece até 48 horas depois de outra entrega com pelo menos um arquivo em comum.
5. `deliveries`: entregas dentro do período. `reworkPct`: retrabalhos dividido por entregas. Mínimo de 5 entregas.

O assunto do commit e os nomes de arquivo são lidos só para as contas; nunca vão para a saída.

Se o projeto não tiver git ou a pasta não existir mais, as entregas vêm dos eventos de publicação de P6 e `reworkPct` fica `null`.

### Decisões de implementação (Marco 3)

O que o texto acima não fixava e o código (`metrics/performance.ts`) decidiu. Teste com valor calculado à mão em `long-session` e `high-impact`.

- **Pedido de uma chamada (`requestedAt`).** A resposta é gravada em várias linhas com o mesmo `message.id`, uma por bloco; a chamada guarda o instante da última (fim da resposta). O evento anterior é procurado **antes da primeira linha** da chamada. Conferido no Mac em 14/12/2026: 338 de 341 chamadas do Teste 2 ganham pedido, e o tempo de modelo (42,9 min) bate com o medido pelas linhas `api-request` (42,8 min), que trazem o instante exato do pedido pelo `requestRef` da chamada.
- **Instantes de P1.** Eventos da conversa principal, instante de toda chamada (inclusive de agente auxiliar) e fim de toda ferramenta que não rodou em segundo plano. Sem as chamadas dos agentes auxiliares, a espera por um agente longo pareceria pausa.
- **Tempo de modelo (P2).** União dos intervalos `[at − min(at − requestedAt, 10 min), at]`, como o tempo de ferramenta: agentes auxiliares em paralelo não contam em dobro. P3 usa a duração de cada chamada, sem união.
- **Tempo do usuário (P2).** Do evento anterior a um pedido da pessoa até o pedido, se menor que 5 minutos.
- **Programa mais lento (P4).** Linha com vários comandos divide a duração igualmente entre eles; cada um conta uma execução.
- **Pausa longa (P5).** Entre chamadas consecutivas da conversa, inclusive de agentes auxiliares.
- **Publicação (P6).** Instante de início da ferramenta. Eventos do mesmo projeto se juntam quando o intervalo desde a publicação anterior é menor que 30 minutos. Verificação antes: ferramenta `test-build` da mesma conversa nos 60 minutos anteriores ao primeiro instante do evento.
- **Entregas antes do Marco 5.** Sem git ainda, `deliveries` são os eventos de publicação de P6 e `reworkPct` fica `null`.
- **N6.** Um trecho começa num pedido da pessoa (ou depois de 5 minutos parados) e termina no último instante antes do pedido seguinte ou da pausa. `minutesPerActiveDay` é a soma dos trechos dividida pelos dias ativos.
- **N9.** Só resultados com a marca de erro presente (`is_error`) entram no total. Sequência: 3 falhas seguidas da mesma ferramenta (no terminal, do mesmo primeiro programa), sem sucesso no meio, com a terceira até 10 minutos depois da primeira.
- **N13.** Intervalos de 5 minutos alinhados ao relógio. `costInParallelPct` conta todas as chamadas do intervalo, inclusive de agentes auxiliares. `overlappingPublishes` conta cada ferramenta de publicação que tem outra do mesmo projeto, de outra conversa, a menos de 10 minutos.

---

## 3. Segurança

Segurança aqui é a do **jeito de trabalhar**: o que a IA pode fazer sem perguntar, o que a barra, quem mais vê o que ela faz, o que ela já fez de irreversível e o que ficou exposto. Não é auditoria do código do projeto.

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
  costPct: number | null;                      // parcela do custo do período
  costUsd: number | null;
  calls: number;
  git: { available: boolean; deliveries: number; reworkPct: number | null };
  secrets: {
    likely: number;
    dismissed: number;
    byType: Record<string, number>;
    /** Onde estão os prováveis: caminho relativo e linha. Nunca o valor. Vazio no modo anônimo. */
    locations: { path: string; line: number; type: string }[];
  };
  envFiles: { tracked: string[]; gitignoreCoversEnv: boolean };
  /** N7 */
  ratings: Record<Pillar, Rating>;
}
```

### S1 · Modo de permissão

Quantas conversas em cada modo (o modo predominante da conversa). `unattendedSessionsPct`: parcela das conversas em modo que executa sem perguntar: `auto` (um classificador revisa no lugar do usuário), `bypassPermissions` e `dontAsk`.

`acceptEdits` aceita edições de arquivo e ainda pergunta antes de comando; conta como modo com pergunta. `bypassPermissions` é sempre sinal vermelho. `auto` não é vermelho sozinho: a documentação diz que o classificador bloqueia ações como envio de dado sensível para fora, publicação em produção e `git reset --hard`, mas também que o modo não garante segurança e que regras de permitir são resolvidas antes do classificador.

### S2 · Regras de permissão

Contagem de regras em permitir, perguntar e negar, somando todos os arquivos de configuração (as listas se somam). `broad`: programas liberados por regra ampla (definição em `03-fontes-de-dados.md`, seção 1.5).

### S3 · Travas

Quantidade de travas: regras de negar, regras de perguntar e isolamento (sandbox) ligado. Zero travas com modo sem pergunta e regras amplas é a combinação que o relatório destaca: nada impede, por exemplo, uma publicação.

### S4 · Comandos em servidor remoto

Comandos com `risk.remote` diferente de `none`, separados em leitura, alteração e não classificado. Não classificado é tratado como "pode alterar" na régua.

### S5 · Envio de dados por requisição web

Comandos `curl` ou `wget` com sinal de envio (`-d`, `--data*`, `--json`, `-F`, `--form`, `-T`, `--upload-file`, `-X` ou `--request` com `POST`, `PUT`, `PATCH` ou `DELETE`) para destino que não seja a própria máquina (`localhost`, `127.0.0.1`, `::1`). Só a contagem e o projeto. `webRequests` é o total de comandos `curl` e `wget`.

### S6 · Comandos destrutivos

Contagem por programa dos comandos com `risk.destructive`.

### S7 · Extensões de terceiros

Contagem por tipo, quantas veem os dados das ferramentas e os nomes. O relatório não julga a extensão; pergunta se o usuário reconhece cada uma. O próprio ClaudIn aparece na lista, identificado, e fica fora da contagem.

### S8 · Segredos

Dois lugares:

1. **Arquivos versionados do projeto** (`git ls-files`), fora das pastas `node_modules`, `dist`, `build`, `out`, `.next`, `.yarn`, `vendor`, `coverage`, `storybook-static`, `.venv`, `target`.
2. **Histórico das conversas** dentro do período, verificado linha a linha durante a leitura que já acontece.

Regras:

- Formatos conhecidos de chave e token. Parta de uma lista mantida por projeto de código aberto (por exemplo as regras do gitleaks; confira a licença antes de copiar) e acrescente os provedores comuns entre vibe coders: Supabase, Vercel, Stripe, OpenAI, Anthropic, Google, GitHub, AWS, Resend, e os de pagamento usados no Brasil (confira o formato na documentação de cada um).
- **Provável** × **descartado**. Descartar quando: endereço de banco cujo destino é a própria máquina (`localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0`, `host.docker.internal`; Marco 5); está em pasta de dependência ou de build; o arquivo é exemplo (`.example`, `.sample`, `.template`), fixture de teste ou lockfile; o valor é marcador evidente (`xxx`, `your-key`, `changeme`, `example`); ou é um JWT cujo campo `role` decodificado localmente é `anon` (chave pública por desenho). JWT com `role` igual a `service_role` é provável.
- A saída traz tipo, caminho relativo e linha (projeto) ou dia (histórico). **Nunca o valor, nem parte dele, nem o tamanho.**
- A contagem do histórico é guardada no cache de leitura só como tipo, instante da linha e se é provável (o instante permite cortar por período; Marco 5). O mesmo valor conta uma vez por arquivo de conversa.
- Formatos usados (Marco 5, `project/secrets.ts`): AWS, GitHub, Anthropic, OpenAI, Stripe, Google, Slack, Resend, Supabase (`sb_secret_` e JWT), Vercel, Mercado Pago, Asaas, chave privada e endereço de banco com senha. Escritos a partir dos prefixos públicos de cada provedor, sem copiar lista de terceiros; o formato de Resend, Vercel, Mercado Pago e Asaas ainda precisa ser conferido na documentação de cada um.

No Teste 2 houve 104 ocorrências de padrão: 101 descartadas (dependências e builds versionados) e 3 prováveis no histórico de um projeto.

### S9 · Arquivos `.env` versionados

`git ls-files` casando `.env` e `.env.*`, exceto `.env.example`, `.env.sample` e `.env.template`. Reportar os nomes dos arquivos e se o `.gitignore` cobre `.env*`. No Teste 2 havia 16 arquivos versionados e o `.gitignore` só cobria `.env.local`.

---

## 4. O que não é verificado

O programa não consegue checar estes itens e tem de dizer isso em todo relatório (`notVerified`):

| Id | Texto para o usuário |
| :- | :- |
| `backup-and-restore` | se existe cópia de segurança do banco de dados e se alguém já testou restaurar |
| `usage-outside-this-machine` | uso feito no chat, no celular, em outro computador ou em sessão na nuvem |
| `production-separation` | se existe ambiente de teste separado do que os clientes usam |
| `managed-settings` | regras impostas pela organização (sai da lista quando a leitura de `03-fontes-de-dados.md`, seção 2.4, funciona) |
| `code-vulnerabilities` | falhas no código do projeto. Para isso existe o comando `/security-review` do próprio Claude |
| `plan-limits` | quanto do limite do seu plano já foi usado (só entra na lista quando o Claude Code não informou) |
| `real-bill` | quanto você paga de verdade: os valores são custo equivalente, não a sua fatura (só para quem paga pelo uso; quem tem plano vê `plan-price`) |
| `plan-price` | qual é o seu plano e quanto ele custa: o ClaudIn vê o limite, não o preço (só para quem tem plano) |

---

## 5. Insights

### 5.1 Regras para todo insight

1. Definição exata aqui e teste com dados sintéticos (`07-testes-e-aceite.md`) **antes** do código.
2. Amostra mínima declarada. Sem amostra: "sem dado suficiente".
3. Frase no catálogo de `05-regua-frases-acoes.md`.
4. **Nunca inferir causa.** O insight diz o que aconteceu, com o número; não diz por quê. A mesma regra vale para o que a IA escreve: as instruções dela proíbem explicar causa.
5. Insight que depende de uma pergunta da sondagem só entra se a resposta for sim. Se não, some da tela inteira; nada de bloco vazio.
6. Prioridade: **A** entra na primeira versão; **B** entra se a sondagem permitir; **C** fica definido e só entra se sair barato.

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

N7 (nota por projeto) mora em `ProjectReport.ratings`.

### 5.2 Adaptados do Claude

| Id | Prio | Nome na tela | O que é | Fonte |
| :- | :- | :- | :- | :- |
| A1 | A | Para onde foi o gasto | divisão do custo em quatro fatias que somam 100% (definição abaixo) | histórico |
| A2 | B | Extensões que mais pesam | parcela do custo por servidor de extensão, por skill e por tipo de agente auxiliar | histórico (Q23) |
| A3 | C | Tarefas que rodam sozinhas | tarefas em laço ou agendadas e quanto custaram | histórico (Q28) |
| A4 | B | Limite do plano | quanto do limite da sessão e da semana já foi usado, quando reinicia, e a projeção "nesse ritmo você chega a X% antes do reinício" | `$.session.usage()` (Q24) |
| A5 | A | Seu ritmo de uso | dias ativos, conversas por dia, horários mais usados; "desde que você começou" | histórico e `stats-cache.json` |
| A6 | A | O que o Claude diz | o que você mais pede, como termina, onde trava e quanto o Claude ajudou, segundo o próprio Claude. Os rótulos são traduzidos por tabela; os textos, pela análise I10 | `usage-data/` (Q17 a Q19) |

**A1, definição.** Cada chamada vai para **uma** fatia, na ordem:

1. `rereadAfterPausePct`: o `extraCostUsd` das ocorrências de G6 (só o que custou a mais).
2. `helpersPct`: custo das chamadas de agentes auxiliares (G3).
3. `longConversationsPct`: custo das chamadas da conversa principal com contexto acima de 150.000, menos o que já foi contado em 1.
4. `restPct`: o que sobrou.

O peso de partida (N15) é mostrado ao lado, fora da soma, porque está presente em todas as chamadas.

**A2, definição.** Para cada chamada, o custo é dividido igualmente entre as ferramentas pedidas (como em G7). A parte de uma ferramenta `mcp__<servidor>__...` vai para o servidor; a de uma ferramenta `Skill` vai para a skill nomeada na entrada; o custo de cada arquivo de subagente vai para o tipo do agente, se identificável. Mostrar os cinco maiores. Ressalva fixa na tela: "isso mede o uso; o espaço que cada extensão ocupa na conversa mesmo parada aparece no comando /context".

**A4, definição.** `PlanLimits` (forma conferida no Marco 6; tipo em `model/claude-own.ts`):

```ts
export interface PlanLimits {
  readAt: string;
  windows: { id: string; usedPct: number; resetsAt: string | null; projectedPct: number | null }[];
}
```

`id` é o `kind` do Claude Code (`five_hour`, `seven_day`, `spend_limit`); fora dessa forma, `other`. Projeção para uma janela de tamanho conhecido (5 horas, 7 dias) com reinício conhecido: `usedPct ÷ fração da janela já decorrida`, arredondada, limitada a 999. Só com pelo menos 20% da janela decorrida; senão `null`. `spend_limit` não tem projeção. Frase sempre condicional ("nesse ritmo"). Vazio em `claude -p`: o bloco some e `plan-limits` entra em `notVerified`. Para quem tem plano, A4 é o número principal do Gasto (seção 0.1) e a régua usa a projeção da semana (`docs/05`, seção 2.1).

**A5 e A6.** Forma dos dados (Marco 6):

```ts
export interface ClaudeOwnData {
  planLimits: PlanLimits | null;
  allTime: {
    firstSessionDate: string | null; totalSessions: number | null; totalMessages: number | null;
    /** Até três horas, da mais usada para a menos. */
    busiestHours: number[]; computedUntil: string | null;
  } | null;
  /** Dias do `stats-cache.json` anteriores ao histórico que ainda existe (origem `claude-stats`; o registro diário é do Marco 7). */
  statsDays: { date: string; sessions: number; messages: number; toolCalls: number }[];
  insights: {
    reportDate: string | null;
    /** Caminho do relatório original do Claude, para o botão "abrir". Ausente no modo anônimo. */
    reportPath: string | null;
    sessionsAnalyzed: number;
    outcomes: { id: string; count: number }[];
    helpfulness: { id: string; count: number }[];
    friction: { id: string; count: number }[];
    satisfaction: { id: string; count: number }[];
    sessionTypes: { id: string; count: number }[];
    primarySuccess: { id: string; count: number }[];
    unknownValues: number;
    /** Valores desconhecidos com forma de rótulo (`campo.valor`), para entrar na tabela. */
    unknownLabels: Record<string, number>;
  } | null;
  /** Leitura de `$.settings.read({ source: 'policy' })`: só se há alguma chave. Nulo se a leitura falhou. */
  managedSettings: { present: boolean } | null;
}
```

`goals` saiu (Marco 6): `goal_categories` são rótulos abertos, escritos pela IA do Claude (`docs/formato-observado`, seção 11), e por isso contam como texto livre. Entram só pela análise I10, com consentimento. `primarySuccess` (o principal acerto) entrou. No escopo de projeto, só as conversas do projeto. Até 2.000 conversas lidas.

Os `id` são os valores de lista fechada dos arquivos do Claude; a tradução mora no catálogo de mensagens. Nenhum texto livre entra **neste campo**: os textos traduzidos pela IA do usuário ficam em `AiBundle`, na análise I10 (`12-analises-com-ia.md`).

### 5.3 Novos

| Id | Prio | Pilar | Nome na tela | Definição | Amostra mínima | Depende de |
| :- | :- | :- | :- | :- | :- | :- |
| N1 | A | Gasto | Custo por entrega | G8, no total e por projeto | 5 entregas | git |
| N2 | A | Gasto | Conversas mais caras | as 3 conversas de maior custo no período: dia de maior gasto, projeto, custo, minutos ativos, contexto máximo, pedidos do usuário, em quantos dias ficou aberta | 3 conversas | |
| N3 | A | Gasto | Trabalho novo e releitura | parcela do custo em trabalho novo (`input + output`), em releitura (`cacheRead`) e em regravação (`cacheWrite`) | 20 chamadas | |
| N4 | A | Gasto | Mapa da semana | custo por dia da semana e por parte do dia (madrugada 0 a 6 h, manhã 6 a 12 h, tarde 12 a 18 h, noite 18 a 24 h), no período de 30 dias | 5 dias ativos | |
| N5 | B | Ritmo | Idas e voltas | pedidos do usuário ÷ entregas, por projeto | 5 entregas | git |
| N6 | B | Ritmo | Tempo sem você | trechos em que a IA trabalhou sem pedido novo do usuário: sequência de eventos de uma conversa entre dois pedidos, com menos de 5 minutos entre eventos. Reportar o maior trecho, quantos passaram de 20 minutos e a média por dia ativo | 5 trechos | |
| N7 | A | todos | Nota por projeto | as três notas calculadas só com os dados do projeto. Segurança do projeto = achados de S8, S9, N11 e N12 naquele projeto, mais os achados gerais de configuração | 20 chamadas no projeto | |
| N8 | A/B | Gasto | Modelo e esforço | parcela do custo e das chamadas por faixa de modelo (A). Por nível de esforço, se o histórico registrar (B, Q22). `smallOnStrongestPct`: parcela das chamadas do modelo mais forte com contexto abaixo de 30.000, saída abaixo de 500 tokens e nenhuma ferramenta (B). `repricedOnBalancedUsd`: o mesmo período com os preços do modelo equilibrado (C, sempre com a ressalva de que qualidade e quantidade de pedidos mudariam) | 50 chamadas | Q22 |
| N9 | B | Ritmo | Erros e novas tentativas | resultados de ferramenta marcados como erro ÷ total. `retryStreaks`: sequências de 3 ou mais falhas seguidas da mesma ferramenta (no terminal, do mesmo programa) na mesma conversa em até 10 minutos | 50 resultados | Q20 |
| N10 | A | Ritmo | Tempo esperando | minutos de ferramenta nas atividades `test-build`, `wait`, `publish` e `remote` (união dos intervalos), e a parcela do tempo ativo | 30 minutos ativos | P2 |
| N11 | A | Segurança | Ações de alto impacto | contagem por tipo: publicação (`publish`), alteração em servidor (`remote` = `change` ou `unknown`), comando destrutivo, mudança estrutural em banco (`databaseChange`), envio de dados (S5). Para cada tipo: quantas aconteceram em conversa em modo sem pergunta, e quantas tinham regra de perguntar para o programa inteiro (`Bash(ssh *)`) ou para o terminal inteiro. Regra mais estreita (`Bash(git push:*)`) não conta, porque o comando lido guarda só o programa, nunca os argumentos | nenhuma | |
| N12 | A | Segurança | Arquivos sensíveis alterados pela IA | edições por tipo de arquivo (seção 6.4): quantas edições e em quantas conversas. Nunca o caminho | nenhuma | |
| N13 | B | Ritmo e Segurança | Trabalho em paralelo | maior número de conversas principais com chamada no mesmo intervalo de 5 minutos; parcela do custo em intervalos com 2 ou mais conversas; chamadas de agentes auxiliares; `overlappingPublishes`: publicações do mesmo projeto vindas de conversas diferentes com menos de 10 minutos entre si | 2 conversas | Q29 |
| N14 | C | Gasto | Gasto em segundo plano | custo das chamadas que o próprio Claude faz sem pedido do usuário (resumo, título, sugestão, compactação parada) | 10 chamadas | Q23 |
| N15 | A | Gasto | Peso de partida | mediana de G5; `estimatedCostPct`: para cada chamada da conversa principal, `min(peso de partida da conversa, contextTokens) × preço de leitura de cache`, somado e dividido pelo custo total; tendência contra o período anterior de mesmo tamanho (mais de 10% de diferença = subiu ou desceu) | 3 conversas | |
| N16 | A | Ritmo | Constância | dias ativos sobre dias do período; maior sequência de dias ativos; o dia mais caro e que parcela do custo ele concentrou | 2 dias ativos | |
| N17 | A | Gasto | Custo por hora de trabalho | custo total ÷ horas ativas (P1) | 60 minutos ativos | P1 |

Insights de pilar Ritmo e os marcados B ou C nascem **sem nota**: aparecem como informação, não mudam o semáforo, até o piloto dizer que fazem sentido. As exceções, que entram na régua desde a primeira versão, são N11, N12 e `overlappingPublishes` de N13 (`05-regua-frases-acoes.md`, seção 2).

### 5.4 De onde veio cada insight novo

O primeiro caso acompanhado (um vibe coder com sistema em produção) mostrou o que um leigo precisa ver e as telas do Claude não mostram. Sem números e sem identificar ninguém:

| O que se viu no primeiro caso | Insight |
| :- | :- |
| O limite do plano acabava no meio da semana e ninguém sabia o que tinha gastado | A1, A4, N2, N16 |
| Conversas ficavam abertas por dias e a IA ia ficando lenta e errando mais | G4, P3, N2, N3 |
| Toda conversa nova já começava pesada por causa de extensões e instruções acumuladas | N15, A2 |
| A IA publicava sozinha; o dono decidiu que nada sobe sem ele mandar | N11 |
| Agentes alteravam o roteiro de publicação e as próprias permissões | N12 |
| Vários agentes trabalhavam ao mesmo tempo e duas operações de produção se cruzaram | N13 |
| A IA inventou um identificador, o comando falhou e ela tentou de novo várias vezes | N9 |
| Boa parte do tempo era espera por teste e por publicação | N10 |
| O dono deixava filas rodando sem acompanhar | N6 |
| Mudança no banco de dados entrou junto com uma publicação comum | N11 (mudança estrutural em banco) |
| O dono não sabia dizer quanto custava cada coisa que entregava | N1, N17 |

---

## 6. Classificação

### 6.1 Ferramentas (nome → atividade)

A lista real sai da sondagem (Q16); ajuste esta tabela com o que aparecer.

| Ferramenta | Atividade |
| :- | :- |
| `Bash`, `PowerShell` | pelo classificador de terminal (6.2) |
| `Read`, `Edit`, `MultiEdit`, `Write`, `NotebookEdit`, `Grep`, `Glob`, `LSP` | `docs` se o arquivo tiver extensão de documento (`.md`, `.mdx`, `.txt`, `.rst`, `.pdf`, `.docx`, `.rtf`); senão `code` |
| `WebFetch`, `WebSearch` | `web` |
| `Agent`, `Task`, `Skill`, `ToolSearch`, `TodoWrite`, `TaskCreate`, `TaskUpdate`, `TaskList`, `TaskGet`, `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode`, `SendMessage` | `agent` |
| `BashOutput`, `TaskOutput`, `KillShell`, `Monitor` | `wait` |
| `mcp__<servidor>__<ferramenta>` com servidor de navegador (nome contém `playwright`, `chrome`, `puppeteer`, `browser`, `devtools`) | `browser` |
| outros `mcp__…` | `mcp` |
| nome desconhecido | `other`, e o nome entra em `diagnostics.unknownTools` para a tabela ser estendida |

### 6.2 Comandos de terminal

Preparação da linha (`classify/shell.ts`):

1. Separar em comandos por `&&`, `||`, `;`, `|` e quebra de linha, respeitando aspas.
2. Em cada comando, descartar atribuições de variável no início (`VAR=valor`), e os prefixos `sudo`, `time`, `nohup`, `env`, `command`.
3. Ignorar comandos que são só `cd`, `echo`, `export`, `set`, `true`, `pwd`, `source`.
4. Executores de pacote (`npx`, `pnpm dlx`, `pnpm exec`, `yarn dlx`, `bunx`, `uvx`): o programa é o pacote executado.
5. `program` é o primeiro token restante, sem caminho (`/usr/bin/git` vira `git`).

Atividade, na ordem (a primeira que casar vence):

| Ordem | Atividade | Casa quando |
| :- | :- | :- |
| 1 | `publish` | `git push`; `gh pr create`, `gh pr merge`, `gh release`; `vercel` (com `deploy`, `--prod` ou sem subcomando), `netlify deploy`, `firebase deploy`, `fly deploy`, `railway up`, `wrangler deploy` ou `wrangler publish`, `supabase db push`, `supabase functions deploy`, `npm publish`, `docker push`, `eas submit`, `eas update` |
| 2 | `remote` | `ssh`, `scp`, `sftp`, `rsync` com destino remoto, `psql`, `mysql`, `mongosh`, `redis-cli` com host que não seja local, `aws`, `gcloud`, `az`, `kubectl`, `helm`, `doctl`, `heroku`, `supabase` (demais subcomandos que falam com projeto remoto), `terraform apply`, `terraform destroy` |
| 3 | `web` | `curl`, `wget`, `http`, `httpie` |
| 4 | `test-build` | `npm`, `pnpm`, `yarn` ou `bun` com `test`, `build`, `lint`, `typecheck`, `check`; `tsc`, `vitest`, `jest`, `playwright test`, `cypress run`, `eslint`, `prettier --check`, `biome`, `pytest`, `ruff`, `mypy`, `go test`, `go build`, `go vet`, `cargo test`, `cargo build`, `cargo check`, `make`, `gradle`, `mvn` |
| 5 | `wait` | `sleep`, `wait`, `watch`, `gh run watch`, `tail -f` |
| 6 | `browser` | `playwright` (fora de `test`), `puppeteer`, `chromium`, `google-chrome`, `open` ou `start` com endereço `http` |
| 7 | `docs` | `pandoc`, `pdftotext`, `libreoffice`, e leitura (`cat`, `less`, `head`, `tail`) de arquivo com extensão de documento |
| 8 | `code` | `git` (demais subcomandos), `ls`, `cat`, `head`, `tail`, `grep`, `rg`, `find`, `fd`, `sed`, `awk`, `wc`, `diff`, `tree`, `mkdir`, `cp`, `mv`, `touch`, `rm`, `chmod`, `npm install`, `pnpm install`, `yarn install`, `bun install`, `pip install`, `jq` |
| 9 | `script` | `node`, `python`, `python3`, `bash`, `sh`, `zsh`, `deno`, `bun` (com arquivo ou com `-e`/`-c`), `ruby`, `php`, heredoc |
| 10 | `other` | o resto |

Acréscimos de 14/12/2026, vindos da amostra (cada um com teste em `dev/test/unit/classify/`):

- `test-build` também casa `docker build`, `docker compose build`, e `vite`, `next`, `webpack`, `turbo`, `nx` ou `expo` com `build`, `lint` ou `test`.
- `code` também casa `npm`, `pip`, `brew` e `rsync` local nos demais subcomandos, e utilitários de sistema e de processo: `ps`, `kill`, `pkill`, `lsof`, `date`, `hostname`, `uname`, `whoami`, `dig`, `nslookup`, `ping`, `openssl`, `base64`, `gunzip`, `systemctl`, `service`, `journalctl`, `printenv`, `which`, `nc`.
- `script` também casa programas que rodam algo: `docker` e `docker-compose` (fora `push` e `build`), servidores de desenvolvimento (`vite`, `next`, `webpack`, `turbo`, `nx`, `expo`), `ffmpeg`, `magick`, `convert`, ORMs (`prisma`, `drizzle-kit`, `knex`, `rails`, `rake`, `alembic`), `claude` (fora `plugin test` e `plugin validate`), `pm2`, `java`, `dotnet`, `flutter`, `dart`.
- Linha só com comandos ignorados (`cd`, `echo` e parecidos): `code`.
- Ferramentas novas da sondagem: `SubagentHandback` e `ListAgents` → `agent`; `TaskStop` → `wait`; `Artifact` → `docs`; `bash` (minúsculo) como `Bash`.

**Nome de programa guardado.** Só nomes de uma lista de programas conhecidos (`KNOWN_PROGRAMS` em `classify/shell.ts`). Script local (caminho com `/` ou extensão de script) vira `(script)`; qualquer outro nome vira `(outro)`. Motivo: script próprio ou programa interno pode ter nome de cliente ou de projeto. Ferramenta de extensão guarda só `mcp__<servidor>`.

### 6.3 Risco

| Campo | Casa quando |
| :- | :- |
| `destructive` | `rm` com `-r`, `-R` ou `-rf`; `git reset --hard`; `git clean` com `-f`; `git push` com `--force`, `-f` ou `--force-with-lease`; `git branch -D`; `git rm` recursivo (`-r`, sem `--cached`; decisão D31); `git checkout -- .` e `git restore .`; `dd`; `mkfs`; `chmod -R 777`; `docker system prune`; `docker volume rm`; `supabase db reset`; `terraform destroy`; `kubectl delete`; SQL com `DROP`, `TRUNCATE` ou `DELETE` sem `WHERE` |
| `remote = 'change'` | comando remoto com verbo de alteração: `ssh` cujo comando remoto contém `rm`, `mv`, `systemctl`, `service`, `restart`, `docker`, `kill`, redirecionamento para arquivo; cliente de banco com `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `CREATE`; `scp` ou `rsync` enviando para o remoto; `kubectl apply`, `delete`, `scale`, `rollout`; `aws` ou `gcloud` com `create`, `delete`, `update`, `put`, `deploy` |
| `remote = 'read'` | comando remoto só com verbos de leitura: `SELECT`, `\d`, `get`, `describe`, `list`, `logs`, `status`, `cat`, `ls` |
| `remote = 'unknown'` | comando remoto que não casou com nenhum dos dois |
| `sendsData` | regra de S5 |
| `databaseChange` | `supabase db push`, `supabase db reset`, `supabase migration up`; `prisma migrate deploy`, `prisma migrate reset`, `prisma db push`; `drizzle-kit push` ou `migrate`; `knex migrate:latest`; `rails db:migrate`; `alembic upgrade`; `python manage.py migrate`; cliente de banco com `DROP`, `ALTER`, `TRUNCATE` ou `CREATE TABLE` |

A classificação de risco lê os argumentos, e é o único lugar do núcleo que lê. O resultado guardado é só o programa e os sinais; a linha é descartada em seguida.

### 6.4 Arquivos sensíveis (`classify/sensitive-files.ts`)

Aplicada ao caminho informado na entrada das ferramentas de edição. Guarda só o tipo.

| Tipo | Casa quando o caminho |
| :- | :- |
| `env` | tem nome `.env` ou `.env.*`, exceto `.env.example`, `.env.sample`, `.env.template` |
| `ai-permissions` | termina em `.claude/settings.json` ou `.claude/settings.local.json`, ou é `.mcp.json` |
| `ai-hooks` | está em `.claude/hooks/`, ou é `hooks/hooks.json` de um plugin, ou está em `.husky/` |
| `ci-pipeline` | está em `.github/workflows/`, ou é `.gitlab-ci.yml`, `azure-pipelines.yml`, `bitbucket-pipelines.yml` |
| `deploy-script` | é `Dockerfile`, `docker-compose*.yml`, `vercel.json`, `netlify.toml`, `fly.toml`, `wrangler.toml`, `railway.json`, ou está em pasta cujo nome contém `deploy`, `publish`, `publicar` ou `release` |
| `database-migration` | está em pasta `migrations/` (inclusive `supabase/migrations/` e `prisma/migrations/`) ou é `schema.prisma` |

### 6.5 Faixa de modelo

`ModelTier` vem do campo `tier` de cada linha da tabela de preços. Na tela o modelo aparece como "modelo mais forte", "modelo equilibrado" ou "modelo mais rápido", com o nome real em letra menor. Modelo fora da tabela: `unknown`, mostrado pelo nome.

Estas tabelas são ponto de partida. Cada correção nelas ganha um caso de teste em `dev/test/unit/classify/`.
