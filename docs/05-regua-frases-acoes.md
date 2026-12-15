# 05 · Régua, frases e ações

> **Comandos em inglês, idioma e configuração (decisão 27, 14/12/2026):** os comandos passam a ser em inglês e o ClaudIn fala inglês ou português do Brasil. Onde este documento divergir, vale `docs/14-idioma-e-configuracao.md`.

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

Como os números de `04-metricas.md` viram nota, frase e recomendação. Todo texto que o usuário lê é definido aqui e mora em `plugins/claudin/src/report/messages/pt-BR.ts`. A aparência das telas está em `09-relatorio-html.md`. O que a IA do usuário escreve é definido em `12-analises-com-ia.md`; aqui ficam os textos fixos em volta.

## 1. Para quem é o texto

O leitor **nunca viu um código**. Ele constrói com IA, sabe o que quer do produto dele e não sabe o que é token, cache, commit, MCP, subagente ou terminal. Regras, que valem para toda tela e toda frase:

1. **Uma ideia por linha.** Frase curta, verbo no começo quando for instrução.
2. **Número antes de adjetivo**: "70% do uso" em vez de "uso muito alto".
3. **Número com unidade que ele entende**: tokens e porcentagem do uso, parte do limite do plano, tempo, quantidade de conversas. **O conceito principal é a economia de tokens** (decisão D36): o relatório fala em quanto dá para economizar e quanto já foi economizado, sempre em porcentagem e em tokens. "Tokens" é palavra do produto, explicada no glossário, e pode aparecer em qualquer frase. Número nunca sai sem unidade: "366 mil" sozinho não pode; "366 mil tokens" pode.
4. **Palavras do dia a dia dele.** Lista na seção 7. Termo novo entra primeiro no glossário.
5. **Nunca mostrar** código, JSON, caminho de arquivo longo ou nome de modelo cru. Modelo vira "modelo mais forte", "modelo equilibrado", "modelo mais rápido", com o nome real em letra menor.
6. **Toda tela responde a três perguntas, nesta ordem**: como estou, por que, o que eu faço.
7. **Toda instrução é um passo que ele consegue executar**: um comando curto para copiar ou uma frase pronta para colar na conversa.
8. **Nunca escrever que algo "está seguro".** O máximo é "nada encontrado nos itens verificados", seguido do que não foi verificado.
9. **Toda recomendação diz o risco e como desfazer.**
10. **Dólar só em "ver detalhes" do Uso de tokens e no Sobre, para todos, e sempre com a ressalva** de que é custo a preço de tabela, não a fatura; para quem tem plano, "preço de tabela, que você não paga no plano" (decisões D34 e D36). Nem o resumo da conversa, nem as notas, nem as análises com IA falam em dinheiro. Nunca dizer quanto do limite um pedaço do trabalho usou: o limite só aparece inteiro, como o Claude Code informou.
11. **Nunca dizer por quê.** O relatório diz o que aconteceu. "70% do uso veio de conversas longas" pode. "Você usa muito porque não limpa a conversa" não pode.
12. Sem emoji, sem exclamação, sem tom de bronca. O relatório descreve; quem decide é o usuário.
13. **O que a IA escreve vem marcado.** Texto de IA nunca aparece sem a marca "escrito por IA", nunca dentro de um cartão de nota e nunca com número que o programa não calculou. As regras 5, 8, 11 e 12 valem para ele também, e estão nas instruções que a IA recebe.

## 2. Régua

Os limites abaixo são **provisórios**: vêm de um caso medido, de um teste na máquina do dono do produto e de uma referência pública. Ficam em `scale/thresholds.ts` como dados, com `thresholdsVersion`, para poderem mudar sem mexer em código. Cada dia medido guarda a versão da régua que o avaliou.

A régua é aplicada a cada período (7 dias, 30 dias, personalizado) com os mesmos limites. A tela Início abre nos **7 dias**.

### 2.1 Uso de tokens

O pilar se chamava "Gasto" até a decisão D36; o id no código continua `spend`. A régua depende da forma de pagar (`docs/04`, seção 0.1; decisão D34, a partir da versão 2 da régua). A frase principal da nota é sempre em tokens (`spend.period-tokens`) ou na parte do limite, para todos (D36); para quem paga pelo uso, a régua abaixo continua medida em dólar por dia, mas o dólar não aparece na frase.

**Quem paga pelo uso (`usage`):**

| Nota | Regra |
| :- | :- |
| Sem nota | menos de 20 chamadas no período, ou custo não calculado (modelos sem preço) |
| Vermelho | custo equivalente acima de US$ 30 por dia ativo |
| Amarelo | custo entre US$ 13 e US$ 30 por dia ativo, **ou** qualquer achado da tabela abaixo |
| Verde | nenhuma das anteriores |

**Quem tem plano (`plan`):** o dólar por dia não entra. O que pesa para essa pessoa é chegar ao limite antes de ele voltar a zero.

| Nota | Regra |
| :- | :- |
| Sem nota | menos de 20 chamadas no período, ou custo não calculado (modelos sem preço) |
| Vermelho | limite da semana lido nesta execução com projeção de 100% ou mais (`plan-pace`) |
| Amarelo | limite da semana lido nesta execução com uso ou projeção de 80% ou mais (`plan-pace`), **ou** qualquer achado da tabela abaixo |
| Verde | nenhuma das anteriores |

Sem limite lido nesta execução (escopo de projeto, `claude -p` ou limite que não veio), a nota de quem tem plano sai só dos achados: amarelo ou verde. A régua é do período escolhido, mas o limite é o do momento da medição: o bloco diz isso ("agora").

| Id do achado | Dispara quando |
| :- | :- |
| `long-contexts` | `above150k.costPct ≥ 30` |
| `cold-resumes` | `coldResumes.extraCostPct ≥ 10` |
| `heavy-base` | `baseContext.medianTokens ≥ 60.000` com 3 conversas ou mais |
| `subagents` | `subagentShare.costPct ≥ 25` |

De onde vêm US$ 13 e US$ 30: a documentação do Claude Code informa média de cerca de US$ 13 por desenvolvedor por dia ativo e menos de US$ 30 por dia para 90% dos usuários em empresas ([custos](https://code.claude.com/docs/en/costs.md)). É referência de desenvolvedor profissional; para vibe coder é só ponto de partida.

### 2.2 Ritmo

| Nota | Regra |
| :- | :- |
| Sem nota | menos de 5 entregas e menos de 5 eventos de publicação no período, ou divisão do tempo não calculada |
| Vermelho | `reworkPct ≥ 20`, **ou** mais de 60 minutos por dia ativo em espera e verificação |
| Amarelo | `reworkPct` entre 10 e 20, **ou** entre 30 e 60 minutos por dia ativo em espera e verificação, **ou** `publishesWithoutCheckPct ≥ 50` |
| Verde | nenhuma das anteriores |

"Espera e verificação" é o tempo de ferramenta nas atividades `wait` e `test-build` (`toolMinutesByActivity`).

Este pilar é experimental. Com "sem nota", a tela ainda mostra o fato mais útil que tiver (por exemplo conversas de vários dias). Os insights N5, N6, N9, N10, N16 aparecem como informação e **não mudam a nota**.

### 2.3 Segurança

A nota é o pior caso entre todos os projetos e a configuração geral. Risco não faz média.

| Nota | Regra |
| :- | :- |
| Sem nota | nenhuma configuração lida e nenhum projeto encontrado |
| Vermelho | qualquer achado vermelho |
| Amarelo | qualquer achado amarelo |
| Verde | nenhum achado nos itens verificados |

| Id do achado | Cor | Dispara quando |
| :- | :- | :- |
| `bypass-mode` | vermelho | alguma conversa em modo que pula todas as permissões |
| `remote-change-unconfirmed` | vermelho | comando de alteração ou não classificado em servidor remoto, em conversa sem pergunta, sem regra de perguntar ou negar para o programa |
| `secret-in-repo` | vermelho | segredo provável em arquivo versionado |
| `no-guards` | amarelo | conversas em modo sem pergunta e zero travas |
| `broad-rules` | amarelo | alguma regra ampla |
| `publish-unattended` | amarelo | publicação feita em conversa em modo sem pergunta, sem regra de perguntar para o programa (N11) |
| `database-change-unattended` | amarelo | mudança estrutural em banco de dados em conversa em modo sem pergunta, sem regra de perguntar para o programa (N11) |
| `ai-edits-own-rules` | amarelo | a IA alterou arquivo de permissões ou de ganchos da própria IA, roteiro de publicação automática ou arquivo `.env` (N12, tipos `ai-permissions`, `ai-hooks`, `ci-pipeline`, `deploy-script`, `env`) |
| `overlapping-publishes` | amarelo | duas conversas publicaram no mesmo projeto com menos de 10 minutos de diferença (N13) |
| `extensions-see-tools` | amarelo | extensão de terceiros que recebe os dados de cada ferramenta |
| `env-in-git` | amarelo | arquivo `.env` versionado |
| `secret-in-history` | amarelo | segredo provável no histórico das conversas |
| `destructive-unattended` | amarelo | comando destrutivo executado em conversa sem pergunta |
| `data-sent` | amarelo | requisição web enviando dados para fora da máquina |

Por que `database-change-unattended` não é vermelho: o programa não sabe se o banco é o de teste ou o que os clientes usam. A frase diz o fato e a ação pergunta.

### 2.4 Nota por projeto (N7)

Para cada projeto com 20 chamadas ou mais no período:

- **Gasto e Ritmo**: a mesma régua, só com as conversas e as entregas do projeto.
- **Segurança**: achados do projeto (`secret-in-repo`, `env-in-git`, `secret-in-history`, e os de N11, N12 e N13 ocorridos em conversas do projeto) mais os achados gerais de configuração (`bypass-mode`, `no-guards`, `broad-rules`, `extensions-see-tools`), marcados na tela como "vale para todos os projetos".

Projeto com menos de 20 chamadas: "sem nota".

## 3. Frases

### 3.1 Frase de cada pilar

Cada pilar mostra até duas frases: a do achado disparado de maior prioridade, na ordem das tabelas da seção 2, e a do segundo. Se nada disparou, a frase padrão. No gasto, a primeira é sempre o número principal da forma de pagar (`docs/04`, seção 0.1) e os achados vêm depois: para quem paga pelo uso, o custo do período e por dia de trabalho; para quem tem plano, a parte do limite da semana (`spend.plan-week`) ou, sem limite lido, os tokens do período (`spend.period-tokens`); a projeção (`spend.plan-pace`), quando dispara, vem antes dos outros achados.

| Id da frase | Texto (valores entre chaves) |
| :- | :- |
| `spend.period-cost` | `US$ {usd} em {days} dias · US$ {usdPerDay} por dia de trabalho` |
| `spend.long-contexts` | `{pct}% do gasto em conversas que ficaram longas demais` |
| `spend.cold-resumes` | `{pct}% do gasto com a IA relendo tudo depois de uma pausa` |
| `spend.plan-week` | `{pct}% do limite da semana já usado, agora · volta a zero {when}` |
| `spend.plan-week-noreset` | `{pct}% do limite da semana já usado, agora` (o Claude não informou quando volta a zero) |
| `spend.plan-pace` | `nesse ritmo, a semana chega a {pct}% do limite antes de voltar a zero` |
| `spend.period-tokens` | `{tokens} em {days} dias · {tokensPerDay} por dia de trabalho` |
| `spend.heavy-base` | `cada conversa nova já começa pesada: {tokens} de contexto` |
| `spend.subagents` | `{pct}% do gasto em agentes auxiliares` |
| `spend.high-daily` | `US$ {usd} por dia de trabalho` |
| `spend.default` | `sem achado relevante no gasto` |
| `spend.unrated-few` | `pouco uso no período para dar nota` |
| `spend.unrated-prices` | `não deu para calcular: há um modelo novo que esta versão não conhece` |
| `performance.rework` | `{pct}% das entregas foram correção de entrega recente` |
| `performance.waiting` | `{min} min por dia esperando teste ou comando demorado` |
| `performance.no-check` | `{pct}% das publicações saíram sem teste antes` |
| `performance.multi-day` | `{sessions} conversas usadas por vários dias, até {tokens} de contexto` |
| `performance.default` | `sem achado relevante no ritmo` |
| `performance.unrated` | `poucas entregas no período para dar nota` |
| `safety.bypass-mode` | `{sessions} conversas com todas as confirmações desligadas` |
| `safety.remote-change-unconfirmed` | `{count} comandos mexeram em servidor sem pedir confirmação` |
| `safety.secret-in-repo` | `{count} chave provável guardada junto com o código` |
| `safety.no-guards` | `a IA trabalha sem perguntar e nada pede confirmação antes de publicar` |
| `safety.broad-rules` | `{programs} liberados sem pergunta` |
| `safety.publish-unattended` | `{count} publicações feitas com a IA em modo que não pergunta` |
| `safety.database-change-unattended` | `{count} mudanças na estrutura do banco de dados com a IA em modo que não pergunta` |
| `safety.ai-edits-own-rules` | `a IA alterou {count} vezes arquivos que controlam o que ela mesma pode fazer` |
| `safety.overlapping-publishes` | `{count} vezes duas conversas publicaram no mesmo projeto quase ao mesmo tempo` |
| `safety.extensions-see-tools` | `{count} extensões de terceiros veem cada comando da IA` |
| `safety.env-in-git` | `{count} arquivos de senhas (.env) guardados junto com o código` |
| `safety.secret-in-history` | `{count} chave provável apareceu em conversa com a IA` |
| `safety.destructive-unattended` | `{count} comandos de apagar rodaram sem pergunta` |
| `safety.data-sent` | `{count} envios de dados para fora da máquina` |
| `safety.default` | `nada encontrado nos itens verificados` |

`safety.ai-edits-own-rules` muda de texto conforme o tipo predominante: "arquivos de senhas", "o roteiro de publicação", "as permissões da própria IA".

### 3.2 Frases dos insights

Uma frase principal por insight; os demais números aparecem no bloco. Valor com a chave `tokens` (ou terminada em `Tokens`) é escrito com `formatTokens`, com a unidade ("366 mil tokens"). Frase com dólar tem versão `.plan` para quem tem plano, com tokens ou parcela no lugar (decisão D34); `n8.repriced` não aparece para quem tem plano, porque só faz sentido em dinheiro.

| Id | Texto |
| :- | :- |
| `a1.where-it-went` | `De cada US$ 10: US$ {long} em conversas longas, US$ {pause} relendo depois de pausa, US$ {helpers} em agentes auxiliares e US$ {rest} no resto` |
| `a1.where-it-went.plan` | `{longPct}% do gasto em conversas longas, {pausePct}% relendo depois de pausa, {helpersPct}% em agentes auxiliares e {restPct}% no resto` |
| `a2.extensions` | `{name} foi a extensão mais usada: {pct}% do gasto passou por ela` |
| `a4.plan-limit` | `Você usou {pct}% do limite da semana. Reinicia {when}` |
| `a4.plan-pace` | `Nesse ritmo, você chega a {pct}% antes do reinício` |
| `a5.rhythm` | `{days} dias de trabalho em {period}, cerca de {sessions} conversas por dia` |
| `a5.all-time` | `Você usa o Claude Code desde {date}: {sessions} conversas` |
| `a6.goals` | `O que você mais pediu: {top1}, {top2} e {top3}` |
| `a6.outcomes` | `Segundo o Claude, {pct}% das conversas chegaram ao objetivo` |
| `a6.friction` | `Onde mais travou: {top1}` |
| `a6.none` | `O Claude ainda não gerou o relatório dele nesta máquina` |
| `n1.cost-per-delivery` | `Cada entrega saiu por cerca de US$ {usd}` |
| `n1.cost-per-delivery.plan` | `Cada entrega usou cerca de {tokens}` |
| `n2.top-session` | `A conversa mais cara custou US$ {usd}, ficou aberta {days} dias e chegou a {contextTokens} de contexto` |
| `n2.top-session.plan` | `A conversa que mais pesou usou {tokens}, ficou aberta {days} dias e chegou a {contextTokens} de contexto` |
| `n3.reread` | `De cada US$ 10, US$ {reread} foram para a IA reler o que já estava na conversa e US$ {new} para trabalho novo` |
| `n3.reread.plan` | `{rereadPct}% do gasto foi a IA relendo o que já estava na conversa e {newPct}% trabalho novo` |
| `n4.week-map` | `{weekday} à {part} foi o período mais caro` |
| `n5.back-and-forth` | `Em média {n} pedidos seus para cada entrega` |
| `n6.unattended` | `A IA chegou a trabalhar {min} minutos seguidos sem você, em {day}` |
| `n8.model-mix` | `{pct}% do gasto foi no modelo mais forte` |
| `n8.small-on-strongest` | `{pct}% dos pedidos ao modelo mais forte eram tarefas pequenas` |
| `n8.repriced` | `O mesmo período no modelo equilibrado custaria cerca de US$ {usd}. A qualidade e a quantidade de pedidos mudariam` |
| `n9.failures` | `{pct}% dos comandos da IA falharam; em {streaks} casos ela tentou o mesmo comando 3 vezes ou mais` |
| `n10.waiting` | `{min} minutos esperando teste, publicação ou comando demorado: {pct}% do tempo de trabalho` |
| `n11.high-impact` | `A IA fez {count} ações difíceis de desfazer: {publish} publicações, {remote} alterações em servidor, {destructive} comandos de apagar, {db} mudanças no banco` |
| `n12.sensitive-files` | `A IA alterou {count} vezes arquivos sensíveis` |
| `n13.parallel` | `Até {n} conversas trabalhando ao mesmo tempo; {pct}% do gasto foi em momentos assim` |
| `n15.starting-weight` | `Cada conversa nova começa com {tokens} de contexto. Carregar isso em todo pedido é cerca de {pct}% do gasto` |
| `n16.busiest-day` | `{day} concentrou {pct}% do gasto do período` |
| `n17.cost-per-hour` | `Cada hora de trabalho com a IA saiu por cerca de US$ {usd}` |
| `n17.cost-per-hour.plan` | `Cada hora de trabalho com a IA usou cerca de {tokens}` |

Toda frase tem versão para valor ausente ("sem dado suficiente") e nenhuma é montada colando pedaços no código: o catálogo recebe os valores e devolve o texto pronto, para poder ser traduzido.

### 3.3 Textos fixos das análises com IA

O assunto, o pedido repetido, a regra, a leitura da semana e a tradução são escritos pela IA. Tudo em volta é do catálogo:

| Id | Texto |
| :- | :- |
| `ai.badge` | `escrito por IA` |
| `ai.badge-tip` | `Feito pelo seu Claude a partir do que você digitou. Pode errar. Os números são calculados pelo ClaudIn.` |
| `ai.running` | `Analisando com o seu Claude…` |
| `ai.partial` | `Li {done} de {total} conversas. O resto entra nas próximas vezes.` |
| `ai.off` | `Análises com IA desligadas. Para ligar: /claudin ai on` |
| `ai.limit` | `Seu limite está quase no fim, então não usei a IA desta vez.` |
| `ai.blocked` | `As análises com IA não estão disponíveis nesta conta.` |
| `ai.failed` | `Não deu para analisar desta vez. Tento de novo no próximo relatório.` |
| `ai.usage` | `As análises desta vez usaram o seu Claude: cerca de US$ {usd}. No mês: US$ {usdMonth}.` |
| `ai.usage.plan` | `As análises desta vez usaram cerca de {tokens} do seu Claude. No mês: {monthTokens}. Isso entra no uso do relatório a partir da próxima vez.` |
| `ai.returned` | `voltou a acontecer` |
| `ai.hide` | `não mostrar mais` |
| `ai.type-off` | `desligar este tipo de análise` |
| `i1.title` | `Leitura da semana` |
| `i2.title`, `i2.line` | `Custo por assunto` · `{topic}: US$ {usd} · {pct}% do gasto · {sessions} conversas` |
| `i2.line.plan`, `i3.line.plan` | `{topic}: {pct}% do gasto · {sessions} conversas` (o título, para quem tem plano: `Gasto por assunto`) |
| `i3.title` | `Em que tipo de trabalho foi o gasto` |
| `i4.title`, `i4.line` | `Pedidos que você precisou repetir` · `"{gist}": pedido {times} vezes na conversa de {day}` |
| `i5.title`, `i5.line` | `"Não era isso"` · `Em {count} momentos você disse que o resultado não era o que queria` |
| `i6.title` | `O que ficou pela metade` |
| `i7.title`, `i7.line` | `Jeito de pedir` · `{pct}% dos seus pedidos não diziam o quê, onde ou como conferir` |
| `i7.original`, `i7.better`, `i7.why` | `Como você pediu` · `Um jeito de pedir` · `Por quê` |
| `i8.title`, `i8.line` | `Regras que você repete` · `"{rule}": dita em {sessions} conversas` |
| `i8.copy` | `Acrescente estas regras às instruções do projeto, para eu não precisar repetir:` |
| `i9.title`, `i9.line` | `Pedidos arriscados` · `{count} vezes: {type}` |
| `i10.title` | `O que o Claude diz, em português` |

Nomes na tela dos valores de lista fechada:

| Campo | Valor → texto |
| :- | :- |
| tipo de trabalho | `new` → coisa nova · `fix` → correção · `visual` → ajuste de aparência · `question` → dúvida · `setup` → configuração · `data` → dados · `publish` → publicação · `other` → outros |
| pedido arriscado | `publish-unchecked` → pedir para publicar sem conferir · `delete` → pedir para apagar · `paste-secret` → colar senha na conversa · `skip-confirmation` → pedir para não perguntar |

O texto do painel de consentimento e o do painel de ajustes estão em `12-analises-com-ia.md`, seções 3 e 8.2, e também moram no catálogo.

## 4. O que aparece na conversa

Depois de `/claudin`, o comando devolve um resumo de até oito linhas e 400 caracteres, que o Claude não lê (`02-arquitetura.md`, seção 9). **Nunca leva texto escrito pela IA nem texto vindo de fora**, só notas, números e títulos do catálogo. É a única saída em texto do produto, e é o que `claude -p "/claudin"` imprime no terminal.

```text
claudin: 7 a 13/12 · números medidos nesta máquina
Uso de tokens AMARELO · Ritmo SEM NOTA · Segurança AMARELO
Dá para economizar até 30% do seu uso
Faça primeiro: Uma conversa por tarefa
O relatório abriu no seu navegador.
Se não abriu: ~/.claudin/report.html
```

O `claudin:` do começo é posto pelo próprio Claude Code na frente do texto de qualquer comando de plugin; o resumo não repete o nome.

Variações:

| Situação | Texto |
| :- | :- |
| Primeira vez, muito histórico | `Lendo seu histórico pela primeira vez. Isso leva de um a três minutos. O relatório abre sozinho quando terminar.` |
| Leitura em andamento | `Ainda lendo: {pct}%. O relatório abre sozinho quando terminar.` |
| Leitura incompleta em `claude -p` | `Li {pct}% do histórico. Rode o comando de novo para continuar.` |
| Análises com IA rodando | uma linha a mais: `Análises com IA em andamento. O relatório se atualiza sozinho.` |
| Primeira vez, pergunta sobre a IA | uma linha a mais: `Tenho uma pergunta para você no painel que abriu.` |
| Pergunta não pôde ser feita | uma linha a mais: `Para ligar as análises com IA: /claudin ai on` |
| Sem conversa nenhuma | `Não encontrei conversas do Claude Code nesta máquina. Use o Claude por alguns dias e rode /claudin de novo.` |
| Sem licença (não há versão gratuita) | só esta mensagem, nada é lido nem gerado: `O ClaudIn precisa de uma licença para gerar o seu relatório. Já comprou? Digite /claudin activate e cole a chave que chegou por e-mail. Para comprar: {purchaseUrl}` |
| Licença cancelada | `Essa licença foi cancelada. O ClaudIn parou de gerar o relatório nesta máquina. O último relatório continua no seu computador.` |
| Navegador não abriu | só o caminho do arquivo |
| Linha de cada período, para todos (D36) | `Últimos {days} dias: {calls} pedidos à IA · {tokens}`, sem dólar. Para quem tem plano, no período de 7 dias, com o limite da semana lido nesta execução, mais `· {pct}% do limite da semana` |
| Economia de tokens (D36), logo depois das notas | `Dá para economizar até {pct}% do seu uso` (ou "pelo menos"), da ação em aberto que mais economiza, de 5% para cima; e, com a queda já medida, `Uso por dia de trabalho desde a primeira ação: {pct}% menor` |
| Erro | `O ClaudIn encontrou um erro e parou. Nada foi alterado na sua máquina. Código: CL-{n}.` |

As palavras VERDE, AMARELO, VERMELHO e SEM NOTA sempre aparecem escritas.

## 5. Ações

### 5.1 Forma de uma ação no catálogo (`scale/actions/catalog.ts`)

```ts
export interface ActionDefinition {
  id: string;
  pillar: Pillar;
  /** 'claude-code' = mexe em como a IA é usada; 'project' = mexe no projeto. */
  scope: 'claude-code' | 'project';
  /** Ações do mesmo grupo não aparecem juntas entre as três primeiras. */
  group: string;
  risk: 'low' | 'medium' | 'assisted';
  /** Devolve os valores do texto se a ação dispara; null se não dispara. */
  trigger(ctx: ActionContext): Record<string, number | string> | null;
  /** Ganho estimado em % do custo; null quando não há fórmula honesta. */
  gain(ctx: ActionContext): ActionGain | null;
  /** Indicador do registro diário usado no antes e depois (seção 6). */
  indicator: IndicatorId;
}

export interface ActionContext {
  spend: SpendMetrics;
  performance: PerformanceMetrics;
  safety: SafetyMetrics;
  insights: OwnInsights;
  projects: ProjectReport[];
  /** Ids dos achados da régua que dispararam, de todos os pilares. */
  findings: ReadonlySet<string>;
  /** Preço de leitura de cache por modelo, para as fórmulas de ganho. */
  cacheReadPriceOf(model: string): number | null;
}
```

`ActionGain` está em `02-arquitetura.md`, seção 10: o tipo (`at-least`, `up-to`, `per-10k-base`) decide a frase.

Risco:

- `low` (**baixo**): mudança pequena que se desfaz com um comando.
- `medium` (**médio**): reversível, mas pode mudar a qualidade do resultado.
- `assisted` (**com acompanhamento**): mexe em chave, histórico do git ou produção. O texto explica o caminho e recomenda fazer com alguém que entenda. O produto nunca entrega frase pronta para ação deste tipo.

O ClaudIn **não aplica nenhuma ação**. Ele mostra o passo a passo com os comandos do próprio Claude. Quem executa é o usuário.

### 5.2 Catálogo

Os comandos foram conferidos na documentação em 13 e 14/12/2026 ([comandos](https://code.claude.com/docs/en/commands.md), [permissões](https://code.claude.com/docs/en/permissions.md)). Antes de escrever o texto final de uma ação, confira o comando na versão instalada.

| # | Id | Pilar | Escopo | Grupo | Risco | Dispara quando |
| :- | :- | :- | :- | :- | :- | :- |
| 1 | `one-task-per-conversation` | gasto | claude-code | long-contexts | baixo | achado `long-contexts`, ou conversa de vários dias com contexto máximo acima de 150 mil |
| 2 | `lower-autocompact` | gasto | claude-code | long-contexts | baixo | `above200k.costPct ≥ 20` |
| 3 | `trim-base-context` | gasto | claude-code | base | baixo | achado `heavy-base` |
| 4 | `compact-before-pause` | gasto | claude-code | pauses | baixo | achado `cold-resumes` |
| 5 | `cheaper-subagents` | gasto | claude-code | subagents | médio | achado `subagents` e agentes auxiliares no mesmo modelo da conversa principal |
| 6 | `right-size-model` | gasto | claude-code | model | médio | `smallOnStrongestPct ≥ 30` com 50 chamadas ou mais no modelo mais forte |
| 7 | `check-before-publish` | ritmo | claude-code | checks | baixo | `publishesWithoutCheckPct ≥ 50` ou `reworkPct ≥ 10` |
| 8 | `run-long-commands-in-background` | ritmo | claude-code | waiting | baixo | 30 minutos ou mais por dia ativo em espera e verificação |
| 9 | `ask-before-push-and-delete` | segurança | claude-code | guards | baixo | achado `no-guards`, `broad-rules` ou `publish-unattended`, sem regra de perguntar ou negar para `git push` e `rm` |
| 10 | `remove-broad-rules` | segurança | claude-code | rules | baixo | achado `broad-rules` |
| 11 | `confirm-remote-changes` | segurança | claude-code | guards-remote | baixo | achado `remote-change-unconfirmed` ou `database-change-unattended` |
| 12 | `protect-control-files` | segurança | claude-code | control-files | baixo | achado `ai-edits-own-rules` |
| 13 | `one-production-operation-at-a-time` | segurança | claude-code | parallel | baixo | achado `overlapping-publishes` |
| 14 | `stop-bypass-mode` | segurança | claude-code | mode | baixo | achado `bypass-mode` |
| 15 | `review-extensions` | segurança | claude-code | extensions | baixo | achado `extensions-see-tools`, ou 3 extensões de terceiros ou mais |
| 16 | `env-out-of-git` | segurança | project | env | com acompanhamento | achado `env-in-git` |
| 17 | `rotate-exposed-key` | segurança | project | secrets | com acompanhamento | achado `secret-in-repo` ou `secret-in-history` |

### 5.3 Ganho estimado (na tela: "economia estimada", D36)

Só três ações têm fórmula. As demais mostram ganho vazio; inventar número aqui destrói a confiança no resto.

| Ação | Fórmula | Texto |
| :- | :- | :- |
| `one-task-per-conversation` | para cada chamada com contexto acima de 150 mil: `(contextTokens − 150.000) × preço de leitura de cache do modelo`. Somar e dividir pelo custo total | "ganho: pelo menos N% do gasto" |
| `compact-before-pause` | `coldResumes.extraCostPct` das ocorrências com causa `afterPause` | "ganho: até N% do gasto" |
| `trim-base-context` | `10.000 × chamadas × preço de leitura de cache`, dividido pelo custo total | "cada 10 mil a menos no peso de partida: cerca de N% do gasto" |

A primeira fórmula é um piso: valora o excesso pelo preço mais barato (leitura de cache). No Teste 2 deu entre 7,0% e 8,6% do custo, dependendo da validade de cache assumida.

### 5.4 Escolha das três primeiras (`scale/actions/select.ts`)

1. Listar as ações disparadas.
2. Ordenar por: achado vermelho primeiro; depois pilar com nota pior; depois maior ganho estimado (sem ganho vai para o fim); depois a ordem do catálogo.
3. Montar as três primeiras respeitando: no máximo uma por grupo; no máximo uma "com acompanhamento"; pelo menos uma de segurança se a nota de segurança for amarela ou vermelha.
4. Ação já marcada como feita há menos de 14 dias sai das três primeiras e aparece em "em acompanhamento".
5. As demais ficam numeradas a partir de 4.

A escolha é determinística: mesma medição, mesma ordem.

### 5.5 Texto de cada ação

Toda ação tem cinco blocos: **o que achamos** (com os números do usuário), **por que importa**, **o que fazer** (passos numerados), **como desfazer** e **como saber se funcionou**. Modelo:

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

No relatório, cada comando e cada frase pronta tem botão de copiar.

Conteúdo das demais (escreva no mesmo formato):

| Ação | O que fazer | Como desfazer |
| :- | :- | :- |
| `lower-autocompact` | `/autocompact 150k`. Explique que a IA passa a resumir a conversa sozinha mais cedo e que o resumo perde detalhe; o mínimo aceito é 100 mil | `/autocompact auto` |
| `trim-base-context` | em conversa nova, `/context` para ver o que ocupa a base; `/skills` e a tecla `t` para ordenar por tamanho e esconder as que não usa; `/mcp disable <servidor>` para servidores que não usa; `/plugin` para desligar plugins parados; `/doctor` lista o que não foi usado. Alternativa: em `/usage`, a tecla `f` deixa o próprio Claude aplicar parte dos ajustes; leia o que ele propõe antes de aceitar | religar pelos mesmos comandos |
| `compact-before-pause` | vai parar por mais de alguns minutos no meio de uma conversa grande? `/compact` antes de sair, ou termine a tarefa e `/clear` | nada a desfazer |
| `cheaper-subagents` | definir um modelo mais barato para os agentes auxiliares pela variável `CLAUDE_CODE_SUBAGENT_MODEL`. Avise que a qualidade das tarefas delegadas pode cair e peça para comparar por uma semana | remover a variável |
| `right-size-model` | `/model` para trocar para o modelo equilibrado antes de tarefas pequenas (ajuste de texto, cor, pergunta rápida) e voltar ao mais forte para o que é difícil. Avise que o resultado pode piorar e peça para comparar por uma semana | `/model` de volta |
| `check-before-publish` | frase pronta para colar na conversa: "Antes de publicar, rode os testes e me mostre o resultado. Só publique se tudo passar." Sugira guardar a regra nas instruções do projeto | apagar a frase das instruções |
| `run-long-commands-in-background` | pedir à IA: "rode esse comando em segundo plano e me avise quando terminar" | nada a desfazer |
| `ask-before-push-and-delete` | abrir `/permissions` e adicionar, na lista de regras de perguntar, `Bash(git push *)` e `Bash(rm *)`. Confira na versão instalada como a tela chama essa lista antes de escrever o passo. Explique que a IA vai parar e pedir confirmação nesses dois casos, inclusive no modo automático. Diga com todas as letras que regra não é barreira absoluta | apagar as duas regras em `/permissions` |
| `remove-broad-rules` | `/permissions`, regras de permitir, apagar as regras listadas (o texto lista as do usuário). A IA volta a perguntar antes desses programas | recriar a regra quando a IA perguntar, escolhendo "sim, e não pergunte de novo" |
| `confirm-remote-changes` | `/permissions`, regra de perguntar para cada programa encontrado (o texto lista, por exemplo `Bash(ssh *)`, `Bash(supabase db *)`). Para mudança no banco, acrescente a pergunta que só o dono sabe responder: "esse banco é o de teste ou o que os clientes usam?" | apagar a regra |
| `protect-control-files` | `/permissions`, regra de perguntar para edição dos arquivos que controlam a própria IA e a publicação (o texto lista os tipos encontrados; confira a sintaxe de regra de edição de arquivo na versão instalada). Frase pronta para as instruções do projeto: "Nunca altere as permissões da IA, o roteiro de publicação nem arquivos .env sem me pedir antes." | apagar a regra e a frase |
| `one-production-operation-at-a-time` | hábito: só uma conversa publica por vez. Frase pronta para as instruções do projeto: "Antes de publicar, confirme comigo que nenhuma outra conversa está publicando." | apagar a frase |
| `stop-bypass-mode` | parar de abrir a IA com a opção que pula permissões; usar o modo padrão ou o automático | — |
| `review-extensions` | o texto lista cada extensão pelo nome e pergunta "você reconhece e usa?". `/plugin` para desligar plugin, `/mcp disable <servidor>` para servidor, `/hooks` para ver os ganchos e de qual arquivo vêm | religar |
| `env-out-of-git` | explicar o caminho: deixar os arquivos `.env` fora do que vai junto com o código, mantendo um `.env.example` sem valores; **trocar todas as chaves que estavam neles**, porque o histórico continua guardando as antigas. Fazer com acompanhamento | — |
| `rotate-exposed-key` | trocar a chave no site do provedor; não colar chave em conversa com IA; guardar em `.env` fora do git. O texto mostra tipo, arquivo e linha, nunca o valor. Fazer com acompanhamento | — |

## 6. Antes e depois

O antes e depois sai de duas coisas guardadas na máquina: o registro diário (`DayRecord`) e a lista de ações marcadas como feitas (`actions.json`).

Como uma ação é marcada: o usuário cola `/claudin done <n>` no Claude. O relatório é um arquivo e não grava nada; por isso o botão do relatório só copia o comando.

Para cada ação marcada, o bloco "em acompanhamento" compara o indicador nos **7 dias antes** da marca com os **7 dias depois**:

| Indicador (`IndicatorId`) | Conta | Ações que usam |
| :- | :- | :- |
| `long-context-cost-pct` | `longContextCostUsd ÷ costUsd` | 1, 2 |
| `starting-weight` | `startingWeightMedian` | 3 |
| `reread-extra-cost-pct` | `rereadExtraCostUsd ÷ costUsd` | 4 |
| `helper-cost-pct` | `helperCostUsd ÷ costUsd` | 5 |
| `cost-per-active-day` | `costUsd ÷ dias ativos` | 6 |
| `publishes-without-check-pct` | `publishesWithoutCheck ÷ publishes` | 7 |
| `waiting-minutes-per-active-day` | `waitingMinutes ÷ dias ativos` | 8 |
| `guards` | `snapshot.guards` | 9, 11, 12 |
| `broad-rules` | `snapshot.broadRules` | 10 |
| `overlapping-publishes` | `overlappingPublishes` | 13 |
| `bypass-sessions` | `sessionsByMode.bypassPermissions` | 14 |
| `third-party-extensions` | `snapshot.thirdPartyExtensions` | 15 |
| `env-files-tracked` | `snapshot.envFilesTracked` | 16 |
| `secrets-likely` | `snapshot.secretsLikely` | 17 |

Regras:

1. Comparar gasto sempre por **dia ativo** ou em parcela, nunca o total. Semana com menos trabalho gasta menos sem nenhuma melhora.
2. Menos de 5 dias depois da marca, ou menos de 2 dias ativos em um dos lados: "ainda é cedo para comparar; volte em {n} dias".
3. Só afirmar que o indicador melhorou, piorou ou ficou igual (diferença menor que 10%). **Nunca afirmar que foi a ação que causou.**
4. Se a régua mudou entre os dois lados (`thresholdsVersion`), avisar em uma linha.
5. Sem nenhuma ação marcada: a seção Evolução mostra os gráficos e explica como marcar.

## 7. Glossário

É uma seção do relatório e a fonte das palavras permitidas, nos dois idiomas (`docs/14`). Uma linha por termo. O texto em inglês segue as mesmas regras da seção 1.

| Termo | Explicação mostrada | Term (en) | Explanation (en) |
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

## 8. Estados especiais

Todos com tela amigável; nenhum quebra o relatório.

| Situação | O relatório mostra |
| :- | :- |
| Nenhuma conversa encontrada | o que foi procurado e o que fazer; sem notas |
| Menos de 20 chamadas no período | os números que existem e "pouco uso para dar nota"; sugere o período de 30 dias |
| Leitura incompleta (`syncIncomplete`) | faixa no topo: "ainda lendo seu histórico; os números podem subir" |
| Arquivos não lidos ou linhas inválidas acima de 1% | aviso com a contagem e "atualize o ClaudIn" |
| Modelos sem preço | custo "não calculado", a lista dos modelos e "atualize o ClaudIn" |
| Formato do histórico não reconhecido | "o Claude mudou a forma de guardar as conversas; esta versão do ClaudIn ainda não lê" |
| Sem dados do `/insights` | a seção "O que o Claude diz" ensina a gerar |
| Sem limite do plano | o bloco some e o item entra em "não verificado" |
| Sem git no projeto | entregas e retrabalho "não disponíveis para este projeto" |
| Só um dia de histórico próprio | Evolução explica que os gráficos crescem com o uso |
| Análises com IA rodando | blocos com "Analisando com o seu Claude…"; a página se recarrega sozinha |
| IA recusada ou desligada | um cartão discreto com o comando para ligar; nenhum bloco de IA vazio |
| IA parcial, sem limite, bloqueada ou com falha | a frase correspondente de 3.3, uma vez, no topo da primeira seção com bloco de IA |
| Análise de IA sem achado | o bloco não aparece |

## 9. Como ficou no Marco 7

- **Frases.** Cada frase de pilar e de insight tem um id em `report/messages/` (`spend.*`, `performance.*`, `safety.*`, `insight.*`).
  - Quando o número é 1, entra a variante `<id>.one`, no singular.
  - Os valores são formatados pelo nome da chave: `usd` e `usdPerDay` ganham `US$` ou `$` conforme o idioma, e `pct` ganha `%`. Por isso o texto guardado não tem o símbolo da moeda.
  - A primeira frase do gasto é sempre o custo do período (`spend.period-cost`). A segunda é o primeiro achado ou `spend.default`.
- **Achado de cada ação** ("O que achamos").
  - É escrito como lista de números ("Travas na configuração: 0."). Assim não depende de plural, e nenhum número fica sem rótulo.
  - Variantes em `action.<id>.found.<variant>`:
    - `check-before-publish`: `no-check`, `rework` e `both`;
    - `remove-broad-rules` e `review-extensions`: `no-names`, quando não há nome para mostrar.
  - A lista de programas não mostra "Bash", "PowerShell" nem a marca interna de programa desconhecido.
- **Comandos ainda não conferidos nesta máquina.**
  - O texto das ações usa `/permissions`, `/autocompact`, `/model`, `/mcp`, `/hooks` e `/skills`, conferidos na documentação.
  - O jeito de desligar um servidor pela lista do `/mcp` e a variável `CLAUDE_CODE_SUBAGENT_MODEL` seguem esta seção e não foram vistos funcionando.
- **Arquivo do modo anônimo.**
  - `/claudin anon` grava `~/.claudin/report-anonimo.html`; o `report.html` de sempre não muda.
  - Os projetos viram "projeto 1", "projeto 2" (na ordem do custo do período mais longo) e as extensões viram "extensão 1", "extensão 2".
  - Os lugares de segredo somem, e o nome de arquivo `.env` vira `.env`.
- **`/claudin done <n>`.**
  - Usa a numeração do período padrão do último relatório (global ou do projeto, o mais recente).
  - Também aceita o id da ação.

