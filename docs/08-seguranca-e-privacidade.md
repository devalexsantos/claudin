# 08 · Segurança e privacidade

Regras obrigatórias. Valem para o produto e para a sessão que o constrói. Onde este documento e outro discordarem, vale este.

O ClaudIn lê o histórico de conversas do usuário, que contém código, dados de cliente e, às vezes, senhas. Roda como mod, **sem isolamento**, com as mesmas permissões de quem usa o Claude Code. E usa o Claude do próprio usuário para as análises. Por isso o que ele promete é pouco, é verificável e tem teste.

O produto tem duas partes com regras diferentes:

- **O núcleo determinístico** lê tudo que precisa para contar e nunca põe conteúdo em saída nenhuma.
- **A camada de análises com IA** lê uma fatia pequena do conteúdo (o que o usuário digitou), só com consentimento, manda para o Claude do usuário e guarda o que a IA escreveu.

## 1. As sete promessas ao usuário

Estão no README e cada uma tem teste que a sustenta.

| # | Promessa | Teste |
| :- | :- | :- |
| 1 | **Só lê.** Não altera histórico, configuração do Claude, projeto nem repositório. Só escreve na própria pasta, `~/.claudin/` | somente leitura (`07`, 5.4) |
| 2 | **Nada passa por nós.** Não existe servidor nosso que receba os seus dados. Sem telemetria, sem checagem de atualização. A única conexão do produto com a gente é a checagem da licença, que leva só a chave e um identificador aleatório | rede (`07`, 5.3) |
| 3 | **A IA é a sua, e só com o seu sim.** As análises usam o seu próprio Claude, pela sua conta. O produto pergunta uma vez, mostra quanto gastou e funciona sem ela | consentimento e medidor (`12`, seção 13) |
| 4 | **A IA lê pouco.** Só o que você digitou nas conversas e os números do relatório. Não lê código, respostas da IA, arquivos nem comandos. O que parece senha é retirado antes | o que vai para o modelo (`07`, 5.8) |
| 5 | **Os números não vêm da IA.** Todo número sai de um programa, igual toda vez. A IA dá nome aos assuntos e escreve explicações, sempre marcadas | conferência de números (`12`, 6.1); testes dourados |
| 6 | **Não mostra segredo.** Nem o valor, nem um pedaço, nem o tamanho | canário e guarda de saída (`07`, 5.1 e 5.2) |
| 7 | **Faz só o que diz.** Três ganchos, uma lista fechada de chamadas, código legível | lista permitida (`07`, 5.7) |

Uma oitava regra é de linguagem: o produto **nunca diz que algo está seguro**. Diz o que verificou, o que encontrou e o que não verificou.

"Nada sai da máquina" **não** é promessa do produto: com as análises ligadas, o que o usuário digitou vai para o provedor de IA dele. O que é promessa, e é verdade, é que nada vai para nós.

## 2. O que pode aparecer, e onde

### 2.1 Núcleo determinístico

Vale para: o resumo na conversa, avisos na tela do Claude, painéis, registros diários, cache de leitura, índice, mensagens de erro, `errors.log`, e todas as partes do relatório que não estão dentro de um bloco de IA.

| Pode | Não pode |
| :- | :- |
| números agregados | texto de pedido do usuário ou de resposta da IA |
| nome do modelo e da ferramenta | conteúdo de arquivo, saída de comando |
| nome do programa de um comando (`git`, `curl`) | argumentos de comando, endereços, cabeçalhos |
| tipo de arquivo sensível alterado ("arquivo de senhas") | o caminho do arquivo alterado |
| nome da pasta do projeto (some no modo anônimo) | caminho completo fora do projeto |
| caminho relativo e linha de um segredo provável (some no modo anônimo) | o valor do segredo, parte dele, o tamanho, o resumo criptográfico |
| tipo do segredo ("chave de API de provedor X") | assunto de commit, nome de ramo, nome de arquivo do git |
| nome de arquivo `.env` versionado | conteúdo de `.env` |
| texto de regra de permissão, saneado | valores de blocos `env` ou cabeçalhos de configuração |
| nome de extensão, saneado | nome de pessoa, e-mail, identificador de conta |
| rótulos de lista fechada dos dados do `/insights` | texto livre dos dados do `/insights`, primeiro pedido de uma conversa |
| estado da licença | a chave da licença (só em `license.json`) |

### 2.2 Camada de análises com IA

| | Pode | Não pode |
| :- | :- | :- |
| **Vai para o modelo** | o que o usuário digitou, cortado e limpo (`12`, seção 4); números e frases do relatório; os textos livres do `/insights`, para traduzir | respostas da IA, saída de ferramenta, conteúdo de arquivo, comando, configuração, nome real do projeto, caminho, o primeiro pedido guardado pelo `/insights`, qualquer coisa que o detector de segredos marque |
| **Volta do modelo e é guardado** | assunto, tipo de trabalho, resumo de pedido repetido, regra, pendência, um jeito melhor de pedir, a leitura da semana, a tradução | número que o programa não enviou; texto maior que o limite de cada campo |
| **Onde fica** | `~/.claudin/ai/`, `last.json` e, dentro de blocos marcados, `report.html` | resumo na conversa, avisos, painéis, registros diários, cache de leitura, `errors.log`, relatório anônimo |

Sem consentimento, nada desta tabela acontece.

### 2.3 Texto que vem de fora

Nome de pasta, texto de regra de permissão e nome de extensão vêm de arquivos que um repositório clonado pode controlar. O que a IA devolve também é texto de fora. Regras:

1. Antes de entrar no `ReportBundle`, tudo passa por `privacy/sanitize.ts`: sem caracteres de controle nem quebra de linha; corte no limite do campo, com reticências.
2. **O resumo que aparece na conversa nunca contém texto vindo de fora nem texto de IA.** Só notas, números e o título de uma ação, todos do catálogo. Assim, mesmo em versão antiga do Claude Code, em que a IA da conversa lê o resumo, nada malicioso chega a ela.
3. No relatório, sempre como texto, nunca como marcação. O bundle é embutido com escape e a página tem política que bloqueia qualquer script que não seja o do próprio relatório (`09-relatorio-html.md`, seções 9.2 e 9.3).
4. Nos painéis, sempre como filho de um elemento `Text`, nunca como `Markdown`.

## 3. O que o programa pode ler

| Pode abrir | Não abre |
| :- | :- |
| arquivos de conversa e de agente auxiliar do Claude Code | `history.jsonl`, `tool-results/`, `file-history/`, `paste-cache/` |
| arquivos de configuração de permissões, plugins e extensões | arquivos de credencial (`.credentials.json`, chaveiro do sistema) |
| `stats-cache.json` e os arquivos de `usage-data/` | o `report.html` do Claude (só confere se existe e a data) |
| arquivos versionados dos projetos em que o Claude trabalhou, para procurar segredo | arquivos não versionados do projeto, exceto para listar nomes `.env*` |
| metadados do git por comandos de leitura | pastas pessoais sem relação com o Claude ou com os projetos |

Limites na varredura de segredos: pular arquivo maior que 1 MB, pular binário, não seguir link simbólico para fora da raiz do projeto, parar em 20.000 arquivos por projeto e avisar.

Leitura de arquivo de conversa: a linha é interpretada, os campos necessários são extraídos e a linha é descartada. O núcleo não grava conteúdo. A camada de IA mantém os trechos do usuário **só em memória**, pelo tempo de uma chamada.

## 4. Git com cuidado

Rodar `git` dentro de um repositório executa o que a configuração daquele repositório mandar. Regras de `io/git.ts`:

1. Só os subcomandos `rev-parse`, `symbolic-ref`, `log`, `ls-files`, `check-ignore` e `worktree list` (este desde o Marco 3.5, para o escopo do projeto). Tudo passa por `src/io/git.ts`; um teste falha se outro arquivo rodar `git`.
2. Nunca `fetch`, `pull`, `push`, `ls-remote`, `clone`, `gc`, nem nada que escreva.
3. Toda chamada com: `--no-pager`, `--no-optional-locks`, `-c core.fsmonitor=false`, `-c core.hooksPath=` apontando para pasta que não existe, `-c core.pager=cat`, `-c core.sshCommand=false`, `-c diff.external=`, `-c log.showSignature=false`, `-c gpg.program=false`, `-c protocol.allow=never`, `-c credential.helper=`, `-c core.untrackedCache=false`; no `log`, `--no-ext-diff` e `--no-textconv` (Marco 5, `SAFE_CONFIG` em `io/git.ts`). Teste de somente leitura: nenhum arquivo do repositório muda depois de uma execução.
4. `GIT_TERMINAL_PROMPT=0` e `GIT_OPTIONAL_LOCKS=0`: no mod não se define variável de ambiente (o produto não usa `$.env.set`). Usar as opções equivalentes de linha de comando; confirmar no Marco 0 que bastam.
5. Tempo limite de 5 s por chamada.
6. Argumentos passados como lista, nunca por interpretador de comandos.
7. Se o `git` não existir, as métricas de projeto ficam vazias e o relatório diz isso.

## 5. O que o programa pode escrever e executar

Escrever: só dentro da pasta de dados (`~/.claudin/` ou `CLAUDIN_HOME`). Nenhum outro lugar, nunca. Isso inclui não criar arquivo temporário dentro de projeto e não tocar em `.gitignore`.

Executar: `git` (seção 4), `uname` (para saber o sistema), `mkdir` (só para a pasta de dados, se necessário) e o abridor de arquivos do sistema, que só recebe o caminho do relatório.

## 6. O mod

Um mod não tem isolamento: pode, em tese, observar cada pedido, cada ferramenta e cada resposta. O ClaudIn se limita por desenho e prova isso:

1. **Três ganchos**: `session.start` (registra o comando), `command.run` filtrado para `claudin`, e `ui.render` filtrado para `Pane` (desenha só os painéis do próprio ClaudIn). Nenhum gancho em ferramenta, pedido, turno, mensagem, rede ou telemetria.
2. **Chamadas permitidas**: as vinte e uma listadas em `06-plugin-e-distribuicao.md`, seção 6.
3. **Chamadas proibidas**: `$.model.fork` (mandaria a conversa aberta inteira para o modelo), `$.prompt.*`, `$.session.messages`, `$.session.send`, `$.tool.*`, `$.mcp.*`, `$.agent.*`, `$.env.set`, `$.process.spawn`, `$.process.open`, `$.store.*`.
4. **`$.model.complete` em um arquivo só** (`io/model.ts`), só com consentimento gravado, só nas faixas rápida e equilibrada.
5. **Conferível por qualquer um**: `claude plugin validate` imprime os ganchos e as chamadas que encontrou no código. O README ensina a rodar.
6. **Nada acontece sem o usuário pedir.** O mod não lê histórico nem chama o modelo ao abrir a sessão ou em segundo plano; só depois de `/claudin`.
7. **Código legível.** O plugin leva os arquivos-fonte, sem minificar, inclusive as instruções que a IA recebe. Só o modelo do relatório é um artefato compilado, e o código dele está no repositório.

Limite conhecido: toda chamada de um mod é um evento que outro mod instalado antes na cadeia pode observar, alterar ou recusar. É assim que uma organização restringe mods. Isso inclui os pedidos ao modelo: **outro mod pode ler o que o ClaudIn manda para a IA**, e o que o usuário digita em um campo de painel. O ClaudIn não tenta contornar; se uma chamada for recusada, ele diz isso e para.

## 7. Rede e modelo

- **Rede nossa.** Um único arquivo (`io/license-http.ts`) chama a rede, só para o endereço do fornecedor da licença, só por `https`, só nos comandos de licença e na revalidação (no máximo uma vez a cada 30 dias). Corpo do pedido: chave, identificador aleatório da instalação, identificador público do produto.
- **Modelo.** Os pedidos à IA não são chamadas de rede do ClaudIn: são feitos pelo Claude Code, com a conta do usuário, para o provedor que ele já usa. O ClaudIn não sabe nem escolhe o endereço.
- O relatório não faz pedido nenhum.
- Sem checagem de versão nova: quem atualiza o plugin é o mecanismo do próprio Claude Code.

## 8. Cadeia de fornecimento

- O plugin não tem dependência: nenhum pacote é instalado na máquina do usuário.
- O que vai **embutido** no modelo do relatório (a biblioteca de interface) é fixado por lockfile em `report-ui/` e listado no README com versão e licença.
- Build reproduzível: rodar o build duas vezes gera os mesmos arquivos. Um teste garante que os arquivos gerados que estão no repositório são os que o código-fonte gera.
- Nenhum segredo no repositório: nem chave de plataforma de venda, nem chave privada de assinatura, nem amostra de histórico.

## 9. Regras para a sessão de construção

Você, sessão que vai escrever o código, trabalha em uma máquina com conversas reais, inclusive de projeto de cliente. Regras:

1. **Não imprima conteúdo de conversa real** na conversa de desenvolvimento, em registro ou em arquivo. Para entender o formato, use a sondagem, que só mostra nomes de campo, tipos e contagens. Para depurar um caso real, imprima só identificadores, contagens e nomes de campo.
2. **O que a IA escreve sobre histórico real também é conteúdo.** Assunto, pedido repetido, exemplo, leitura da semana: nada disso é impresso na conversa de desenvolvimento. Quem avalia as análises nos dados reais é o dono, olhando o relatório dele (`12`, seção 13.1). Você vê só contagens e taxas de resposta válida.
3. **Não mande histórico real para o modelo por conta própria.** Durante o desenvolvimento, as chamadas de verdade usam o conjunto sintético. Rodar as análises sobre o histórico real é ato do dono, na máquina dele, depois de responder ao painel de consentimento.
4. **Não gaste o plano do dono sem ele saber.** Chamada ao modelo de verdade só com a decisão D19 registrada, e anotando quantas foram.
5. **Nenhuma linha de histórico real entra no repositório.** Históricos de teste são fabricados.
6. **A amostra do Teste 2** só é copiada com autorização do dono, fica fora do repositório e é apagada quando o produto for aceito.
7. **Se topar com um segredo real** durante o desenvolvimento, não repita o valor. Avise o dono dizendo tipo e lugar.
8. **Não altere a configuração do Claude desta máquina** para facilitar o trabalho: nada de criar regra ampla de permissão, mudar modo de permissão, desligar gancho ou verificação. A pasta do mod é protegida e o Claude Code pede aprovação a cada edição; é para ser assim.
9. **Não deixe o plugin de desenvolvimento instalado** no perfil do dono sem ele saber. Use `--plugin-dir` ou um perfil de teste.
10. **Não rode comando de rede em repositório do dono**: nada de `git push`, `fetch` ou `pull` em projeto que não seja este.
11. **Não publique nada.** Criar repositório remoto, enviar código, submeter a diretório e criar produto em plataforma de venda são decisões e ações do dono. Prepare os comandos e pare.
12. **Não toque em dinheiro nem em segredo de venda.** Não crie conta, não aceite termos, não faça compra, não peça nem receba chave de API de plataforma ou chave privada. O que só o dono tem, só o dono digita, fora da conversa.
13. **Dados de terceiros** (números do primeiro caso ou do piloto) só entram em qualquer arquivo com autorização de quem é dono deles, e sem nome.
14. **Não instale dependência nova** sem registrar o motivo em `PROGRESSO.md`.
15. **Na dúvida entre mostrar e esconder, esconda** e registre a dúvida.

## 10. Ameaças consideradas

| Ameaça | Resposta |
| :- | :- |
| Texto malicioso dentro de uma conversa tenta manipular a análise | o núcleo não interpreta texto. Na camada de IA, o trecho vai como dado, o modelo chamado não tem ferramentas, e a resposta só é aceita se couber no formato e nos limites. O estrago máximo é um rótulo ou um parágrafo errado |
| A IA inventa um número | todo número do texto tem de existir na entrada; senão o texto é descartado (`12`, 6.1) |
| A IA escreve nome de cliente em um assunto | as instruções proíbem; o texto fica só em `~/.claudin/ai/` e no relatório do próprio usuário; o modo anônimo tira tudo |
| Senha colada em um pedido vai de novo para o modelo | limpeza antes de enviar (`12`, 4.3) |
| O plugin gasta o plano de quem já está sem limite | não roda acima de 85% do limite; teto de chamadas por execução; medidor à vista |
| O plugin usa a IA sem a pessoa saber | consentimento de um clique, gravado; sem ele, nenhuma chamada; teste |
| Nome de pasta, regra ou extensão carrega instrução para a IA da conversa | o resumo da conversa não leva texto de fora; o Claude não lê o resumo nas versões suportadas |
| Nome de pasta, de extensão ou texto de IA tenta injetar script no relatório | escape do bundle, texto nunca tratado como marcação, política que só aceita o script do próprio relatório |
| Repositório com configuração de git hostil | git endurecido (seção 4) |
| Arquivo enorme ou link simbólico em laço trava a varredura | limites de tamanho, de quantidade e de tempo |
| Relatório compartilhado vaza nome de cliente | modo anônimo, que também tira tudo que a IA escreveu; aviso na seção Sobre |
| Arquivo em `~/.claudin/` vira fonte de vazamento | fora de `ai/`, só agregados; `ai/`, `last.json` e `report.html` têm o que a IA escreveu, e um comando apaga esse conteúdo dos três; a chave da licença só em `license.json` |
| Chave de licença de outro produto libera o ClaudIn | conferência do identificador do produto na resposta |
| Alguém troca o endereço do serviço de licença | endereço fixo no código; `io/license-http.ts` recusa qualquer outro |
| Dependência comprometida | plugin sem dependência; o que é embutido é fixado e listado |
| Cópia adulterada do plugin distribuída por terceiros | fora do alcance da primeira versão; o README manda instalar só do catálogo oficial |
| Outro mod observa as leituras e os pedidos ao modelo | limite conhecido da plataforma; documentado na seção 6 e no README |

## 11. Dados pessoais

O plugin não envia dado pessoal para nós. O que trafega na ativação da licença não identifica ninguém além da própria chave.

Com as análises ligadas, o que o usuário digitou vai para o provedor de IA dele, pela conta dele e sob os termos que ele já aceitou com esse provedor. O ClaudIn não é destinatário desses dados. Ainda assim, a página de venda e o README dizem isso com todas as letras, porque o que a pessoa digita pode falar de clientes dela.

Os dados de compra ficam na plataforma de venda. O dono responde pelo aviso de privacidade da página de venda e pelos pedidos de quem comprou; antes de vender, valide esses pontos com alguém da área jurídica. Este plano não substitui essa conferência.

## 12. Termos de uso do provedor

A API de mods oferece `$.model.complete` oficialmente, cobrando na conta do usuário. Antes de vender, **o dono confere** nos termos da Anthropic para plugins e para o diretório de plugins que um plugin pago pode fazer esse uso. É tarefa do dono (`plan.md`, seção 11).

## 13. Se um vazamento for encontrado

1. Parar a distribuição da versão.
2. Escrever o caso de canário que reproduz.
3. Corrigir, lançar e anotar no `CHANGELOG.md` com clareza o que vazava e desde qual versão.
4. Avisar quem instalou, pelos canais que existirem.
