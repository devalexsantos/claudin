# ClaudIn

Plugin do Claude Code (do tipo mod) que gera, na máquina do usuário, um relatório em HTML sobre o trabalho dele com o Claude: gasto, ritmo e segurança. É uma releitura das telas de uso e de insights do próprio Claude para quem **nunca viu código**, em português, com visual caprichado e insights novos. Os números saem de um programa; as análises com IA usam **o Claude do próprio usuário**, com consentimento. Gratuito e de código aberto (MIT), distribuído pelo repositório `devalexsantos/claudin` (`docs/15`). O plano está em `plan.md`; o estado atual, em `PROGRESSO.md`.

## Antes de qualquer coisa

1. Leia `PROGRESSO.md` para saber em que marco estamos.
2. Leia em `plan.md` só a seção do marco atual e os documentos que ela indica.
3. Um marco por conversa. Ao terminar, atualize `PROGRESSO.md`, faça o commit e pare.

## Regras que não se negociam

Detalhe em `docs/08-seguranca-e-privacidade.md`.

- O produto **só lê**. Só escreve em `~/.claudin/`, que não é `~/.claude/`: a pasta do Claude nunca é alterada.
- **Nada passa por nós.** Nenhuma rede: o mod não usa `$.http` (versão aberta, `docs/15`).
- **A IA é a do usuário, só com consentimento gravado.** `$.model.complete` em um arquivo só (`src/io/model.ts`), nas faixas rápida e equilibrada. `$.model.fork` nunca.
- **A IA lê pouco**: o que o usuário digitou (cortado e limpo por `ai/excerpts.ts` e `ai/redact.ts`), os números do relatório e os textos do `/insights`. Nunca respostas da IA, saída de ferramenta, arquivo, comando ou configuração.
- **Nenhum número vem da IA.** IA não entra em nota nem em ganho estimado. O relatório funciona sem ela.
- **Três ganchos** (`session.start`, `command.run` e `ui.render`) e só as chamadas da lista permitida (`docs/06`, seção 6).
- **Nenhum conteúdo fora dos blocos de IA** (texto de conversa, código, argumento de comando, caminho de arquivo editado) em nenhuma saída, registro ou arquivo. **Valor de segredo, em lugar nenhum**, nem em pedido ao modelo.
- O que a IA escreve fica em `~/.claudin/ai/`, em `last.json` e em blocos marcados do relatório. Nunca no resumo da conversa, em aviso, em painel, em registro diário, em `errors.log` nem no relatório anônimo.
- O produto **nunca diz que algo está seguro** e **nunca diz por que** algo aconteceu.
- Esta máquina tem conversas reais, inclusive de cliente. **Não imprima conteúdo de histórico real**; use a sondagem (`npm run probe`), que só mostra nomes de campo e contagens.
- **O que a IA escreve sobre histórico real também é conteúdo.** Não leia nem imprima `~/.claudin/ai/`, `last.json` ou o `report.html` do dono. Quem avalia as análises nos dados reais é o dono.
- **Modelo de verdade só com a decisão D19**, só com texto inventado, anotando quantas chamadas foram. No dia a dia, os testes usam o modelo de mentira (`dev/node-host/fake-model.ts`).
- **Nenhuma linha de histórico real entra no repositório.** Históricos de teste são fabricados.
- **Não altere a configuração do Claude desta máquina** (permissões, modo, ganchos). A pasta do mod é protegida de propósito.
- **Não publique nada, não crie conta, não toque em dinheiro nem em segredo de venda.** Prepare e avise o dono.
- Teste que falha não é desligado nem afrouxado. Número de aceite que não bate é investigado, não forçado.

## Como o código é

- **Regras do código de um mod** (`docs/02`, seção 3): módulos ES com `import` relativo; toda chamada escrita por extenso (`$.fs.read(...)`); função que recebe `$` é `export function` no nível mais alto; nada de `const fs = $.fs`; nome de evento em texto literal; sem APIs do Node; sem `setTimeout`.
- **`$` só em `hooks/register.ts`, `src/app/` e `src/io/`.** Todo o resto é função pura, inclusive `src/ai/`: ele monta o pedido e confere a resposta; quem chama o modelo é `io/model.ts`.
- **A resposta do modelo é dado.** Interpretar como JSON, conferir campo a campo, cortar no limite, mostrar como texto. Nunca vira instrução, marcação, caminho ou comando.
- **Instrução para a IA é código com teste**: cada uma mora em `src/ai/prompts/`, é comparada com um texto guardado, e mudar uma sobe `labelVersion`.
- TypeScript com `strict` e só sintaxe apagável (sem `enum`, sem `namespace`). Imports relativos **sem extensão** (`'./x'`): a validação do Claude Code acusa TS5097 em `'./x.ts'` (Marco 0).
- Código, identificadores e chaves de JSON em inglês. **Comandos em inglês.** Todo texto que o usuário lê existe em inglês e em português do Brasil, com as mesmas chaves, em `plugins/claudin/src/report/messages/` (`en.ts` e `pt-BR.ts`, a partir do Marco 3.6; regras em `docs/14`).
- Nada de pacote do npm dentro de `plugins/claudin/`. Nada de `package.json` lá.
- A interface do relatório (`report-ui/`) não calcula métrica e não faz pedido de rede.
- Dependência nova de desenvolvimento precisa de justificativa em `PROGRESSO.md`.
- Glossário de termos do produto para nomes no código: `docs/02`, seção 5.

## Para quem é o texto

Quem lê o relatório não sabe o que é token, cache, commit ou terminal, em nenhum dos dois idiomas. Antes de escrever qualquer frase de tela, releia `docs/05`, seção 1. Palavra nova entra primeiro no glossário. As mesmas regras valem para o que pedimos que a IA escreva: estão dentro das instruções de `docs/12`.

### O argumento é economia de tokens (decisão D36)

Mostrar gasto em dólar dá a quem lê a sensação de que está pagando algo a mais. Por isso, o relatório e tudo o que se construir depois falam em **economia de tokens**: quanto dá para economizar e quanto já foi economizado. Isso também é o argumento de venda.

- Fale em **porcentagem do uso e em tokens**, para todos, pague a pessoa por plano ou pelo uso. Quem tem plano vê também a parte do limite.
- **Dólar fica só em "ver detalhes" do Uso de tokens e no Sobre**, sempre como preço de tabela. Nunca aparece em destaque, nota, resumo da conversa, aviso, painel ou análise com IA.
- Sempre que der, a funcionalidade, a tela ou a frase nova deve responder **"quanto isso economiza?"**. Use "uso" e "economia" no lugar de "gasto" e "custo".
- A regra detalhada está em `docs/05`, seção 1, regras 3 e 10.

## Comandos

Dentro de `dev/`:

| Comando | Faz |
| :- | :- |
| `npm run check` | tipos, testes, testes do mod, lista permitida e arquivos gerados em dia. Tem de passar antes de todo commit |
| `npm test` | vitest: unitários, dourados, privacidade, paridade, análises com o modelo de mentira |
| `npm run test:mod` | `claude plugin test` dentro de `plugins/claudin/` |
| `npm run validate` | `claude plugin validate` e conferência da lista permitida |
| `npm run build` | compila o relatório e gera `template.generated.ts`, `prices.generated.ts` e `version.ts` |
| `npm run probe` | sondagem do formato real, sem conteúdo |
| `npm run acceptance` | aceite contra o Teste 2 (precisa da amostra local; roda com as análises com IA desligadas) |
| `npm run eval:ai` | avaliação das análises com o modelo de verdade, sobre o conjunto sintético. **Gasta o plano do dono: só com a decisão D19** |

Rodar de verdade, sem abrir conversa: `claude -p "/claudin" --plugin-dir ./plugins/claudin`. Com `CLAUDIN_HOME` apontando para uma pasta de teste sem consentimento gravado, essa execução não chama o modelo.

Não edite à mão os arquivos `*.generated.ts` nem `version.ts`.

## Quando parar e perguntar

- Decisão marcada como "do dono" em `plan.md`, seção 3, que bloqueia o marco e não tem resposta.
- Qualquer coisa que exija copiar, mover ou apagar histórico real.
- Qualquer chamada ao modelo de verdade que não esteja coberta pela decisão D19, e qualquer vontade de mandar ao modelo algo além do que `docs/12`, seção 4, permite.
- Divergência entre o que a máquina mostra e o que os documentos dizem que mude uma métrica, uma regra de privacidade ou o desenho do mod.
- Qualquer coisa que precise de um valor que só o dono tem (conta, chave, pagamento).
- Qualquer ação que saia desta máquina.
