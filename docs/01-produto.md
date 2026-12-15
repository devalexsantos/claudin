# 01 · Produto

> **Comandos em inglês, idioma e configuração (decisão 27, 14/12/2026):** os comandos passam a ser em inglês e o ClaudIn fala inglês ou português do Brasil. Onde este documento divergir, vale `docs/14-idioma-e-configuracao.md`.

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

Contexto para quem vai construir. Quando uma decisão de código não estiver escrita em nenhum documento, decida olhando para cá.

## 1. O que é

**ClaudIn** é uma releitura, para quem não é desenvolvedor, das ferramentas de uso e de insights que o Claude Code já oferece. É um plugin do Claude Code que gera **um relatório em HTML** na máquina do usuário. O relatório:

1. **aproveita tudo que o Claude já sabe** sobre o uso da pessoa (o que as telas `/usage`, `/insights`, `/stats` e `/context` mostram e os arquivos de onde elas tiram os dados) e apresenta em português, sem jargão, com visual agradável, navegação, gráficos e animações leves;
2. **acrescenta insights novos**, calculados a partir dos mesmos dados: dinheiro por dia de trabalho, custo por entrega, conversas mais caras, o que a IA fez de irreversível sem perguntar, evolução ao longo dos meses;
3. **usa o Claude do próprio usuário** para traduzir o que o Claude escreveu e para análises que nenhuma tela dele entrega: quanto custou cada assunto, o que a pessoa precisou pedir de novo, como ela pede as coisas. Tudo automático, depois de um consentimento de um clique.

Frase de uma linha: *o relatório que mostra, em português e sem jargão, como está o seu trabalho com o Claude: quanto custa, como rende, que risco corre e o que fazer primeiro.*

O que destaca o produto, nesta ordem: **o visual e a experiência** do relatório, e **os insights novos**.

## 2. Para quem

**Vibe coder**: pessoa que constrói software com IA sem ser desenvolvedora. Suponha que ela **nunca leu um código**. Dona ou sócia de um negócio pequeno, publica coisa de verdade, usa o Claude Code (às vezes dentro de um orquestrador que roda vários agentes) e não sabe o que é token, cache, commit, MCP, subagente ou regra de permissão.

O que ela sente:

- o limite do plano acaba no meio da semana e ela não sabe por quê;
- a IA fica lenta e erra mais em conversa longa;
- tem medo de a IA apagar ou publicar algo errado, mas não sabe o que configurar;
- as telas do próprio Claude estão em inglês e falam com desenvolvedor.

O que ela **não** quer: relatório técnico, uma lista de quarenta problemas, mais uma coisa para manter.

Público secundário: desenvolvedor que mede o próprio uso ou o de um cliente. Entende tudo sem ajuda; o texto não é escrito para ele.

## 3. Como é usar

1. Instala o plugin no Claude Code (dois comandos, uma vez).
2. Com o Claude aberto na pasta do projeto, digita `/claudin`. O comando roda na máquina e **não passa pela conversa com a IA**. O relatório é sobre **aquele projeto**; `/claudin global` mostra todos juntos (`13-escopo-por-projeto.md`).
3. O relatório abre no navegador: três notas (gasto, ritmo, segurança), uma frase por nota e três ações em ordem.
4. Na primeira vez, responde a **uma pergunta de um clique**: se o ClaudIn pode usar o Claude da própria pessoa para as análises. Daí em diante elas chegam sozinhas, logo depois dos números, sem que ela escreva nada.
5. Navega pelas seções: Gasto, Ritmo, Segurança, Seus pedidos, Evolução, Ações, O que o Claude diz, Glossário.
6. Abre uma ação: o que foi achado com os números dela, por que importa, o que fazer, como desfazer.
7. Uma semana depois roda de novo e vê o antes e o depois.

O ClaudIn é só pago, com licença vitalícia: **não há versão gratuita**. Sem licença ativa, o comando não lê nada e só explica como comprar e ativar (`10-licenca-e-venda.md`).

## 4. O que o relatório entrega

| Parte | Pergunta que responde | De onde vem |
| :- | :- | :- |
| **Gasto** | para onde vai o dinheiro, e em que assunto? | histórico das conversas, limites do plano; o nome dos assuntos vem da IA do usuário |
| **Ritmo** | onde o tempo se perde: conversa longa, espera, retrabalho, idas e voltas? | histórico e git |
| **Segurança** | o que a IA pode fazer sem perguntar, o que ela já fez de irreversível, o que ficou exposto? | configuração, histórico e git |
| **Seus pedidos** | como eu peço as coisas? o que eu vivo repetindo? | o que o usuário digitou, lido pelo Claude dele |
| **Evolução** | estou melhorando? | registro diário que o ClaudIn guarda na máquina |
| **O que o Claude diz** | o que o próprio Claude concluiu sobre o meu jeito de trabalhar? | dados do `/insights`, organizados e traduzidos (os textos, pela IA do usuário) |
| **Ações** | o que eu faço primeiro? | régua e catálogo de ações |

"Ritmo" é o nome na tela do pilar que o código chama de `performance`.

## 5. Princípios de produto

1. **Releitura, não reinvenção.** Onde o Claude já calcula algo, o ClaudIn mostra o mesmo assunto de um jeito que leigo entende. Não disputa precisão de token com a tela nativa.
2. **Quem nunca viu código entende.** Regras de texto em `05-regua-frases-acoes.md`, seção 1. Nenhuma tela mostra código, JSON ou caminho longo.
3. **O visual é o produto.** Um relatório bonito, claro e navegável vale mais que dez métricas a mais. `09-relatorio-html.md` é tão obrigatório quanto as contas.
4. **O que pesa no bolso da pessoa, e tempo.** Quem tem plano mensal vê quanto do limite do plano usou e, depois, quanto usou em tokens, com explicação curta; dólar, para essa pessoa, parece gasto a mais e fica só em "ver detalhes". Quem paga pelo uso vê o custo em dólar a preço de tabela. Em todo caso, as parcelas ("70% do gasto") são pesadas pelo custo equivalente, porque token cru esconde onde o peso vai (decisão D34, 15/12/2026).
5. **Poucas ações, em ordem.** Três primeiro. Cada uma com risco declarado e jeito de desfazer.
6. **Provar a melhora.** O Claude apaga o próprio histórico em cerca de 30 dias; o ClaudIn guarda o resumo de cada dia e mostra a evolução.
7. **Dizer o que não sabe.** Toda tela lista o que não foi verificado. Nunca "está seguro".
8. **Nada passa por nós.** Não há servidor de dados, conta nem nuvem. A única conexão do produto com a gente é a checagem da licença.
9. **A IA é a do usuário, e ela rotula; quem conta é o programa.** As análises usam o Claude de quem instalou, com um consentimento de um clique, e o gasto fica à vista. Nenhum número vem da IA, e o relatório funciona sem ela.
10. **Zero atrito.** O usuário nunca escreve um pedido para a IA. As perguntas são nossas, rodam sozinhas, e o que ele não quer ver ele desliga com um clique.
11. **Português primeiro.** Texto pensado para brasileiro que não é da área. Estrutura pronta para outros idiomas.

## 6. O que não é

| Não é | Porque |
| :- | :- |
| Aplicativo de computador | decisão do dono em 14/12/2026: tudo é entregue como o Claude entrega, gerando um HTML |
| Serviço com conta, nuvem ou histórico guardado fora | os dados são do usuário e ficam com ele; o único serviço é a licença |
| Serviço nosso de IA | as análises usam o Claude do próprio usuário; não há IA nossa, servidor nosso nem custo nosso por relatório |
| IA que calcula | todo número sai de um programa, igual toda vez; a IA só dá nome e explica |
| Medidor para várias IAs | só Claude Code |
| Scanner de falhas no código | outra categoria; o relatório diz isso em "não verificado" |
| Proteção em tempo real | mede depois; não barra nada |
| Garantia de segurança | regra de permissão não é barreira absoluta, e o relatório diz isso |

## 7. Limites honestos

- **Só Claude Code e só esta máquina.** Uso no chat, no celular ou em outro computador não aparece.
- **Cerca de 30 dias de detalhe.** É o que o Claude guarda por padrão. Daí para trás, vale o que o ClaudIn já tiver registrado e os totais que o Claude mantém.
- **Formato não documentado.** O histórico do Claude muda sem aviso. O produto precisa de manutenção a cada mudança e avisa quando não reconhece o formato. Isso pesa num produto de licença vitalícia (seção 10).
- **Depende de um recurso recente do Claude Code** (mods) para medir sem ocupar a conversa, para chamar o Claude do usuário nas análises e para não exigir Node. Versão mínima em `06-plugin-e-distribuicao.md`.
- **Ritmo ainda sem validação.** As métricas existem; a nota só aparece com amostra suficiente.
- **As análises com IA gastam o plano do usuário.** Pouco, e com o valor à vista, mas gastam. Perto do fim do limite, o ClaudIn não as roda.
- **A IA pode errar.** Um assunto pode sair com o nome errado; um pedido pode ser marcado como vago sem ser. Por isso tudo que ela escreve vem marcado, pode ser escondido e nunca vira nota.
- **Com as análises ligadas, o que o usuário digitou vai para o provedor de IA dele.** Não para nós. É o mesmo lugar para onde as conversas já foram, mas o produto diz isso com todas as letras.
- **A licença é um controle para usuário honesto.** O código roda na máquina de quem instala; quem quiser burlar, burla.

## 8. O que já se sabe

Dois casos medidos antes deste plano, com um kit de perguntas rodado dentro da própria IA:

1. **Primeiro caso**: um vibe coder com projeto em produção, acompanhado de perto por alguns dias. Os números são de terceiro e só podem ser usados fora daqui com autorização dele. O que se viu ali inspirou os insights novos (`04-metricas.md`, seção 5.4).
2. **Teste 2**: a máquina do dono do produto, em 13/12/2026. É a base do aceite (`07-testes-e-aceite.md`).

Lições que moldaram o desenho:

| Lição | Consequência |
| :- | :- |
| Escrita de cache foi 3,7% dos tokens e até metade do custo | a unidade é custo, não tokens |
| A tela `/usage` mostrava 64% ao lado de "subagentes"; a medição direta deu 7,6% | as parcelas daquela tela se sobrepõem; o ClaudIn mostra parcela do custo |
| Os achados de segurança saíram de arquivos de configuração, sem IA | segurança do jeito de trabalhar é barata de medir e convincente |
| O histórico local não viu uso feito fora da máquina | "não verificado" é parte do relatório |
| Medir com perguntas custou cerca de 0,9 milhão de tokens e cada pergunta contou de um jeito | todo número sai de programa; a IA só dá nome e explica, e lê pouco |
| No primeiro caso, o dono não conseguia ler as telas do Claude nem priorizar o que fazer | tradução, três ações em ordem, passo a passo |

## 9. Concorrência

Pesquisa refeita em 14/12/2026. **Ler o histórico local do Claude Code e mostrar em painel é uma categoria cheia, quase toda gratuita e de código aberto.**

| Grupo | Exemplos | O que fazem | Para quem |
| :- | :- | :- | :- |
| O próprio Claude | `/usage`, `/insights`, `/stats`, `/context`, `/doctor` | limite do plano, o que mais pesa com dicas, tecla que aplica parte delas, relatório em HTML sobre o jeito de trabalhar | quem lê inglês e entende os termos |
| Medidores de terminal | ccusage, Claude Code Usage Monitor | tokens e custo por dia, mês e conversa; previsão de limite | desenvolvedor |
| Painéis locais | claude-usage, Sniffly, cc-lens, ClaudeSavvy, ccboard, claude-code-insights | gráficos de custo, tokens, projetos, erros, mapa de atividade | desenvolvedor |
| Relatório em arquivo único | claude-usage-dashboard, claude-code-usage-analyzer | uma página HTML autossuficiente com horas, projetos e limite | desenvolvedor |
| Estilo retrospectiva | cc-wrapped, claude-wrapped, claude-entropy, Claude Insights | resumo visual do ano, cartão para compartilhar | desenvolvedor, tom de brincadeira |
| Três pilares com conta | Branchmore | custo, ações arriscadas do agente e produtividade, com conta na web | desenvolvedor |
| Para equipes | painel de analytics da Anthropic, OpenTelemetry com Grafana | uso por pessoa e por time | gestor |

Na pesquisa não apareceu ferramenta dessa categoria feita para quem não é desenvolvedor, em português, com segurança do jeito de trabalhar e ações com risco declarado. Esse é o espaço do ClaudIn.

Análise com IA também não é exclusividade: o `/insights` do próprio Claude lê as conversas com IA, e pelo menos um painel de terceiros anuncia insights gerados por IA. O que o ClaudIn faz de diferente é ligar a leitura da IA ao dinheiro e ao risco (custo por assunto, pedidos repetidos), fazer isso sozinho e em português, e deixar o usuário esconder o que não quer.

Riscos que o dono precisa ter em mente:

1. **Concorrentes gratuitos.** O ClaudIn é pago; quem compara só funcionalidade acha alternativa grátis. O que se vende é o público (leigo), o idioma, a experiência e os insights.
2. **O Claude evolui.** `/usage` já dá dicas e aplica parte delas; `/insights` já gera HTML. Se a Anthropic traduzir e simplificar, parte do valor some. Mitigação: histórico longo, segurança, insights próprios e acabamento.
3. **Manutenção sem receita recorrente.** Licença vitalícia com um formato de dados que muda sem aviso.

## 10. Modelo de negócio

**Licença vitalícia**, paga uma vez. Sem assinatura, sem conta no produto, sem créditos. O único serviço por trás é o controle da licença, de preferência o da própria plataforma de venda. As análises com IA rodam no plano do usuário, então gerar relatório não custa nada para nós. Detalhe, opções e o que precisa de decisão do dono em `10-licenca-e-venda.md`.

O dono usa o produto antes de vender: o piloto (`07-testes-e-aceite.md`, seção 10) decide se vale lançar.

## 11. Uma entrega

Não há mais "entregas 2 e 3". O produto é um só: plugin que gera o relatório, com licença. O que ficou de fora, inclusive o app de computador e o histórico na nuvem que chegaram a ser planejados, está em `11-ideias-para-depois.md`.
