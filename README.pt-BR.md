<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo.png" width="460" alt="ClaudIn: CLAUD de Claude, IN de insights">
  </picture>
</p>

<p align="center">
  <em>O Claude fez o trabalho. O ClaudIn mostra para onde foram os tokens, e como gastar menos.</em>
</p>

<p align="center">
  <a href="https://github.com/devalexsantos/claudin/tags"><img src="https://img.shields.io/github/v/tag/devalexsantos/claudin?style=flat-square&color=111111&label=vers%C3%A3o" alt="Versão"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-111111?style=flat-square" alt="Plugin do Claude Code">
  <img src="https://img.shields.io/badge/conex%C3%B5es%20de%20rede-0-111111?style=flat-square" alt="Nenhuma conexão de rede">
  <img src="https://img.shields.io/badge/idiomas-PT--BR%20%C2%B7%20EN-111111?style=flat-square" alt="Português do Brasil e inglês">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-111111?style=flat-square" alt="Licença MIT"></a>
  <a href="https://github.com/devalexsantos/claudin/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/devalexsantos/claudin/check.yml?branch=main&style=flat-square&color=111111&label=check" alt="Verificação"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/relatorio-pt-escuro.png">
    <img src="assets/relatorio-pt.png" width="880" alt="O início do relatório do ClaudIn: dá para economizar pelo menos 32% do seu uso, com a ação que mais economiza, uma conversa por tarefa. Abaixo, três notas: Uso de tokens, Ritmo e Segurança.">
  </picture>
</p>

<p align="center">
  <strong>Economia de tokens &middot; Ritmo &middot; Segurança</strong><br>
  <strong>0 conexões de rede &middot; 0 mudanças na pasta do Claude &middot; 1 comando &middot; 2 idiomas</strong><br>
  <sub>Todas as imagens desta página usam dados de exemplo, inventados. &middot; <a href="README.md">Read in English</a></sub>
</p>

---

Você conhece a sensação. O limite do plano está perto, a semana nem acabou, e ninguém sabe dizer para onde foram os tokens.

O Claude Code anotou tudo: cada pedido, cada conversa, cada regra em que você clicou "sempre permitir". Só que não anotou para gente ler.

O ClaudIn lê esse histórico no seu computador e devolve em palavras simples, para quem nunca viu código: **quanto do seu uso dá para economizar, como, e se deu certo.**

## Para onde vão os tokens

<p align="center">
  <img src="assets/acoes-pt.png" width="880" alt="A página de Ações. Ação 1, uma conversa por tarefa: risco baixo, economia estimada de pelo menos 32% do uso. Mostra o que foi encontrado, por que importa, o que fazer com /clear, /resume e /compact, como desfazer e como saber se funcionou.">
</p>

Cada ação diz o que foi encontrado, por que importa, o que fazer, o risco, como desfazer e **quanto economiza, em porcentagem do seu uso**. A que mais economiza vai para o topo do relatório. Nada de dólar no destaque: a pergunta é sempre "quanto isso economiza?".

## Deu certo?

<p align="center">
  <img src="assets/evolucao-pt.png" width="880" alt="A página de evolução. O uso por dia de trabalho, semana a semana, sobe até 367 mil tokens e cai para 47 mil depois de uma linha tracejada que marca o dia em que uma ação foi marcada como feita. Abaixo, a parte do uso em conversas longas cai de 100% para zero depois da mesma linha.">
</p>

Começou uma das ações? Digite `/claudin done 1`. O relatório marca esse dia com uma linha tracejada e, a partir dali, mede quanto o seu uso por dia de trabalho caiu. Os gráficos crescem com você: o ClaudIn guarda um resumo por dia no seu computador, além dos 30 dias que o Claude Code guarda.

## Segurança, em palavras simples

<p align="center">
  <img src="assets/seguranca-pt.png" width="880" alt="A página de Segurança, com nota vermelha: uma conversa com todas as confirmações desligadas e regras que liberam programas inteiros sem perguntar. Seis ações e, abaixo, o que a IA pode fazer sem perguntar.">
</p>

O que a IA pode fazer sem te perguntar, o que ela fez que é difícil de desfazer, e chaves que apareceram onde não deviam. O ClaudIn mostra o tipo, o arquivo e a linha de uma provável chave, **nunca o valor**. Ele nunca diz que algo está seguro: mostra sinais, e o que fazer com eles.

## Na conversa

Digite `/claudin` e a versão curta aparece ali mesmo, enquanto o relatório completo abre no navegador:

```text
08/12 a 14/12 · todos os projetos desta máquina
Uso de tokens VERDE · Ritmo VERDE · Segurança VERMELHO
Faça primeiro: Confirmar antes de mexer em servidor
Últimos 7 dias: 80 pedidos à IA · 3,4 milhões de tokens
Últimos 30 dias: 80 pedidos à IA · 3,4 milhões de tokens
Para ligar as análises com IA: /claudin ai on
Relatório: ~/.claudin/report.html
```

## Como funciona

1. **Ele lê.** O histórico e as configurações do Claude Code em `~/.claude/`, no seu computador. Nunca altera nada lá.
2. **Um programa conta.** Tokens, porcentagem do uso, parte do limite do plano, conversas, configurações arriscadas. **Nenhum número vem de uma IA.**
3. **Ele grava o relatório** em `~/.claudin/` e abre no seu navegador. Sem servidor, sem conta, sem rede.
4. **Se você quiser, o seu próprio Claude comenta.** Com a sua permissão, as análises com IA acrescentam notas curtas sobre o que você pediu e como foi a semana, marcadas "escrito por IA". O relatório funciona sem elas.

## Instalar

No Claude Code, em dois prompts separados:

```
/plugin marketplace add devalexsantos/claudin
```
```
/plugin install claudin@claudin
```

Depois digite `/claudin`. Na primeira vez, um painel pergunta o idioma. O relatório sai logo em seguida.

Pronto. Seus tokens agradecem. Em silêncio. Em porcentagem.

<sub>Precisa do Claude Code 2.1.326 ou mais novo (recomendado: 2.1.339 ou mais novo; `/status` mostra a sua). Ligue as atualizações automáticas em `/plugin` → **Marketplaces** → `claudin`: o Claude Code muda o jeito de guardar o histórico sem aviso, e o ClaudIn acompanha. Instale o ClaudIn só a partir de `devalexsantos/claudin` no GitHub.</sub>

## Comandos

| Comando | O que faz |
| :- | :- |
| `/claudin` | relatório do projeto da pasta onde você abriu o Claude, dos últimos 7 e 30 dias |
| `/claudin global` | relatório de todos os projetos juntos |
| `/claudin period 2026-12-01 2026-12-15` | acrescenta um período que você escolhe |
| `/claudin done 1` | marca a ação 1 como feita; o relatório passa a medir a economia alcançada |
| `/claudin anon` | grava uma versão sem os nomes dos projetos, para mostrar a alguém |
| `/claudin config` | idioma, abrir a página sozinho, escopo e período padrão, análises com IA |
| `/claudin ai on` · `ai off` · `ai delete` | liga ou desliga as análises com IA, ou apaga o que a IA escreveu |
| `/claudin help` | lista os comandos |

## O que o ClaudIn lê, grava e envia

| | O quê |
| :- | :- |
| **Lê** | o histórico e as configurações do Claude Code em `~/.claude/` (ou `CLAUDE_CONFIG_DIR`); os textos do `/insights` do próprio Claude, se existirem; no projeto atual, o histórico do git e os nomes dos arquivos `.env`, para procurar chaves expostas |
| **Executa** | `git` (só comandos de leitura) no projeto atual, e o comando que abre o relatório no navegador |
| **Grava** | só em `~/.claudin/` (ou `CLAUDIN_HOME`): o relatório, um resumo por dia, as suas configurações e, se você ligou, o que a IA escreveu |
| **Envia** | nada pela rede. Com as análises com IA ligadas, um trecho cortado e limpo vai para **o seu próprio Claude**, pelo Claude Code |

Não precisa acreditar na nossa palavra. O próprio Claude Code lista tudo o que o plugin pode chamar:

```text
claude plugin validate ./plugins/claudin
```

Não há nenhuma chamada de rede (`$.http`) na lista. Detalhes: [PRIVACY.md](PRIVACY.md) e [docs/08-security-and-privacy.md](docs/08-security-and-privacy.md).

## Perguntas frequentes

**Meu histórico vai para algum lugar?**
Não. O ClaudIn não faz nenhuma conexão de rede. O relatório é um arquivo no seu computador.

**E as análises com IA?**
Ficam desligadas até você dizer sim, num painel. Elas leem só o que você digitou (cortado e limpo de senhas e chaves), os números do relatório e os textos do `/insights` do próprio Claude. Nunca as respostas da IA, os seus arquivos ou os seus comandos. No máximo 12 pedidos por relatório, no modelo rápido, e elas param sozinhas se o limite do seu plano passar de 85%. `/claudin ai off` desliga; `/claudin ai delete` apaga o que elas escreveram.

**O valor em dólar do "ver detalhes" é a minha conta?**
Não. É o preço de tabela dos tokens, para referência. Se você tem um plano mensal, não paga esse valor. Por isso o relatório fala em tokens e porcentagens.

**É uma auditoria de código?**
Não. Ele mostra sinais no jeito de trabalhar com o Claude. Não confere o seu código e não promete que algo está seguro.

**O que ele não vê?**
O uso em outro computador, na nuvem, por SSH ou WSL, e a sua conta de verdade. O relatório tem uma lista "Não verificado" que diz isso.

**O comando `/claudin` não aparece.**
Atualize o Claude Code. O Claude aberto com `--safe-mode` ou `--bare`, ou com os ganchos desligados, não carrega plugins, e algumas empresas bloqueiam plugins instalados pela pessoa. Continua sem aparecer? [Abra uma issue](https://github.com/devalexsantos/claudin/issues).

**Como desinstalo?**
`/plugin uninstall claudin@claudin`, depois `/plugin marketplace remove claudin`. Os seus dados ficam em `~/.claudin/` até você apagar.

**Por que "ClaudIn"?**
**CLAUD** de Claude, **IN** de insights. O Claude trocou o *e* por insights. Troca justa.

## Contribuir

Relatos de problema, traduções e código são bem-vindos: comece pelo [CONTRIBUTING.md](CONTRIBUTING.md). O desenho do produto está em [docs/](docs/), a começar por [docs/01-product.md](docs/01-product.md). Problemas de segurança vão em particular, pelo [SECURITY.md](SECURITY.md). As imagens desta página saem do `npm run readme:images`, dentro de `dev/`.

## Licença

[MIT](LICENSE) © 2026 Alex Santos. Curta o bastante para ler em menos tempo que o relatório.

<sub>O ClaudIn é um projeto independente. Não é feito, endossado nem mantido pela Anthropic. Claude e Claude Code são marcas da Anthropic, PBC.</sub>
