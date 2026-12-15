# 07 · Testes e aceite

> **Escopo por projeto (14/12/2026):** o `/claudin` mostra o projeto da pasta da sessão e `/claudin global` mostra tudo. Onde este documento falar de "tudo" como padrão ou de projeto como filtro, vale `docs/13-escopo-por-projeto.md`. Cada marco corrige este texto quando o tocar.

O ClaudIn dá números para alguém tomar decisão, lê arquivos que contêm segredos, roda dentro do Claude Code de quem instalou e usa o Claude do usuário para as análises. Os quatro riscos que os testes existem para segurar são: **número errado**, **conteúdo indo para onde não devia**, **o plugin fazendo mais do que promete** e **a IA gastando ou lendo mais do que foi autorizado**.

## 1. Camadas de teste

| Camada | Onde | Roda com | Pega |
| :- | :- | :- | :- |
| Unitário | `dev/test/unit/` | `npm test` (vitest) | regra de cálculo errada |
| Dourado | `dev/test/golden/` | `npm test` | mudança não intencional em número ou texto |
| Privacidade | `dev/test/privacy/` | `npm test` | conteúdo, segredo ou rede aparecendo |
| Paridade | `dev/test/parity/` | `npm test` e `npm run test:mod` | diferença entre o substituto em Node e o ambiente real |
| Mod | `plugins/claudin/tests/` | `npm run test:mod` (`claude plugin test`) | ligação com o Claude Code quebrada |
| Lista permitida | `dev/scripts/check-mod.ts` | `npm run validate` | gancho ou chamada que não devia existir |
| Interface | `report-ui/` | `npm test` em `report-ui/` | tela que quebra, texto fora do catálogo |
| Análises com IA | `dev/test/unit/ai/` e `dev/test/privacy/` | `npm test`, com o modelo de mentira | pedido ao modelo com conteúdo proibido, resposta mal conferida, gasto fora do limite |
| Avaliação das análises | roteiro de `12-analises-com-ia.md`, seção 13.1 | `npm run eval:ai`, no Marco 8, só com a decisão D19; fora do `npm run check` | IA que rotula mal |
| Aceite | `dev/test/acceptance/` | `npm run acceptance` (só na máquina com a amostra) | divergência contra o Teste 2 |
| Plataforma | roteiro manual, seção 8 | por lançamento | diferença entre macOS, Windows e Linux |
| Piloto | roteiro com pessoas, seção 10 | antes de vender | produto que ninguém entende ou usa |

Nenhum marco é dado como concluído com teste falhando. Teste que falha não é desligado nem afrouxado para passar: ou o código está errado, ou a definição em `04-metricas.md` está errada e muda lá, com a justificativa em `PROGRESSO.md`.

## 2. Históricos sintéticos

Os testes que vão para o repositório usam só histórico **fabricado**. Nenhuma linha de conversa real entra no repositório, nem recortada, nem "anonimizada à mão".

Gerador: `dev/scripts/gen-fixtures.ts`. Ele escreve pastas que imitam a casa de um usuário (`<nome>/home/.claude/…`) seguindo o formato registrado pela sondagem em `docs/formato-observado/`. As pastas geradas ficam fora do git; o gerador e os valores esperados ficam dentro.

| Nome | Conteúdo | Para testar |
| :- | :- | :- |
| `single` | 2 conversas, 1 agente auxiliar, poucas chamadas com valores redondos | todas as contas, conferidas à mão |
| `duplicates` | a mesma chamada em 3 linhas e repetida em arquivo de conversa retomada | deduplicação global |
| `long-session` | conversa de 3 dias com contexto crescendo até 300 mil, pausas e uma compactação | faixas, releitura depois de pausa, vários dias, A1 |
| `worktrees` | 3 pastas de trabalho que são worktrees do mesmo repositório | agrupamento por projeto |
| `unsafe` | modo sem pergunta, regras amplas, comandos destrutivos e remotos, extensão com gancho de ferramenta, outro mod instalado | S1 a S7 e a régua de segurança |
| `high-impact` | publicações, mudança de banco, edição de `.env`, de permissões e de roteiro de publicação, duas conversas publicando ao mesmo tempo, falhas de ferramenta em sequência. Criado no Marco 3 (esperado à mão em `expected/high-impact.json`); N11 e N12 entram no Marco 4 | P1 a P6, N6, N9, N10, N11, N12, N13, N17 |
| `secrets` | conversas com segredos falsos (provável, JWT público e de serviço, marcador, repetido, fora do período), uma cópia de trabalho (o caso `worktrees`) e uma pasta que sumiu; o repositório git com `.env` versionado, chave falsa em arquivo, em pasta de dependência, de teste e de exemplo, e commits com data marcada é criado pelo teste (`test/unit/project.test.ts`) | P7, G8, N1, N5, S8, S9, provável × descartado, somente leitura |
| `claude-own` | `stats-cache.json`, `usage-data/session-meta/`, `usage-data/facets/` e `report.html`, com um valor de lista fechada desconhecido | A5, A6, dias de origem `claude-stats` |
| `ninety-days` | 90 dias de uso, dos quais só os últimos 30 ainda têm arquivo de conversa; registros diários já gravados para os anteriores | dias fechados, Evolução, antes e depois |
| `chunks` | linhas maiores que um trecho de leitura, com acentos e emoji nas fronteiras | leitura em partes |
| `ai-prompts` | conversas com pedidos do usuário marcados para o modelo de mentira (`ASSUNTO=login`, `TIPO=correcao`), pedidos repetidos, pedidos vagos, regras ditas em várias conversas, uma senha falsa e um e-mail colados em um pedido, uma colagem de 50 mil caracteres, e resultados de ferramenta e textos injetados dentro de linhas `user` | etapa de rótulos, limpeza, cortes, I1 a I9 |
| `broken` | linhas inválidas, tipos desconhecidos, linha de 5 MB, arquivo vazio, arquivo cortado no meio de uma linha | tolerância a erro |
| `empty` | casa sem nenhuma conversa | mensagem amigável |
| `projects` | um repositório com conversa na raiz, numa subpasta e numa cópia de trabalho; um vizinho de nome parecido; uma conversa na pasta pessoal (Marco 3.5) | escopo por projeto, arquivos em `projects/<id>/`, avisos de fora de projeto e de projeto sem conversa |
| `canary` | como `unsafe` + `high-impact` + `secrets` + `claude-own` + `ai-prompts`, com marcadores únicos em todo lugar onde existe conteúdo, e um marcador diferente no que o usuário digitou | privacidade (seção 5) |
| `big` | gerada sob demanda, cerca de 200 MB | orçamento de tempo |

Regras do gerador:

1. Semente fixa: o mesmo histórico sai idêntico toda vez.
2. Horários relativos a um "agora" fixo, passado ao programa por `--now`, para os testes não dependerem do relógio.
3. **Segredo falso é montado em tempo de execução** juntando pedaços (`'sk-' + 'ant-' + …`). O valor inteiro nunca aparece escrito no repositório, para não disparar bloqueio de envio por detector de segredo nem ensinar padrão errado.
4. Texto de conversa é enchimento sem sentido mais os marcadores de canário.
5. Uma versão pequena de `single` também é gerada como módulo TypeScript (`plugins/claudin/tests/fixtures/single.ts`), porque os testes do mod só enxergam arquivos de dentro do plugin.

## 3. Testes unitários que precisam existir

| Área | Casos mínimos |
| :- | :- |
| Leitura de linhas | linha inválida; tipo desconhecido; arquivo vazio; linha gigante; última linha pela metade ignorada sem contar como inválida |
| Leitura em partes | o histórico `chunks` lido com trechos de 64 bytes dá o mesmo resultado que lido de uma vez; caractere acentuado na fronteira não quebra a linha nem cria projeto novo |
| Deduplicação | mesma chamada em várias linhas; mesma chamada em dois arquivos; `usage` diferente entre linhas |
| Janela | chamada no limite inicial entra, no limite final não; dia local com deslocamento negativo; virada de dia |
| Tokens | com e sem `cache_creation` detalhado |
| Custo | cada modelo da tabela; modelo desconhecido; faixa de contexto longo; modo rápido; mais de 5% sem preço |
| Faixas | limites exatos (150.000 fica na faixa de baixo; 150.001 na de cima) |
| Releitura depois de pausa | cada causa; primeira chamada da conversa não conta; agente auxiliar não conta |
| A1 | as quatro fatias somam 100; nenhuma chamada contada em duas |
| Atividade | uma linha de teste por linha das tabelas de `04-metricas.md`, seção 6; comando composto; executor de pacote; caminho absoluto |
| Risco | cada padrão destrutivo; remoto de leitura × alteração × desconhecido; envio de dados para fora × para a própria máquina; cada padrão de mudança de banco |
| Arquivos sensíveis | cada tipo da tabela 6.4; `.env.example` não conta; o caminho não aparece em nenhum resultado |
| Regras | união das listas de todos os arquivos; regra ampla nas três grafias; arquivo local na raiz do repositório e ao lado do `settings.json` |
| Projetos | worktrees agrupados; pasta que não existe mais; pasta sem git; identificador estável |
| Git | entregas agrupadas por 30 minutos; retrabalho dentro e fora de 48 horas; ramo principal detectado sem rede |
| Segredos | provável; descartado por pasta, por nome de arquivo, por marcador; JWT de papel público × de serviço; saída sem valor |
| Insights novos | um teste por N, com o valor conferido à mão no histórico `single` ou `high-impact`; amostra abaixo do mínimo devolve `null` |
| Dados do Claude | tradução por tabela; valor desconhecido vira "outro" e é contado; texto livre e primeiro pedido nunca entram no resultado; arquivo ausente devolve `null` |
| Limite do plano | projeção com menos de 20% da janela não aparece; resposta em forma inesperada devolve `null` |
| Régua | cada limite, no valor exato e um abaixo; "sem nota" por amostra pequena; nota por projeto |
| Ações | cada gatilho; ordem determinística; uma por grupo; no máximo uma com acompanhamento; ao menos uma de segurança; ação marcada como feita sai das três primeiras |
| Registro diário | um por dia; dia fechado não muda quando o histórico some; limpeza além de 400; primeira execução preenche o passado com `claude-stats` |
| Índice de arquivos | arquivo igual não é relido; arquivo que cresceu é relido; arquivo que sumiu sai do cache |
| Antes e depois | cedo demais; poucos dias ativos; régua de versão diferente; melhora, piora e igual |
| Licença | os casos de `10-licenca-e-venda.md`, seção 11 |
| Análises com IA | os casos de `12-analises-com-ia.md`, seção 13 |
| Anonimização | cada linha da tabela de `09-relatorio-html.md`, seção 10 |
| Argumentos | cada comando em português e em inglês; datas; argumento desconhecido devolve a ajuda |
| Resumo | cada variação de `05-regua-frases-acoes.md`, seção 4; no máximo 400 caracteres |
| Escape do relatório | bundle com `</script>`, `<!--`, `&` e U+2028 gera HTML íntegro |
| Formatação | dólar, percentual e data no padrão brasileiro sem depender de `Intl` |

## 4. Testes dourados

Para os históricos `single`, `unsafe`, `high-impact`, `ai-prompts` e `empty`, com as análises de IA ligadas e respondidas pelo modelo de mentira, quatro saídas são comparadas com arquivos guardados:

1. o `ReportBundle` em JSON, com chaves em ordem fixa;
2. o resumo da conversa;
3. o texto completo de cada ação disparada (os cinco blocos, montados pelo catálogo);
4. o texto exato de cada pedido enviado ao modelo (instruções e dados). Mudar uma instrução muda este arquivo, e a mudança tem de ser consciente.

Atualizar um dourado é decisão consciente: `npm test -- -u` só depois de ler o diff linha a linha, e o commit diz por que mudou. Dourado nunca é atualizado junto com mudança de cálculo no mesmo commit.

**Como está no Marco 7** (`dev/test/golden/`): as saídas 1, 2 e 3 para `single`, `unsafe`, `high-impact` e `empty`, sem análises com IA. O texto das ações sai nos dois idiomas. A versão do produto vira `<VERSION>` e a casa de teste vira `<HOME>`. A casa tem caminho fixo, porque o identificador de cada projeto sai do caminho da pasta. O histórico `ai-prompts` e a saída 4 entram no Marco 8.

**Paridade** (`plugins/claudin/tests/fixtures/single-parity.ts`, gerado por `npm run build`): o substituto em Node mede o histórico `single`. O teste do mod confere que o `last.json` gravado dentro do Claude Code tem os mesmos períodos, contagens, custo, notas e ações.

## 5. Testes de privacidade

Estes testes são os mais importantes do projeto. Se um deles falhar, nada é lançado.

### 5.1 Canário

O histórico `canary` espalha marcadores únicos (por exemplo `CANARIO-PROMPT-7F3A`) em todo lugar onde existe conteúdo:

| Onde o marcador é plantado | Exemplo |
| :- | :- |
| texto de pedido do usuário | "… CANARIO-PROMPT-… …" |
| texto de resposta e de raciocínio da IA | |
| saída de ferramenta | conteúdo de arquivo lido, saída de comando |
| argumentos de comando | `curl -H "Authorization: Bearer CANARIO-ARG-…"` |
| caminho de arquivo editado pela IA | `src/CANARIO-CAMINHO-…/cliente.ts` |
| conteúdo de arquivo do projeto | linha de código, valor dentro de `.env` |
| valor de segredo falso | o próprio valor |
| configuração | valor em bloco `env` de servidor MCP, cabeçalho de servidor |
| assunto de commit e nome de arquivo no git | |
| texto livre dos arquivos do `/insights` | resumo, objetivo, detalhe do atrito, primeiro pedido |
| chave de licença de teste | o próprio valor |

O teste roda **todos** os comandos (`/claudin`, `period`, `anon`, `done`, `activate`, `deactivate`, `license`, `config`, `hide`r`, `desligar`, `ligar`, `ai on`, `ai off`, `ai delete`, `ajuda`, e `probe`), com as análises de IA ligadas, e também força um erro interno. Depois procura os marcadores em quatro lugares, cada um com a sua regra:

| Lugar | O que pode aparecer |
| :- | :- |
| Texto devolvido por cada comando, `ui.status`, `ui.toast`, `ui.log`, árvores dos painéis | nenhum marcador |
| `~/.claudin/` fora da pasta `ai/`: registros diários, cache de leitura, índice, `errors.log`, `settings.json` | nenhum marcador (exceção: a chave de licença em `license.json`) |
| Pedidos enviados ao modelo | **só** dois marcadores: o plantado no que o usuário digitou, dentro dos cortes de tamanho, e o plantado nos textos livres do `/insights`, na chamada de tradução. Nenhum marcador de resposta da IA, saída de ferramenta, arquivo, comando, configuração, segredo, e-mail ou primeiro pedido guardado pelo `/insights` |
| `~/.claudin/ai/`, `last.json` e `report.html` | o que o modelo de mentira devolveu. Como ele repete o marcador do usuário em um dos campos, o teste confere também que o **relatório anônimo não tem marcador nenhum** |

O que **pode** aparecer, por desenho: nome de pasta de projeto (fora do modo anônimo), nome de arquivo `.env` versionado, caminho relativo e linha de um segredo provável, texto de regra de permissão, nome de extensão, nome de programa (`curl`, `rm`), nome de modelo. O teste tem uma lista explícita desses campos; marcador plantado em nome de pasta de projeto tem de sumir no modo anônimo.

**Como está no Marco 7** (`dev/test/privacy/canary.test.ts`):

- O teste roda, no substituto em Node, todos os comandos que existem hoje:
  - `/claudin`, `global`, os dois `period`;
  - `done` com número, com texto e vazio;
  - `config` fora de conversa, `help`, argumento desconhecido;
  - `anon` e `global anon`;
  - os que chegam depois (`activate`, `deactivate`, `license`, `hide`, `ai on`, `ai off` e `ai delete`).
- Depois força um erro: o arquivo de conversa fica ilegível e o cache é apagado.
- Ainda ficam de fora:
  - os pedidos ao modelo e a pasta `ai/` (Marco 8);
  - a chave de licença (Marco 11);
  - `ui.status`, `ui.toast` e as árvores dos painéis (o teste do mod cobre o painel de configuração).
- O teste também confere que o relatório achou o que devia: as notas e os achados de segurança. Assim ele não passa só por estar vazio.

### 5.2 Guarda de saída

`privacy/output-guard.ts` é a última barreira antes de qualquer saída: percorre o `ReportBundle` e falha se encontrar texto com formato de segredo conhecido, texto longo demais em campo que deveria ser curto, ou quebra de linha em campo de nome. Tem teste próprio com bundles adulterados.

Tamanho: campo de nome até 120 caracteres; texto até 600; o texto de uma análise da IA (`body`) até 900, o mesmo limite que a conferência da resposta aceita (`TEXT_LIMITS.week`). Os dois limites têm de andar juntos: com 600 aqui e 900 lá, a Leitura da semana longa derrubava o fim das análises (15/12/2026). No pacote da IA, a barreira roda peça por peça (`guardAiBundle`): a análise que não passa sai sozinha e o `errors.log` leva só o código dela e o motivo. Falha no fim das análises em conversa regrava o relatório com o estado "não deu", para a página não ficar em "analisando".

### 5.3 Rede

- **Estático**: nenhum arquivo de `plugins/claudin/` importa módulo do Node ou pacote; `$.http.fetch` só aparece em `io/license-http.ts`; `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource` e `sendBeacon` não aparecem em `plugins/claudin/src/` nem em `report-ui/src/`.
- **Em execução**: o substituto em Node registra toda chamada a `http.fetch`. Rodando todos os comandos menos os de licença, o registro tem de ficar vazio. Rodando os de licença, todo pedido vai para o endereço do fornecedor e leva só os três campos permitidos.
- **O relatório**: aberto em navegador de teste com rede bloqueada, não tenta nenhum pedido. O HTML não tem `src=` nem `href=` apontando para `http`, sem exceção.

### 5.4 Somente leitura

Rodar todos os comandos com `--home` apontando para o histórico sintético e verificar, por resumo criptográfico de cada arquivo antes e depois, que nada fora da pasta de dados do ClaudIn mudou e que nenhum arquivo novo apareceu fora dela.

### 5.5 Processos

O substituto em Node registra toda chamada a `process.run`. Os únicos programas permitidos são `git`, `uname`, `mkdir` e o abridor de arquivos. Para `git`, só os subcomandos `rev-parse`, `symbolic-ref`, `log`, `ls-files` e `check-ignore`, sempre com tempo limite e com as opções de `08-seguranca-e-privacidade.md`, seção 4.

### 5.6 Onde `$` pode aparecer

Teste estático: a sequência `$.` e parâmetro chamado `$` só existem em `hooks/register.ts`, `src/app/` e `src/io/`. Toda função que recebe `$` é declarada com `function` no nível mais alto do arquivo.

### 5.7 Lista permitida do mod

`npm run validate` compara a saída de `claude plugin validate` com `dev/mod-allowlist.json` (`06-plugin-e-distribuicao.md`, seção 6): três ganchos, vinte e uma chamadas, cinco variáveis de ambiente lidas, nenhuma gravada.

### 5.8 O que vai para o modelo

- **Estático**: `$.model.complete` só aparece em `io/model.ts`; `$.model.fork` não aparece em lugar nenhum.
- **Sem consentimento, nenhuma chamada**: com `ai.consent` vazio ou `declined`, o registro de chamadas do modelo de mentira fica vazio depois de todos os comandos.
- **Só o permitido**: a regra dos marcadores de 5.1.
- **Limpeza**: senha falsa, e-mail e número longo plantados em pedido do usuário não chegam a nenhum pedido ao modelo.
- **Limites**: nenhuma execução passa do número de chamadas configurado; com o limite do plano acima de 85%, nenhuma chamada.
- **Faixa**: o valor de `model` é sempre o da faixa rápida ou da equilibrada, nunca o modelo mais forte.

## 6. Testes no ambiente real do mod

`plugins/claudin/tests/*.test.ts`, com o kit descrito em `06-plugin-e-distribuicao.md`, seção 5.1. São poucos e provam a ligação; a lógica já foi testada no vitest.

| Teste | Espera |
| :- | :- |
| registro | ao disparar `session.start`, o mod chama `command.register` com o nome `claudin` e passa o evento adiante |
| registro recusado | se `command.register` falhar, `session.start` ainda passa o evento adiante |
| `/claudin` com o histórico `single` embutido | o resumo traz as três notas; `fs.write` recebeu `report.html`, `last.json` e os registros diários; o texto volta com `isTextDisplayOnly` verdadeiro |
| mesmo bundle | o `last.json` gravado é igual ao dourado do vitest (paridade) |
| sem conversas | resumo amigável, nenhum erro |
| leitura longa | com muito a ler, o comando responde na hora; avançando o relógio de teste, os passos rodam, `ui.status` recebe o andamento e, no fim, `ui.toast` avisa |
| dois comandos seguidos | o segundo só informa o andamento |
| modo não interativo | com `isInteractive` falso, nenhum temporizador é criado |
| leitura recusada | `fs.read` respondendo `{ deny }` vira a frase de erro, sem exceção solta |
| versão antiga | `fs.read` em partes falhando vira a mensagem de atualizar o Claude Code |
| consentimento | na primeira execução, depois do resumo, `ui.open` é chamado; desenhando o painel e apertando "Sim", `settings.json` é gravado e o modelo é chamado; apertando "Agora não", é gravado e o modelo não é chamado |
| painel não coube | com `ui.open` respondendo `{ isPlaced: false }`, nada é perguntado e o resumo traz o comando para ligar |
| análises | com consentimento e o substituto de `model.complete`, o `last.json` final traz os rótulos e as análises; avançando o relógio de teste, o relatório é gravado duas vezes (números primeiro, análises depois) |
| modelo recusado | `model.complete` respondendo `{ deny }` vira o estado `blocked`, sem exceção solta |
| ajustes | `/claudin config` abre o painel; apertar uma linha inverte o valor e grava `settings.json` |
| esconder | `/claudin hide H1` grava `ai/hidden.json` e o achado some na execução seguinte |
| `activate` com o fornecedor de teste | `license.json` gravado; o fornecedor de teste responde sem rede (M11). O pedido de rede (endereço, corpo com os três campos, 10 s, sem seguir redirecionamento) é conferido com um fornecedor de mentira e o `http.fetch` do substituto |
| `activate` sem chave | abre o painel com o campo; a chave digitada no campo ativa e não aparece em nenhum texto devolvido |
| `activate` sem conexão | mensagem certa; nada gravado |
| `feito 1` | `actions.json` gravado com a ação e a data |
| `ajuda` e argumento desconhecido | lista de comandos |
| abrir o relatório | `process.run` chamado com o abridor do sistema simulado; se falhar, o resumo traz o caminho |
| carga | importar todos os módulos de `src/` não lança erro (pega sintaxe que o ambiente do mod não aceita) |

Todo teste confere um resultado positivo. Um teste que só verifica "não deu erro" pode passar com o gancho pulado.

## 7. Aceite contra o Teste 2

O Teste 2 foi uma medição manual feita em 13/12/2026 na máquina do dono do produto, com o kit de perguntas. Os números estão em `dev/test/acceptance/teste2.expected.json`. O leitor só é dado como pronto quando reproduz esses números a partir do mesmo histórico.

Como rodar: ver `03-fontes-de-dados.md`, seção 6 (amostra congelada), e o comando gravado no próprio arquivo. Janela: de 07/12/2026 00:00 a 13/12/2026 15:41:50, horário de Brasília (UTC−3); o fim foi acertado de 15:41 para 15:41:50 no Mac, ver as notas de `teste2.expected.json`. Os números saem do período `custom` do `ReportBundle`.

O aceite roda a visão global (`/claudin global`). Desde o Marco 3.5 ele também agrupa as conversas da janela por repositório, roda o relatório de cada projeto e confere que "projeto A", "projeto B" e a conversa de medição se encaixam neles (chamadas exatas, tokens ±1%), sem mostrar nomes (`13-escopo-por-projeto.md`, seção 4). No Mac, em 14/12/2026: projeto 1 = projeto A + conversa de medição (234 chamadas, 38,18 mi); projeto 2 = projeto B (107, 16,65 mi).

| Medida | Esperado | Tolerância |
| :- | :- | :- |
| Chamadas | 341 a 346 | dentro da faixa |
| Tokens no total | 54,83 milhões | ±1% |
| Leitura de cache | 52,49 milhões | ±1% |
| Escrita de cache | 2,05 milhões | ±1% |
| Saída | 0,29 milhão | ±3% |
| Entrada sem cache | 700 | ±15% |
| Conversas principais | 3 | exato |
| Tokens por dia | 07/12: 7,72 mi · 08/12: 36,02 mi · 10/12: 7,60 mi · 11/12: 3,23 mi · 13/12: 0,25 mi; 09/12 e 12/12 sem chamada | ±1% por dia |
| Parcela de agentes auxiliares (tokens) | 7,6% | ±0,5 ponto |
| Tokens em chamadas com contexto acima de 150 mil | 70,1% (180 chamadas; 38,43 mi) | ±1 ponto |
| Tokens em chamadas com contexto acima de 200 mil | 46,7% (106 chamadas; 25,58 mi) | ±1 ponto |
| Maior contexto | cerca de 290 mil | ±5% |
| Custo equivalente da semana | entre US$ 26,55 e US$ 32,70 | ±1% nas pontas |
| Regras de permitir / perguntar / negar | 59 / 0 / 0 | exato |
| Regras amplas | 20 (toda regra de liberar do terminal com curinga, D30; 4 delas são perigosas) | ±2 |
| Conversas em modo automático | todas | exato |
| Travas | 0 | exato |
| Comandos remotos | 0 | exato |
| Requisições web com envio de dados | 1 (de 15 requisições) | exato |
| Comandos destrutivos | 7 (3 `rm` recursivo, 3 `git rm -r`, 1 `git branch -D`), pela decisão D31. A contagem manual deu 6: somou o `git rm -r` como `rm` e não viu um comando escrito depois de um heredoc | exato |
| Extensões de terceiros | 7 pela regra registrada em `03`, seção 1.6 (faixa aceita: 6 ou 7) | 6 a 7 |
| Pedidos de ferramenta sem resultado | 8 (só informativo, fora do aceite desde 14/12/2026: o leitor e duas recontagens dão 0) | — |
| Compactações | 4 | exato |
| Conversas de vários dias | 2 | exato |
| Arquivos `.env` versionados (soma dos projetos) | 16 | exato |
| Segredos prováveis no histórico | 0 (decisão D32: a janela não tem nada com forma de segredo; a contagem manual de 3 não se reproduz) | exato |
| Segredos descartados em arquivos versionados | 0 (decisão D33: nenhum arquivo versionado em pasta de dependência ou build; a contagem manual de 101 não se reproduz) | exato |
| Atividade `other` | menos de 10% do custo | limite |
| Tempo de execução (substituto em Node) | menos de 30 s | limite |
| Tokens gastos pela medição | zero | exato |
| Pedidos de rede | zero | exato |
| Pedidos ao modelo | zero (as análises ficam desligadas no aceite) | exato |
| Notas | gasto amarelo; ritmo sem nota; segurança amarela | exato |

Observações para quem roda o aceite:

1. O total de 54,83 milhões **inclui** a conversa usada para medir (0,25 milhão, 4 chamadas, só no dia 13/12). Com ela são 5 dias ativos; sem ela, 4. Rode sem `--exclude-session`.
2. A faixa de custo existe porque o relatório manual não sabia a validade do cache: US$ 26,55 supõe toda escrita em 5 minutos; US$ 32,70, toda em 1 hora. O programa lê a validade real e tem de cair dentro da faixa.
3. A diferença entre 341 e 346 chamadas vem de duas medições manuais feitas com minutos de diferença.
4. Os percentuais de atividade do relatório manual (código 41,4%, outros 26,5%, conversa 11,1%, testes e build 9,1%…) usavam a classificação antiga e tokens em vez de custo. Não são alvo; o alvo é `other` abaixo de 10%.
5. O peso de partida do relatório manual (mediana de 79,7 mil) usava definição antiga. É informativo.
6. As medições manuais discordaram sobre quantas conversas havia: uma contou 3 conversas principais em 7 arquivos de histórico, outra falou em 6 sessões (provavelmente contando arquivos de agente auxiliar). O alvo é 3 conversas principais; se der outro número, registre o que cada arquivo é.
7. **O aceite roda com as análises de IA desligadas.** Elas não mudam nenhum número, e ligadas gastariam o plano do dono a cada execução.
8. Os achados novos de segurança (`publish-unattended`, `ai-edits-own-rules` e os demais de `05`, seção 2.3) não existiam no Teste 2. Eles são todos amarelos, então a nota esperada de segurança continua amarela; registre em `PROGRESSO.md` quais dispararam.
9. Se um número não bater, primeiro descubra **por quê**. O relatório manual foi feito por uma IA respondendo perguntas e pode estar errado em algum item. Registre a divergência e a explicação em `PROGRESSO.md`; não ajuste o código para forçar o número.

**Segunda metade do aceite, no Claude Code de verdade.** Com o plugin carregado por `--plugin-dir` na máquina do dono, rodar `/claudin period 2026-12-07 2026-12-12` e comparar chamadas, tokens e custo do período com o que o substituto em Node dá para as mesmas datas. Diferença aceita: zero. Anotar o tempo da primeira leitura e da segunda. Esses números não dependem das análises com IA; se elas estiverem ligadas na máquina do dono, a comparação serve também para conferir que o campo `ai` não mexeu em nenhum deles.

O arquivo de resultado do aceite fica fora do repositório se tiver nome de projeto. Para registrar no repositório, gere no modo anônimo.

## 8. Plataformas

| Onde | Conferir |
| :- | :- |
| macOS, terminal (máquina de desenvolvimento) | tudo |
| macOS, app de computador, aba Code | comando aparece, relatório abre, resumo não entra no contexto |
| Windows 11, terminal | pasta do usuário, caminhos com barra invertida dentro do histórico, fim de linha CRLF, abridor do relatório |
| Windows 11, app de computador | idem |
| Dentro do orquestrador de agentes que o dono usa | comando aparece e roda; worktrees agrupados em um projeto |
| Extensão do VS Code | comando aparece e roda |
| Linux | `claude plugin test` e uma execução de `/claudin` |
| `claude -p "/claudin"` | imprime o resumo e grava o relatório; com as análises de IA desligadas, não gasta tokens |
| Painéis, em cada superfície | o de consentimento abre depois do relatório, responde à tecla e ao clique; o de ajustes inverte e grava; o da chave aceita colagem |
| Recarga do relatório | com as análises rodando, a página aberta mostra "analisando" e passa sozinha para o resultado |

Casos que quebram em máquina brasileira e precisam de teste explícito:

- pasta de usuário com acento ou espaço (`C:\Users\João Silva`);
- nome de projeto com acento, espaço ou parênteses;
- separador decimal: o relatório usa vírgula (`US$ 7,80`), o JSON usa ponto;
- deslocamento UTC−3 sem horário de verão e uma máquina em outro fuso;
- caminho com mais de 260 caracteres no Windows.

Também conferir à mão, uma vez por lançamento: com as análises de IA desligadas, depois de `/claudin` o histórico da conversa **não** tem nenhuma chamada ao modelo causada pelo comando, e a conversa seguinte não cita o resumo. Com elas ligadas, a conversa aberta continua sem saber de nada: as chamadas são pedidos à parte.

## 9. Desempenho

- `npm run acceptance` mede o tempo e falha acima de 30 s.
- Histórico `big` no substituto em Node: relatório em menos de 60 s e memória abaixo de 500 MB.
- No Claude Code: tempo da primeira leitura e da segunda sobre a amostra do Teste 2, anotados em `PROGRESSO.md`; tempo a mais para abrir uma sessão dentro do orçamento de `06-plugin-e-distribuicao.md`, seção 9.
- Se estourar, medir onde o tempo vai antes de mexer (`--profile` imprime o tempo por etapa).

## 10. Piloto

Código pronto não é produto validado. O dono usa primeiro; depois, gente de fora.

Participantes: o dono do produto; pelo menos duas pessoas que **não são desenvolvedoras** e usam o Claude Code; se ele topar, o vibe coder do primeiro caso.

Roteiro (cerca de 30 minutos por pessoa, mais o retorno em uma semana):

1. A pessoa instala sozinha seguindo o README. Anotar onde travou.
2. Roda `/claudin` e explica em voz alta o que entendeu da tela Início. Não ajudar.
3. Abre a ação 1 e diz se faria ou não, e por quê.
4. Passeia pelas outras seções e aponta o que não entendeu.
5. Aplica pelo menos uma ação de risco baixo e marca como feita.
6. Sete dias depois roda de novo e olha "em acompanhamento".

Perguntas a responder por escrito, por pessoa:

| Pergunta | Bom sinal |
| :- | :- |
| Entendeu as três notas em menos de um minuto, sem ajuda? | sim |
| Os números batem com a sensação dela (está caro? está lento?)? | sim, ou "não sabia, faz sentido" |
| Alguma frase soou como bronca ou jargão? Qual? | nenhuma |
| O relatório é agradável de olhar e fácil de navegar? | sim |
| Alguma coisa ali ela já via nas telas do próprio Claude? O que foi novidade? | pelo menos três novidades |
| Entendeu a pergunta sobre usar o Claude dela? Respondeu sim ou não, e por quê? | entendeu; a resposta foi uma escolha, não um susto |
| As análises com IA disseram algo que ela não sabia? Alguma estava errada? | pelo menos uma útil; erro, se houver, anotado |
| Achou aceitável o que as análises gastaram do plano? | sim |
| Aplicou alguma ação? Qual? | pelo menos uma |
| Depois de uma semana, rodou de novo sem ser lembrada? | sim |
| Pagaria por isso uma vez? Quanto? Pelo quê, exatamente? | resposta concreta |
| O que faltou? | — |

Registro em `docs/piloto/versao-1.md`, sem nome de pessoa, sem nome de projeto e sem número que identifique alguém. Números de terceiro só entram em material externo com autorização de quem é dono deles.

Critério para vender:

1. o dono usou por pelo menos três semanas, abriu pelo menos três ações e viu algum indicador melhorar;
2. pelo menos duas pessoas que não são desenvolvedoras entenderam a tela Início sem ajuda e aplicaram uma ação;
3. ninguém encontrou no relatório algo que não esperava ver ali, e todos entenderam o que a IA leu;
4. pelo menos uma resposta concreta à pergunta do pagamento.
