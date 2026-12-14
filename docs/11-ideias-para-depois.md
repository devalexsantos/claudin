# 11 · Ideias para depois

Tudo aqui está **fora** do produto descrito em `plan.md`. Fica registrado para não se perder e para ninguém começar por conta própria. Cada item só entra em plano depois de decisão do dono.

## 1. Descartado pelo dono em 14/12/2026

Estes itens chegaram a ser planejados e foram tirados. Não reabrir sem pedido explícito.

| Item | O que era | Por que saiu |
| :- | :- | :- |
| App de computador (Electron) para Mac e Windows | janela própria, adicionar projeto apontando a pasta, ressincronizar | o produto passou a ser entregue como o Claude entrega: um relatório em HTML |
| Conta com login e senha | entrar para usar | o único serviço por trás é a licença |
| Histórico na nuvem | o registro diário sobreviver à troca de computador | nenhum dado do usuário chega até nós |
| Créditos e recursos pagos por uso | análise feita com IA em servidor nosso | as análises usam o Claude do próprio usuário; não há custo nosso por relatório nem dado chegando até nós |
| Medir várias IAs (Codex, Gemini e outras) | um leitor por IA, relatório separado por IA | só Claude Code |

O que sobra de útil dessas ideias, se um dia voltarem: o registro diário (`DayRecord`) já é um formato pequeno, sem conteúdo, pronto para ser exportado; o leitor do Claude fica atrás de um contrato próprio (`parse/` e `io/history-files.ts`), o que facilita acrescentar outra fonte.

## 2. Levar o histórico para outro computador, sem nuvem

`/claudin exportar` gravaria um arquivo com os registros diários; `/claudin importar <arquivo>` leria no computador novo. Resolve a troca de máquina sem servidor. Cuidado: o arquivo tem nomes de projeto; oferecer a versão anônima.

## 3. Um olhar rápido dentro do Claude

O mod pode abrir um painel ao lado da conversa, desenhar acima do campo de mensagem e pôr uma linha de estado. Usos possíveis:

- um painel pequeno com as três notas e a primeira ação, para quem não quer abrir o navegador;
- o tamanho da conversa atual com a cor da régua, sempre visível.

A primeira versão já usa painéis, mas só para três coisas pontuais: a pergunta de consentimento, os ajustes e a chave da licença.

Cuidados: o painel só desenha texto, caixas e botões em todas as superfícies (gráfico em SVG só no app e no VS Code); e tudo que fica sempre na tela precisa ser desligável.

## 4. Aviso na hora

Em vez de medir depois, avisar durante: "esta conversa passou de 150 mil", "você vai apagar uma pasta inteira", "duas conversas estão publicando ao mesmo tempo". Tecnicamente é um gancho em eventos de ferramenta ou de turno.

Cuidados antes de fazer:

- Um mod que observa cada comando é exatamente o tipo de extensão que o ClaudIn aponta como ponto de atenção. Hoje o produto promete **três ganchos**, nenhum deles em ferramenta ou em pedido; isso mudaria a promessa. Tem de ser opcional, explicado e desligável.
- Cada gancho acrescenta atraso a cada ação da IA.
- Barrar uma ação é virar controle de segurança, e o produto hoje só mede.

## 5. Aplicar ações

O produto aplicaria as ações de risco baixo: mostra exatamente o que muda, guarda cópia do arquivo de configuração, aplica e oferece desfazer. Nunca para ações "com acompanhamento". Exige desenho cuidadoso: mexer em regra de permissão é mexer em controle de segurança, e hoje o produto promete só ler. O próprio Claude já aplica parte dos ajustes de gasto pela tela `/usage`; o ClaudIn aponta para lá.

## 6. Mais insights

| Ideia | Fonte | Observação |
| :- | :- | :- |
| Tamanho do que foi entregue (linhas e arquivos por entrega) | `git log --numstat` | número de vaidade; só se o piloto pedir |
| Pedido que mais custou | histórico | sem mostrar o texto; só dia, hora e conversa |
| Quanto tempo a IA esperou por você | tempos de resposta do usuário em `session-meta` | o inverso de "tempo esperando" |
| Semana típica contra esta semana | registros diários | precisa de pelo menos 8 semanas |
| Custo de um modelo mais barato, por tipo de tarefa | histórico | hoje só existe a conta do período inteiro (N8) |

Regras de `04-metricas.md`, seção 5.1, valem para qualquer um.

Ideias para a camada de IA, todas com as regras de `12-analises-com-ia.md`:

| Ideia | Observação |
| :- | :- |
| Ler também as respostas da IA, não só o que o usuário digitou | permitiria apontar onde a IA entendeu errado; custa muito mais e manda muito mais conteúdo. Só com novo consentimento |
| Perguntar ao relatório ("por que terça foi tão cara?") | o usuário escreveria a pergunta em um campo de painel; a IA responderia só com os números do relatório |
| Leitura do mês e do trimestre | mesma análise I1, com os registros diários |
| Sugestão de ordem para as ações | hoje a ordem é do programa, e deve continuar sendo; a IA poderia só explicar a ordem |
| Tradução feita pelo navegador | Chrome e Edge de computador têm tradutor no próprio aparelho; não vale para Firefox, Safari e celular, e pode não funcionar em arquivo aberto do disco |

## 7. Cartão para compartilhar

Uma imagem ou uma página curta com os destaques do mês, pensada para rede social, no estilo das retrospectivas que já existem para o Claude Code. Ajuda a divulgar. Tem de sair do modo anônimo e não pode mostrar custo sem o usuário escolher.

## 8. Real em vez de dólar

Mostrar valores em reais exige cotação. Sem rede, o usuário informaria a cotação em um arquivo de configuração. Decisão D13 mantém só dólar na primeira versão.

## 9. Outros idiomas

Os textos já moram em catálogo de mensagens. Falta traduzir e revisar o tom para inglês e espanhol, e traduzir as tabelas de rótulos dos dados do `/insights`.

## 10. Lembrete

Um aviso discreto ("faz 7 dias desde o último relatório") ao abrir o Claude. Só com consentimento, porque seria o mod fazendo algo sem o usuário pedir.

## 11. Régua calibrada

Os limites da régua são provisórios e nenhum dado de uso chega até nós, então não há como calibrar com dados de muitos usuários. Caminhos possíveis: pedir no piloto que as pessoas enviem por conta própria o relatório anônimo; publicar de onde vem cada limite e aceitar correções.

## 12. Leitura mais rápida

Só se o Marco 0 ou o uso real mostrarem necessidade:

- ler só o final de um arquivo de conversa que cresceu, em vez de reler inteiro;
- interpretar linhas com um módulo WebAssembly (`$.wasm`);
- adiantar a leitura em passos pequenos ao abrir a sessão (decisão D12).

## 13. Visão de mentor ou de equipe

Um mentor acompanha a evolução de vários clientes; um líder, a de um time. Sem nuvem, seria por troca de relatórios anônimos ou de arquivos exportados (item 2).

## 14. Comparação com outros usuários

"Você gasta mais que a maioria dos vibe coders parecidos." É a única coisa que só um servidor nosso entregaria: exige números de muita gente, com consentimento. Não precisa de IA. Mudaria a promessa de que nada passa por nós, então é decisão grande.

## 15. Diretórios e alcance

- Submeter o plugin ao diretório de plugins da Anthropic (passa por revisão).
- ~~Versão gratuita como porta de entrada~~: descartada pelo dono em 14/12/2026. O produto é só pago.
- Servidor MCP ou skill como alternativas de instalação para quem não pode usar mods. Custam contexto em toda conversa e um turno da IA por uso; só se um canal de distribuição exigir.
