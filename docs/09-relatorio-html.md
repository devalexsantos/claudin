# 09 · O relatório em HTML

> **Comandos em inglês, idioma e configuração (decisão 27, 14/12/2026):** os comandos passam a ser em inglês e o ClaudIn fala inglês ou português do Brasil. Onde este documento divergir, vale `docs/14-idioma-e-configuracao.md`.

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

O relatório é o produto. É o que o usuário vê, o que ele mostra para alguém e o que ele paga para ter. Este documento define o que o relatório contém, como ele se comporta e como é construído. Os textos vêm de `05-regua-frases-acoes.md`; os números, de `04-metricas.md`; as análises com IA, de `12-analises-com-ia.md`; o contrato de dados (`ReportBundle`), de `02-arquitetura.md`, seção 10.

## 1. O que tem de ser verdade

1. **Quem nunca viu código entende** a primeira tela em menos de um minuto, sem ajuda. É critério de aceite (`07-testes-e-aceite.md`, seção 10).
2. **É bonito e calmo.** Parece um relatório feito por alguém cuidadoso, não um painel de monitoramento.
3. **Navega como um site pequeno**: seções, voltar, ligação direta para um bloco.
4. **Tem movimento leve**, que ajuda a ler e nunca atrasa.
5. **É um arquivo só**, abre do disco, funciona sem internet e não faz nenhum pedido de rede.
6. **Conteúdo só dentro dos blocos de IA.** Fora deles, nenhum texto de conversa, código, comando ou valor de segredo. Dentro deles, só o que a IA do próprio usuário escreveu, sempre marcado.
7. **Abre na hora.** Os números aparecem primeiro; as análises com IA chegam depois, sem o usuário fazer nada.

## 2. Princípios de experiência

1. **Três perguntas, nesta ordem, em toda seção**: como estou, por que, o que eu faço.
2. **Uma ideia por bloco.** Cada bloco tem um título em linguagem comum, uma frase com o número principal, um gráfico (no máximo um) e, se houver, a ação ligada a ele.
3. **Detalhe atrás de "ver detalhes".** Tokens, nomes de modelo, tabelas completas e definições ficam recolhidos.
4. **Nota sempre escrita.** VERDE, AMARELO, VERMELHO, SEM NOTA em texto; a cor só reforça.
5. **Frase antes do gráfico.** O gráfico confirma o que a frase disse. Nenhum gráfico exige legenda de cores para ser entendido.
6. **Vazio com explicação.** Bloco sem dado suficiente diz por quê e o que falta. Bloco cujo dado não existe nesta máquina some inteiro.
7. **Sem culpa.** O relatório descreve o que aconteceu; não chama o usuário de descuidado.
8. **Todo comando e toda frase pronta tem botão de copiar.**

## 3. Estrutura e navegação

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  ClaudIn      [ 7 dias | 30 dias | personalizado ]   [ Todos os projetos ▾]│  barra fixa
├───────────────┬────────────────────────────────────────────────────────────┤
│  Início       │                                                            │
│  Gasto        │   conteúdo da seção                                        │
│  Ritmo        │                                                            │
│  Segurança    │                                                            │
│  Seus pedidos │                                                            │
│  Evolução     │                                                            │
│  Ações    3   │                                                            │
│  O que o      │                                                            │
│  Claude diz   │                                                            │
│  Glossário    │                                                            │
│               │                                                            │
│  Sobre        │                                                            │
└───────────────┴────────────────────────────────────────────────────────────┘
```

- **Tela larga** (a partir de 960 px): menu à esquerda, fixo. **Tela estreita**: menu vira uma barra rolável no topo.
- **Período**: 7 dias (padrão), 30 dias, e o personalizado quando existir no bundle. Vale para todas as seções, menos Evolução (que tem a própria escala) e "O que o Claude diz".
- **Projeto**: "Todos os projetos" ou um projeto. Com um projeto escolhido, as seções mostram só os blocos que existem por projeto (lista na seção 4.10); os demais avisam "este bloco vale para todos os projetos".
- **Endereço**: a seção, o período e o projeto ficam no endereço (`#gasto?p=30d&proj=ab12`). Abrir, voltar, recarregar e imprimir preservam o que estava na tela. Nada é guardado no navegador: página aberta do disco não tem armazenamento confiável.
- **Teclado**: Tab percorre menu, seletores e blocos; Enter abre "ver detalhes"; foco sempre visível.
- **Números no menu**: quantidade de ações em aberto; ponto colorido e a palavra da nota ao lado de Gasto, Ritmo e Segurança.

## 4. Seções

Para cada bloco: o que mostra, de onde vem (id em `04-metricas.md`) e o gráfico.

### 4.1 Início

A tela que responde tudo em uma olhada.

**Decisão D36 (15/12/2026):** o topo do Início é o bloco **"Economia de tokens"**, antes dos três cartões: em letra grande, "Dá para economizar até X% do seu uso" (da ação em aberto que mais economiza, de 5% para cima, com o link "ver a ação"); embaixo, depois da primeira ação de uso marcada como feita, "Desde a primeira ação marcada como feita, o uso por dia de trabalho caiu Y%: de A para B tokens" (ou que não caiu, ou que o resultado aparece 5 dias depois). Os números vêm de `report/savings.ts`. O pilar "Gasto" passou a se chamar **"Uso de tokens"**, e todos os números do relatório estão em tokens e porcentagens, para todos; o dólar fica só em "ver detalhes" do Uso de tokens e no Sobre. Onde o desenho abaixo mostra dólar, leia tokens.

```text
7 a 13 de dezembro · 5 dias de trabalho · números medidos nesta máquina

┌─ GASTO ─────────────┐ ┌─ RITMO ─────────────┐ ┌─ SEGURANÇA ─────────┐
│ AMARELO             │ │ SEM NOTA            │ │ AMARELO             │
│ US$ 33 em 7 dias    │ │ poucas entregas no  │ │ a IA trabalha sem   │
│ US$ 6,60 por dia    │ │ período para dar    │ │ perguntar e nada    │
│ de trabalho         │ │ nota                │ │ pede confirmação    │
│ 70% do gasto em     │ │ 2 conversas usadas  │ │ antes de publicar   │
│ conversas longas    │ │ por vários dias     │ │ rm, git e python3   │
│ ▁▇▁▃▂▁▁             │ │                     │ │ liberados           │
│ ver gasto →         │ │ ver ritmo →         │ │ ver segurança →     │
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘

LEITURA DA SEMANA                                                    escrito por IA
Você trabalhou 5 dias e gastou US$ 33. A terça concentrou dois terços do gasto, quase
todo em uma conversa sobre a tela de relatórios. ...

FAÇA PRIMEIRO
1  Uma conversa por tarefa              risco baixo · ganho: pelo menos 7% do gasto   abrir →
2  Perguntar antes de publicar e apagar risco baixo                                   abrir →
3  Tirar os arquivos .env do git        com acompanhamento                            abrir →

O QUE NÃO FOI VERIFICADO
cópia de segurança do banco · uso no chat e em outros aparelhos · falhas no código · ...
```

**Plano ou pagamento pelo uso (decisão D34, 15/12/2026).** O desenho acima é o de quem paga pelo uso. Para quem tem plano (`bundle.billing.kind` igual a `plan`, `docs/04`, seção 0.1), o cartão de Gasto abre com a parte do limite da semana ("62% do limite da semana já usado, agora · volta a zero sex., 14h"), uma barra de progresso com a marca da projeção e, abaixo, os tokens do período ("41 milhões de tokens em 7 dias", com "tokens" ligado ao glossário). O mini-gráfico mostra tokens por dia. Sem limite lido nesta execução, o cartão abre com os tokens. Nenhum dólar na tela Início de quem tem plano; a Leitura da semana também não fala em dólar.

Blocos: cabeçalho com período, dias de trabalho e a frase de origem; três cartões (nota, até duas frases, mini-gráfico do custo por dia no de Gasto, ligação para a seção); "Leitura da semana" (análise I1, bloco de IA); "Faça primeiro" (as três ações); "Em acompanhamento" (ações marcadas como feitas, com o estado do indicador); "O que não foi verificado"; avisos de estado (`05`, seção 8).

### 4.2 Uso de tokens (antes "Gasto")

| Bloco | Conteúdo | Gráfico |
| :- | :- | :- |
| Quanto custou (quem paga pelo uso) · Quanto você usou (quem tem plano) | custo do período, por dia de trabalho, por hora de trabalho (N17); para quem tem plano, os mesmos números em tokens | barras por dia |
| Limite do plano | A4: quanto já foi usado, quando reinicia, projeção. Para quem tem plano, é o primeiro bloco da seção; histórico do limite nos dias em que o `/claudin` rodou (registro diário), com a frase "o limite só fica guardado nos dias em que você gerou o relatório" | barra de progresso com marca da projeção; pontos por dia |
| Para onde foi | A1 | uma barra dividida em quatro fatias, com os valores escritos |
| Custo por assunto | I2 (bloco de IA) | barras horizontais: o nome do assunto vem da IA, o valor vem do programa |
| Em que tipo de trabalho foi o gasto | I3 (bloco de IA) | uma barra dividida por tipo |
| Trabalho novo e releitura | N3 | uma barra dividida em três |
| Conversas mais caras | N2 | três cartões lado a lado |
| Peso de partida | N15, G5 | número grande e tendência |
| Custo por entrega | N1 | número e barras por projeto |
| Mapa da semana | N4 | grade de 7 dias por 4 partes do dia |
| Modelo e esforço | N8 | barras por faixa de modelo |
| Extensões que mais pesam | A2 | barras horizontais, cinco maiores |
| Em que a IA gastou | G7 | barras horizontais por atividade, com nomes traduzidos |
| Ver detalhes | tokens por tipo, por modelo, faixas de contexto, data da tabela de preços. Para quem tem plano, aqui fica o custo equivalente em dólar, com o título "preço de tabela, que você não paga no plano" | tabelas |

### 4.3 Ritmo

| Bloco | Conteúdo | Gráfico |
| :- | :- | :- |
| Seu ritmo de uso | A5, N16 | calendário de dias ativos; barras por hora do dia |
| Tempo de trabalho | P1, P2 | barra dividida: IA pensando, comandos rodando, você |
| Tempo esperando | N10 | barras por tipo de espera |
| Conversa longa responde mais devagar | P3 | linha: tempo de resposta por tamanho da conversa |
| Entregas e retrabalho | P7, N5 | barras por semana, com as correções marcadas |
| Pedidos que você precisou repetir | I4 (bloco de IA) | lista, cada item com quantas vezes e o dia |
| "Não era isso" | I5 (bloco de IA) | número e barras por assunto |
| O que ficou pela metade | I6 (bloco de IA) | lista |
| Publicar sem testar | P6 | número e frase |
| Erros e novas tentativas | N9 | número e frase |
| Tempo sem você | N6 | número e frase |
| Trabalho em paralelo | N13 | número e frase |
| Ver detalhes | programas mais lentos (P4), conversas de vários dias (P5) | tabelas |

Faixa fixa no topo da seção: "Esta parte ainda é experimental: os números estão certos, mas ainda estamos aprendendo o que é bom e o que é ruim."

### 4.4 Segurança

| Bloco | Conteúdo | Gráfico |
| :- | :- | :- |
| O que a IA pode fazer sem perguntar | S1, S2, S3 | três números: conversas em modo sem pergunta, programas liberados, travas |
| O que a IA fez de difícil de desfazer | N11 | barras por tipo, com a parte "em modo sem pergunta" destacada |
| Arquivos sensíveis alterados pela IA | N12 | lista por tipo, com contagem |
| Pedidos arriscados | I9 (bloco de IA) | lista por tipo, com contagem |
| Quem mais vê o que a IA faz | S7 | lista das extensões com a pergunta "você reconhece?" |
| Senhas e chaves | S8, S9 | lista: tipo, arquivo e linha; nunca o valor |
| Em servidores e para fora | S4, S5, S6 | três números |
| O que não foi verificado | `notVerified`, por extenso | lista |

Cada achado traz a frase, a cor escrita e a ligação para a ação correspondente. Rodapé fixo da seção: "Nada aqui garante que o seu sistema está seguro. Mostramos o que foi encontrado nos itens verificados."

### 4.5 Evolução

| Bloco | Conteúdo | Gráfico |
| :- | :- | :- |
| Custo por dia de trabalho | semana a semana, até 400 dias | linha, com marcas nas ações feitas |
| Conversas longas | parcela do gasto, semana a semana | linha |
| Travas e regras liberadas | nos dias medidos | linha em degraus |
| Entregas | por semana | barras |
| Assuntos ao longo do tempo | custo por assunto, mês a mês (`ai.topicTrend`; faz parte da análise I2; bloco de IA) | barras empilhadas, até 5 assuntos e "outros" |
| Limite do plano | leituras guardadas | linha |
| Antes do ClaudIn | dias de origem `claude-stats`: conversas e mensagens por semana, rotulado "contagem do próprio Claude" | barras em tom neutro |
| Ações em acompanhamento | antes e depois de cada ação marcada (`05`, seção 6) | dois números e uma seta |

Seletor próprio: 3 meses, 6 meses, tudo. Com menos de 14 dias de registro: explicação de que os gráficos crescem com o uso.

### 4.6 Ações

Todas as ações disparadas, numeradas. As três primeiras abertas; as demais recolhidas. Cada uma com os cinco blocos, risco, ganho e o comando `/claudin done <n>` para copiar. Filtro por pilar. Ações "com acompanhamento" têm aviso destacado e nenhuma frase pronta.

### 4.7 O que o Claude diz

A6 e I10. Data do último relatório do Claude; "o que você mais pediu", "como terminou", "onde travou", "quanto o Claude ajudou", em barras horizontais com rótulos traduzidos por tabela; os textos que o Claude escreveu sobre as últimas conversas, traduzidos e simplificados pela IA do usuário (bloco de IA, até 10 por vez); botão "abrir o relatório original do Claude" (ligação para o arquivo local; ausente no modo anônimo). Sem dados: como gerar.

Faixa fixa: "Isto é o que o próprio Claude concluiu lendo as suas conversas. O ClaudIn organizou e traduziu os rótulos; os textos, quando aparecem, foram traduzidos pelo seu Claude."

### 4.8 Glossário

Os termos de `05`, seção 7, em lista com busca simples por texto. Cada termo usado em outra seção é uma ligação para cá.

### 4.9 Sobre

Versão do ClaudIn, data e hora da medição, estado da licença, data da tabela de preços, aviso de custo equivalente (para quem tem plano: "os valores em dólar, em 'ver detalhes', são preço de tabela, que você não paga no plano"), a forma de pagar que o ClaudIn deduziu e de onde (limite lido agora, num relatório anterior ou nunca), o estado das análises com IA (ligadas ou não, quantas conversas já foram lidas, quanto usaram do Claude nesta vez e no mês, e o comando `/claudin config` com botão de copiar), "este arquivo foi gerado na sua máquina e não foi enviado a lugar nenhum" (com as análises ligadas, acrescenta: "para as análises, o seu Claude leu o que você digitou nas conversas, pela sua conta"), como gerar a versão para compartilhar (`/claudin anon`), contagens de `diagnostics` em "ver detalhes" e como conferir o que o plugin faz.

### 4.10 O que existe por projeto

Com um projeto escolhido: custo, custo por entrega, conversas mais caras, mapa da semana, entregas e retrabalho, ações de alto impacto, arquivos sensíveis, senhas e chaves, as três notas (N7) e, das análises com IA, custo por assunto, pedidos repetidos, "não era isso" e pedidos arriscados. O resto vale para todos os projetos.

### 4.11 Blocos de análise com IA

Todo conteúdo que vem de `12-analises-com-ia.md` aparece dentro de um componente só, `AiBlock`, para o usuário aprender a reconhecer.

- **Marca.** Um selo "escrito por IA" no canto do bloco, com a explicação ao passar o cursor e ao focar (`ai.badge-tip`). Moldura levemente diferente da dos blocos de número.
- **Número é do programa.** Dentro do bloco, valor em dinheiro, percentual e contagem têm o mesmo estilo dos outros blocos; o que a IA escreveu (assunto, resumo, regra) aparece em texto comum.
- **Nunca em cartão de nota.** Nenhum bloco de IA mostra VERDE, AMARELO ou VERMELHO.
- **Menu do achado.** Cada item que pode ser escondido tem "não mostrar mais", que copia `/claudin hide <código>`. Cada bloco tem "desligar este tipo de análise", que copia `/claudin ai off <I…>`. Depois de copiar: "copiado; cole no Claude".
- **Voltou.** Achado que tinha sido escondido e reapareceu traz a etiqueta "voltou a acontecer".
- **Analisando.** Quando o relatório foi gerado antes de as análises terminarem (`ai.state` igual a `running`), cada bloco de IA aparece como um esqueleto com "Analisando com o seu Claude…", e a página se recarrega sozinha a cada 5 segundos, por até 3 minutos. Depois disso, mostra "As análises ainda não terminaram. Recarregue a página daqui a pouco."
- **Sem achado, sem bloco.** Análise com estado `no-finding`, `off` ou `not-enough-data` não ocupa espaço.
- **Período.** Os blocos que são soma de rótulos acompanham o período escolhido na barra. A Leitura da semana, as pendências, as regras repetidas e a tradução têm período próprio, escrito no bloco (`12-analises-com-ia.md`, seção 6).
- **Estado geral.** Desligada, parcial, sem limite, bloqueada ou com falha: uma faixa só, no topo da primeira seção que teria bloco de IA, com a frase de `05`, seção 3.3.
- **Gasto.** Abaixo da Leitura da semana, uma linha discreta com `ai.usage` (para quem tem plano, `ai.usage.plan`, em tokens).

A recarga usa `location.reload()`, que relê o arquivo do disco e não faz pedido de rede. Como a gravação do arquivo não é atômica, o modelo termina com o marcador `<!--CLAUDIN_END-->`: um script curto no `<head>` confere, depois do carregamento, se o marcador existe; se não existir, o arquivo foi lido pela metade e a página se recarrega em 1 segundo.

**Visto no Marco 0** (Q35, `formato-observado/mod.md`, seção 7). O jeito que funcionou: o script de guarda no `<head>` agenda `location.reload()` para 1 s; o script principal roda em `DOMContentLoaded` (não antes: um script no fim do corpo roda antes de o leitor chegar ao marcador), confere que `document.lastChild` é o comentário `CLAUDIN_END` e só então cancela a guarda. Recuperou cortes em 50%, 85% e 99,9%, com 0 pedidos de rede e 0 violações da política. **Um corte antes do script de guarda (15%) fica parado.** Por isso o script de guarda vem o mais cedo possível no `<head>`, e a troca atômica por `$.fs.rename` (decisão do dono, `06`, seção 6) elimina o caso. Sem ela, o botão "atualizar" fica nos blocos de IA.

**Página provisória do Marco 8.** Até o relatório de verdade (M9), a página provisória lista o campo `ai` como texto, com o selo "escrito por IA", e se recarrega com `<meta http-equiv="refresh" content="5">` enquanto `ai.state` é `running`, sem script (a política da página provisória não tem script). A guarda do marcador de fim descrita acima entra no M9; até lá, `report.html` e `last.json` são trocados de uma vez por `$.fs.rename`, o que já elimina a leitura pela metade.

### 4.12 Seus pedidos

Seção nova, só com análises de IA, entre Segurança e Evolução. É o "treinador" do relatório: como a pessoa pede e o que ela repete.

| Bloco | Conteúdo | Forma |
| :- | :- | :- |
| Jeito de pedir | I7: a parcela de pedidos vagos e até 3 exemplos reais | cada exemplo em duas colunas, "como você pediu" e "um jeito de pedir", com o porquê embaixo e botão de copiar no jeito sugerido |
| Regras que você repete | I8: cada regra com o número de conversas em que foi dita | lista, e no fim a frase pronta para colar no Claude, com botão de copiar |

Faixa fixa no topo: "Isto foi escrito pelo seu Claude, lendo só o que você digitou. Serve de sugestão; quem conhece o seu produto é você."

Sem consentimento, a seção aparece no menu e explica em duas linhas o que mostraria e como ligar.

## 5. Gráficos

Todos em SVG, desenhados por componentes próprios em `report-ui/src/charts/`. Sem biblioteca de gráfico.

| Componente | Uso |
| :- | :- |
| `SplitBar` | uma barra de 100% dividida em fatias, com valor e nome escritos em cada fatia ou logo abaixo |
| `DayBars` | barras por dia ou por semana, com o dia de hoje e os dias sem uso visíveis |
| `HBars` | barras horizontais ordenadas, rótulo à esquerda e valor à direita |
| `WeekGrid` | grade de 7 por 4 com intensidade; o valor aparece ao passar o cursor e ao focar |
| `Trend` | linha ou degraus ao longo do tempo, com marcas verticais nas ações feitas |
| `Progress` | barra de limite com marca da projeção |
| `Spark` | mini-gráfico sem eixos, dentro de cartão |
| `DayCalendar` | quadradinhos de dias ativos |

Regras:

1. Valor escrito no próprio gráfico sempre que couber; dica ao passar o cursor e ao focar com teclado.
2. Cor nunca é o único jeito de distinguir: fatias têm rótulo, linhas têm marcador.
3. Cada gráfico tem um título que é uma frase ("Quinta à noite foi o período mais caro") e uma tabela equivalente para leitor de tela e para impressão.
4. Eixo de dinheiro começa em zero.
5. Paleta com contraste suficiente em claro e escuro e distinguível para daltônicos. As três cores de nota **só** aparecem em notas e achados; gráficos de quantidade usam tons de uma cor neutra.
6. Datas, moeda e separador decimal no padrão brasileiro (`Intl.NumberFormat('pt-BR')` e `Intl.DateTimeFormat('pt-BR')`, que existem no navegador).

**Como ficou no Marco 10.** Além dos oito componentes, `StackRows` (barras empilhadas de 100%, uma por mês, para os assuntos ao longo do tempo: 4 assuntos e "outros") e `Stats` (números grandes com o que contam escrito embaixo). `HBars` é feito em caixas, não em SVG, para o texto não encolher no celular. Frases, totais, séries da Evolução e faixas de estado vêm de funções puras do núcleo (`report/insight-lines.ts`, `report/evolution.ts`, `report/states.ts`). Na impressão, a página monta todas as seções em sequência (menos o Glossário) e esconde botões e seletores. Com um projeto escolhido, os blocos com IA não aparecem: os itens das análises ainda não guardam o projeto (`PROGRESSO.md`, divergências).

## 6. Aparência

A sessão de construção define a direção visual no Marco 9 e **mostra ao dono antes de construir as seções** (decisão D3): uma página de referência em `report-ui` com cores, tipos, cartão de nota, um bloco com gráfico e uma ação aberta.

Requisitos fixos, qualquer que seja a direção:

- Tema claro e escuro, seguindo o sistema, com botão para trocar.
- Fonte do sistema (sem arquivo de fonte externo); texto corrido de 16 px ou mais; números grandes nos destaques.
- Muito espaço em branco; cartões com cantos suaves; no máximo três níveis de destaque por tela.
- Largura de leitura limitada (cerca de 72 caracteres por linha em texto corrido).
- Sem emoji. Ícones simples em SVG, sempre com texto ao lado.
- Legível em notebook de 13 polegadas e em celular.

Referência de partida: o quadro de comparação feito em 14/12/2026 (três pranchas: a tela `/usage` do Claude anotada, um painel e um relatório). Ele usa dados de exemplo e o nome antigo do produto, e **não foi validado pelo dono**. Serve como ponto de conversa, não como especificação.

## 7. Movimento

| Onde | O quê | Duração |
| :- | :- | :- |
| Troca de seção | o conteúdo novo entra com leve subida e transparência | até 200 ms |
| Números de destaque | contam de zero ao valor na primeira vez que aparecem | até 600 ms |
| Barras e fatias | crescem a partir da base, em sequência curta | até 400 ms |
| Linhas | desenham da esquerda para a direita | até 600 ms |
| "Ver detalhes" | abre com altura animada | até 200 ms |
| Botão de copiar | troca para "copiado" por 2 segundos | |
| Cartão de nota | realce suave ao passar o cursor | até 150 ms |

Regras: só transições de CSS e a API de animação do navegador, sem biblioteca; nada em laço; nada que mude de lugar depois de aparecer; nada que atrase a leitura (o texto já está visível enquanto o gráfico anima); com `prefers-reduced-motion`, tudo aparece pronto.

## 8. Licença dentro do relatório

Não há versão gratuita (decisão do dono, 14/12/2026; `10-licenca-e-venda.md`, seção 2). O relatório só é gerado com licença ativa e é sempre completo: não há bloco travado, prévia nem ligação de compra dentro dele. Sem licença, nenhum relatório é gerado, e quem explica como comprar e ativar é a mensagem do comando (`05`, resumo).

## 9. Construção

### 9.1 Tecnologia

| Item | Decisão |
| :- | :- |
| Código | React com TypeScript, em `report-ui/src/` |
| Empacotamento | Vite, saída em **um** arquivo HTML com JavaScript e CSS embutidos e minificados |
| Tamanho | modelo de até 250 KB. Para caber, usar Preact com a camada de compatibilidade no lugar do React (troca de uma linha na configuração do Vite; o código dos componentes não muda). Se alguma incompatibilidade aparecer, voltar ao React e registrar o novo tamanho |
| Estilo | CSS próprio com variáveis; sem framework de CSS em tempo de execução |
| Estado | em memória e no endereço. Sem `localStorage`, sem `sessionStorage`, sem cookies |
| Dados | lidos uma vez de `<script type="application/json" id="claudin-data">` |
| Textos | o mesmo catálogo do núcleo (`plugins/claudin/src/report/messages/`: `en.ts` e `pt-BR.ts`, `docs/14`), importado no build. Uma fonte, dois usos: o resumo da conversa e o relatório |
| Testes | vitest com biblioteca de teste de componentes; capturas de tela com Playwright só em desenvolvimento |

### 9.2 Como o núcleo monta o arquivo

1. O build do Vite gera `report-ui/dist/index.html` com um marcador `<!--CLAUDIN_DATA-->` dentro do bloco de dados e o marcador `<!--CLAUDIN_END-->` como última coisa do arquivo (seção 4.11).
2. `dev/scripts/embed-template.ts` transforma esse HTML em `plugins/claudin/src/report/template.generated.ts` (`export const TEMPLATE = "..."`).
3. Em uso, `report/html.ts` troca o marcador pelo `ReportBundle` em JSON, **com escape**: `<` vira `\u003c`, `>` vira `\u003e`, `&` vira `\u0026`, e os separadores de linha U+2028 e U+2029 viram `\u2028` e `\u2029` (a barra invertida e a letra u escritas por extenso: seis caracteres cada). Assim nenhum texto do bundle consegue fechar o bloco ou abrir uma etiqueta, e o JSON continua válido.
4. O resultado é gravado em `~/.claudin/report.html`.

### 9.3 Isolamento do arquivo

No `<head>`, uma política de segurança de conteúdo que impede qualquer pedido externo:

```html
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'sha256-HASH_DO_SCRIPT'; style-src 'sha256-HASH_DO_CSS';
           img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'">
```

- Os dois resumos são calculados no build a partir do conteúdo exato do `<script>` e do `<style>`.
- O bloco de dados é `application/json`: não é executado e não entra na regra de script.
- Estilos são aplicados por classes e por variáveis de CSS definidas pelo script; **nenhum atributo `style` no HTML**.
- Nenhuma ligação externa no relatório, sem exceção.
- A recarga automática da seção 4.11 relê o próprio arquivo; não é pedido de rede e a política não a impede. Confirmar no Marco 0 (Q35).
- Um teste abre o arquivo em navegador de teste, com rede bloqueada, e falha se houver qualquer tentativa de pedido.

### 9.4 Estrutura do código

```text
report-ui/src/
├── main.tsx            lê o bloco de dados, valida schemaVersion, monta o App
├── App.tsx             barra, menu, roteador por endereço
├── data/               tipos do ReportBundle (importados do núcleo), seletores por período e projeto
├── sections/           Home, Spend, Rhythm, Safety, YourRequests, Evolution, Actions, ClaudeSays, Glossary, About
├── components/         RatingCard, Block, AiBlock, AiBadge, Details, ActionCard, CopyButton, EmptyState,
│                       Banner, AutoReload
├── charts/             os componentes da seção 5
├── theme/              variáveis de cor e de espaço, claro e escuro
└── i18n/               ponte para o catálogo de mensagens e formatadores pt-BR
```

Regras: a interface **não calcula métrica**; soma registros diários para a Evolução e formata. Se o `schemaVersion` do bundle for maior que o que ela conhece, mostra "este relatório foi gerado por uma versão mais nova" em vez de quebrar.

### 9.5 Dados de exemplo

`report-ui/fixtures/` tem um `ReportBundle` para cada estado, para desenvolver e testar sem medir nada:

| Arquivo | Estado |
| :- | :- |
| `full.json` | licença completa, 90 dias, tudo preenchido |
| `first-run.json` | um dia de registro, sem dados do `/insights`, sem limite do plano |
| `few-calls.json` | menos de 20 chamadas |
| `empty.json` | nenhuma conversa |
| `syncing.json` | leitura incompleta |
| `red.json` | achados vermelhos nos três pilares |
| `long-history.json` | 400 dias |
| `anonymous.json` | modo anônimo |
| `unknown-format.json` | modelos sem preço e linhas não reconhecidas |
| `ai-running.json` | análises em andamento: blocos "analisando" e recarga |
| `ai-off.json` | sem consentimento |
| `ai-partial.json` | parte das conversas lida; achado que voltou; uso do mês acima do aviso |
| `ai-blocked.json` | modelo recusado pela organização |

Todos sintéticos, gerados por `dev/scripts/gen-fixtures.ts` a partir dos históricos sintéticos. Nenhum dado real.

## 10. Modo anônimo

`/claudin anon` gera o mesmo relatório sem o que identifica o usuário ou os projetos (`privacy/anonymize.ts`):

| Dado | No modo anônimo |
| :- | :- |
| Nome de projeto | "projeto 1", "projeto 2", por ordem de custo |
| Arquivo e linha de segredo provável | só tipo e contagem |
| Nomes de arquivos `.env` | só a contagem |
| Nomes de extensões | "extensão 1" e o tipo |
| Texto de regra de permissão | só o nome do programa |
| Caminho do relatório do Claude | removido |
| Estado da licença | removido |
| Tudo que a IA escreveu | removido: nenhum bloco de IA, nenhum assunto, nenhum exemplo. No lugar da seção "Seus pedidos", uma linha: "As análises com IA não entram na versão para compartilhar." |

O arquivo é gravado como `report-anonimo.html` e traz uma faixa "versão para compartilhar".

## 11. Impressão e PDF

Folha de estilo de impressão: menu e seletores somem; as seções saem em sequência, cada uma em página nova; "ver detalhes" sai fechado; gráficos sem animação e com a tabela equivalente oculta; cores de fundo mínimas. A seção Sobre explica como salvar em PDF pelo navegador.

## 12. Acessibilidade

- `lang="pt-BR"`, títulos em ordem, uma região principal, menu com rótulo.
- Contraste de texto de 4,5 para 1 ou mais nos dois temas.
- Tudo alcançável e operável por teclado; foco visível.
- Gráfico com nome acessível igual à frase do título e tabela equivalente.
- Texto aumenta até 200% sem cortar.
- Movimento respeita a preferência do sistema.

## 13. Testes da interface

| Teste | O que confere |
| :- | :- |
| Cada arquivo de `fixtures/` renderiza sem erro | nenhum estado quebra a tela |
| Início com `full.json` | três notas escritas, três ações, lista de não verificado |
| Troca de período e de projeto | os números mudam e o endereço acompanha |
| Catálogo | toda frase usada existe; nenhum texto de tela fora do catálogo (varredura do código por texto literal em JSX) |
| Palavras proibidas | nenhuma tela mostra "token", "cache", "MCP", "subagente", "commit", "JSON" fora do Glossário e de "ver detalhes" |
| Isolamento | nenhuma tentativa de pedido de rede; nenhum uso de armazenamento do navegador |
| Escape | bundle com `</script>`, `<!--` e U+2028 em nome de projeto não quebra a página nem executa nada |
| Acessibilidade | verificação automática sem erro grave em cada seção |
| Impressão | captura da versão impressa de `full.json` |
| Tamanho | modelo dentro do limite |
| Blocos de IA | todo texto vindo de `ai` está dentro de um `AiBlock` com o selo; nenhum `AiBlock` contém nota; análise sem achado não ocupa espaço |
| Analisando | com `ai-running.json`, os blocos mostram o esqueleto e a recarga é agendada; com `full.json`, nenhuma recarga é agendada |
| Arquivo pela metade | sem o marcador de fim, a página agenda a recarga |
| Esconder e desligar | os botões copiam exatamente o comando com o código do item |
| Anônimo | `anonymous.json` não tem nenhum texto de IA na tela |
