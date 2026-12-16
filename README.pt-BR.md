# ClaudIn

**Descubra quanto dá para economizar de tokens no seu trabalho com o Claude Code.** O ClaudIn lê o histórico que o próprio Claude Code guarda no seu computador e monta um relatório em português (ou inglês) para quem nunca viu código: quanto do seu uso dá para economizar e como, como o trabalho rende e que riscos aparecem.

Gratuito e de código aberto (MIT). Tudo roda no seu computador.

![O início do relatório do ClaudIn, com dados de exemplo](assets/relatorio-pt.png)

*Imagem feita com dados de exemplo, inventados.* · [Read in English](README.md)

## O que ele faz e o que não faz

- **Só lê.** O ClaudIn lê o histórico do Claude Code e grava apenas na pasta dele, `~/.claudin/`. A pasta do Claude nunca é alterada.
- **Sem rede.** O ClaudIn não faz nenhuma conexão pela internet. O relatório é montado no seu computador e abre no seu navegador.
- **Os números saem de um programa**, não de uma IA: tokens, porcentagem do uso, parte do limite do plano, tempo e conversas.
- **As análises com IA são opcionais** e usam o **seu próprio Claude**, só depois que você autoriza (detalhes abaixo). O relatório funciona sem elas.
- **Não é auditoria de código** e não garante segurança. Ele mostra sinais no jeito de trabalhar.

## O que você precisa

- **Claude Code 2.1.326 ou mais novo** (recomendado: 2.1.339 ou mais novo). Para ver a sua versão, digite `/status` no Claude. No app, ele se atualiza sozinho; no terminal, rode `claude update`.
- Um navegador.

## Instalar

Numa conversa do Claude Code, digite os dois comandos:

```text
/plugin marketplace add devalexsantos/claudin
/plugin install claudin@claudin
```

Ou, num terminal:

```text
claude plugin marketplace add devalexsantos/claudin
claude plugin install claudin@claudin
```

**Ligue a atualização automática:** digite `/plugin`, abra a aba **Marketplaces**, escolha `claudin` e ligue a atualização automática. O Claude Code muda o jeito de guardar o histórico sem aviso, e o ClaudIn precisa acompanhar. Sem isso, atualize à mão com `/plugin marketplace update claudin`.

## Primeiro uso

Digite `/claudin`. Na primeira vez, um painel pergunta o idioma (português ou inglês, com o do seu Claude já marcado). O relatório sai logo depois e abre no navegador.

## Comandos

| Comando | O que faz |
| :- | :- |
| `/claudin` | relatório do projeto da pasta em que você abriu o Claude, dos últimos 7 e 30 dias |
| `/claudin global` | relatório de todos os projetos juntos |
| `/claudin period 2026-12-01 2026-12-15` | acrescenta um período escolhido por você |
| `/claudin done 1` | marca a ação 1 como feita; o relatório passa a medir a economia conquistada |
| `/claudin anon` | grava uma versão sem nomes de projeto, para mostrar a alguém |
| `/claudin config` | idioma, abrir a página sozinho, escopo e período padrão, análises com IA |
| `/claudin ai on` · `ai off` · `ai delete` | liga ou desliga as análises com IA, ou apaga o que a IA escreveu |
| `/claudin help` | lista os comandos |

Os comandos são sempre em inglês, nos dois idiomas.

## Exemplos

1. **"Onde dá para economizar tokens?"** Abra o Claude na pasta do seu projeto e digite `/claudin`. O topo do relatório mostra a ação que mais economiza, em porcentagem do seu uso.
2. **"Como estou em todos os projetos?"** Digite `/claudin global`. Notas de Uso de tokens, Ritmo e Segurança, de todos os projetos juntos.
3. **"Aquela mudança ajudou?"** Faça uma das ações do relatório e digite `/claudin done 1`. Os próximos relatórios medem quanto o seu uso por dia de trabalho caiu.

## Como ler o relatório

- **Economia de tokens**, no topo: quanto do seu uso dá para economizar com a ação que mais economiza e, depois que você marca uma ação como feita, quanto o uso por dia de trabalho caiu.
- **Três notas**, verde, amarelo ou vermelho: **Uso de tokens**, **Ritmo** e **Segurança**. "Sem nota" quando ainda não há dado suficiente.
- **Ações**: o que fazer primeiro, com a economia estimada de cada uma.
- **Valor em dólar**: aparece só em "ver detalhes" e no Sobre, a preço de tabela. **Não é a sua fatura.** Quem tem plano mensal não paga esse valor.
- **Não verificado**: o que o ClaudIn não tem como conferir, como uso em outro computador ou a sua fatura de verdade.

## O que o ClaudIn lê, grava e envia

| | O quê |
| :- | :- |
| **Lê** | o histórico e as configurações do Claude Code em `~/.claude/` (ou `CLAUDE_CONFIG_DIR`); os textos do `/insights` do próprio Claude, se existirem; no projeto atual, o histórico do git e os nomes de arquivos `.env`, para procurar segredos expostos |
| **Roda** | `git` (só comandos de leitura) no projeto atual, e o comando que abre o relatório no navegador |
| **Grava** | só em `~/.claudin/` (ou `CLAUDIN_HOME`): o relatório, um resumo por dia, os seus ajustes e, se você ligou, o que a IA escreveu |
| **Envia** | nada pela internet. Com as análises com IA ligadas, um trecho cortado e limpo vai para o **seu próprio Claude**, pelo Claude Code (veja abaixo) |

Valores de segredo nunca aparecem no relatório, em arquivo nenhum nem em pedido ao modelo. Detalhes: [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md) e [PRIVACY.md](PRIVACY.md).

## Análises com IA

São opcionais. Na primeira vez, o ClaudIn pergunta num painel se pode usar o seu Claude.

- **O que é lido:** só o que você digitou nas conversas, cortado e limpo de senhas e chaves, os números do relatório e os textos do `/insights` do próprio Claude. Nunca as respostas da IA, arquivos, comandos ou configurações.
- **Para onde vai:** para o provedor de IA que você já usa no Claude Code, pela sua própria conta.
- **Quanto usa:** uma parte pequena do seu plano, no modelo rápido, com no máximo 12 pedidos por relatório. O relatório mostra quanto usou, em tokens. Se o limite do seu plano passar de 85%, as análises param sozinhas.
- **Desligar:** `/claudin ai off`. Para ligar de novo: `/claudin ai on`.
- **Apagar o que a IA escreveu:** `/claudin ai delete`.

## Limites

- Só Claude Code e só o que está neste computador.
- O Claude Code guarda cerca de 30 dias de detalhe. O ClaudIn guarda um resumo por dia a partir da primeira vez que roda, e a evolução cresce com o tempo.
- O Ritmo é experimental.
- Não é auditoria de código.

## "O comando /claudin não aparece"

- **Versão antiga do Claude Code:** atualize (veja "O que você precisa"). Em algumas versões antigas o comando aparece e responde "Atualize o Claude Code".
- **Modo seguro:** o Claude aberto com `--safe-mode` ou `--bare`, ou com os ganchos desligados, não carrega o ClaudIn.
- **Empresa que bloqueia plugins:** algumas organizações não permitem plugins instalados pela pessoa. Fale com quem cuida do Claude na sua empresa.
- **Sessão por WSL, SSH ou na nuvem:** o ClaudIn não roda nesses casos.
- **Outro problema:** [abra uma issue](https://github.com/devalexsantos/claudin/issues).

## Como conferir o que o plugin faz

O código está todo neste repositório, em `plugins/claudin/`. O próprio Claude Code mostra tudo o que o plugin pode chamar:

```text
claude plugin validate ./plugins/claudin
```

Leia as linhas `hooks:`, `calls:` e `env reads:`. Não há nenhuma chamada de rede (`$.http`) na lista.

## Desinstalar e onde ficam os dados

- Desinstalar: `/plugin uninstall claudin@claudin` e depois `/plugin marketplace remove claudin`.
- Os dados ficam em `~/.claudin/` (no Windows, `C:\Users\<você>\.claudin\`): o relatório, os registros diários, os ajustes e, se você ligou, o que a IA escreveu. Desinstalar não apaga essa pasta; apague-a você mesmo, se quiser.

## Contribuir

Relatos de erro, traduções e código são bem-vindos. Comece pelo [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês). O desenho do produto está em [docs/](docs/). Para relatar um problema de segurança em particular, veja o [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE) © 2026 Alex Santos.

O ClaudIn é um projeto independente. Não é feito, endossado nem mantido pela Anthropic. Claude e Claude Code são marcas da Anthropic, PBC.
