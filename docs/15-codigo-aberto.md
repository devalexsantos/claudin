# ClaudIn gratuito e de código aberto

> **Decisões do A0 (16/12/2026):**
> - licença MIT;
> - **sem envio ao diretório da Anthropic**: distribuição pelo repositório próprio, `github.com/devalexsantos/claudin`, instalado com `claude plugin marketplace add devalexsantos/claudin`;
> - contato e autor: Alex Santos, `devalexsantos@gmail.com`;
> - documentos em português arquivados fora do repositório;
> - o nome "ClaudIn" fica por ora;
> - os direitos sobre o código, perante o contrato de trabalho, ficam com o dono.
>
> Com isso, a seção 2.2 (a §1.G da política) e a seção 4 (envio ao diretório) ficam só como referência. Os itens do A6 que eram só exigência do diretório (modo de demonstração, trava de 256 KiB) passam a opcionais.
>
> **Decidido pelo dono em 16/12/2026.** O ClaudIn deixa de ser vendido. Passa a ser um plugin gratuito, de código aberto, em inglês como idioma principal do projeto, com as telas em inglês e português. Este documento substitui o M11 (licença), o M13 na parte de venda e o `docs/10`. Os marcos A0 a A8 vêm depois do que está em `PROGRESSO.md`.

## 1. O que muda e o que fica

**Fica:**
- as regras de privacidade de `docs/08`;
- a IA só com consentimento, e nenhum número vindo dela;
- os dois idiomas nas telas;
- o argumento da economia de tokens (D36).

**Muda:**
- Não há licença, chave, serviço de licença nem rede. O produto fica 100% local; a única saída é o modelo da própria pessoa, com consentimento.
- O projeto passa a falar inglês:
  - README principal;
  - documentação;
  - `CLAUDE.md`;
  - comentários;
  - nomes de testes;
  - commits.
- O histórico do git vai com o e-mail pessoal do dono: **Alex Santos `<devalexsantos@gmail.com>`**.
- A distribuição passa a ser o catálogo próprio no GitHub e, se a Anthropic aceitar, o diretório oficial.

## 2. O que as páginas oficiais dizem (lidas em 16/12/2026)

Fontes:
- [Publish a plugin](https://code.claude.com/docs/en/plugins/publish)
- [Submit your plugin](https://claude.com/docs/plugins/submit)
- [Pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist)
- [Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)
- [Trademark Guidelines](https://www.anthropic.com/legal/trademark-guidelines)

### 2.1 Dois caminhos de distribuição

| Caminho | Como | Revisão | Quem alcança |
| :- | :- | :- | :- |
| **Catálogo próprio** | `.claude-plugin/marketplace.json` num repositório público. "Once the file is in the repository, the plugin is published, with no submission form." | Nenhuma | Quem rodar `claude plugin marketplace add <dono>/<repo>` e `claude plugin install claudin@<catálogo>` |
| **Diretório da Anthropic** | Portal `claude.ai/directory/manage` → Submit new → Plugin bundle | Validação automática, varredura de segurança e, às vezes, um revisor | claude.ai, Cowork e Claude Code (por sincronização da conta, como `<nome>@synced`) |

O catálogo próprio funciona no dia em que o repositório ficar público. O diretório depende da questão 2.2.

### 2.2 O ponto que pode barrar o diretório

A Software Directory Policy diz:
- **§1.G:** "must not query or extract data from Claude's memory, chat history, conversation summaries, or user-generated or uploaded files and must not persistently store or use conversation content to build user profiles."
- **§1.E:** "must not collect extraneous conversation data, even for logging purposes."

O ClaudIn lê o histórico em `~/.claude/projects`, mas só na máquina da pessoa: nada sai, e o que a IA lê passa por corte e limpeza. A política não diz se a leitura local está incluída. **Só a Anthropic pode responder.** Pergunte antes de investir no envio. Vale notar que o Session Report, que lê o mesmo histórico, está no catálogo oficial; mas ele é da própria Anthropic.

Se a resposta for "não", o ClaudIn segue pelo catálogo próprio, e o resto deste plano não muda.

### 2.3 Exigências do diretório que viram tarefa

- **Conta:** plano pago no claude.ai e o GitHub conectado ao claude.ai, com permissão de envio no repositório.
- **Nome:** kebab-case, construído sobre um nome próprio do projeto. Não pode ser só `claude`, nem nada que pareça oficial. `displayName` e `author.name` que possam ser confundidos com uma marca conhecida vão para um revisor. "Never change a published plugin's `name`": o nome precisa estar decidido antes da primeira publicação.
- **Arquivos na pasta do plugin:**
  - `LICENSE` (sem ele, o envio é bloqueado);
  - `README.md` com pelo menos 40 palavras fora de blocos de código;
  - no `plugin.json`: `description`, `author`, `version` e `homepage` como URL.
- **Limites:**
  - cada arquivo com menos de 256 KiB; o `template.generated.ts` tem 232 KiB e precisa de uma trava em teste;
  - no máximo 512 arquivos;
  - sem `.DS_Store`, links simbólicos, submódulos ou binários.
- **Transparência:** "Describe in the README everything the plugin runs, sends, or fetches." A varredura procura comportamento não declarado.
- **Política (§3):**
  - política de privacidade com link;
  - contato verificado e canal de suporte;
  - documentação de uso e de solução de problemas;
  - "a standard testing account with sample data";
  - "at least three working examples";
  - manutenção, e aviso à Anthropic de mudança no tratamento de dados.
- **Formulário de envio:** dados pessoais lidos ou guardados, envio a outros serviços, tempo de guarda, público menor de 18 anos, e-mail de contato e quatro declarações.

## 3. Marcos

Um marco por conversa, como antes. P, M e G indicam o tamanho.

### A0 · Decisões do dono (sem código)
1. **Perguntar à Anthropic sobre a §1.G** (pelo suporte ou pelo contato do diretório): um plugin que lê o histórico só na máquina da pessoa, sem enviar nada, pode entrar no diretório?
2. **O nome.** "ClaudIn" não é a palavra reservada, mas pode ser "mistaken for a known brand" e ir para um revisor. A recomendação é trocar o nome antes de publicar, porque depois não dá mais.
3. **A licença.** MIT (mais simples) ou Apache-2.0 (inclui uma cláusula de patentes). As duas servem ao diretório.
4. **A conta do GitHub** que vai hospedar o repositório, e o e-mail de contato público.
5. **Os direitos sobre o código.** Confirmar que o contrato de trabalho não reclama a autoria do ClaudIn.
6. **Os documentos em português.** Arquivar fora do repositório (recomendado) ou manter em `docs/pt-BR/`.

### A1 · Histórico com o e-mail pessoal (P)
- Guardar uma cópia do repositório antes de tudo, num clone espelho fora da pasta do projeto.
- Reescrever o autor e o committer dos 44 commits para `Alex Santos <devalexsantos@gmail.com>`:
  - 39 estão com o e-mail corporativo;
  - 5 estão como `ClaudIn dev <dev@localhost>`.
- A ferramenta é `git filter-repo --mailmap`, que precisa ser instalada como dependência de desenvolvimento justificada. A alternativa é o `git filter-branch`, que já vem no git.
- Gravar `user.email` no `.git/config` deste repositório, para os commits novos.
- Conferir: `git log --format='%an <%ae>|%cn <%ce>' | sort -u` deve mostrar uma linha só.
- Os hashes mudam. O remoto atual (homelab) recebe o histórico novo por `push --force`, que **só o dono faz**.

### A2 · Retirar a licença (M)
- Apagar:
  - `src/license/`;
  - `io/license-http.ts` e `io/license-file.ts`;
  - `app/license.ts`;
  - o modo de ativação do painel;
  - os comandos `activate`, `deactivate` e `license`;
  - as cerca de 31 mensagens `license.*` e as `welcome.*` da chave;
  - `dev/test/unit/license.test.ts` e os trechos de licença nos testes do mod.
- O primeiro uso fica só com o painel de idioma.
- Tirar a rede da lista permitida. Um teste garante que nenhum `$.net`, `fetch` ou endereço sobrou.
- Ajustar `dev/scripts/release.ts` (provedor e URL de compra) e o `CHANGELOG`.

### A3 · Nome novo, se decidido no A0 (M)
- Mudar o comando, a pasta de dados (`~/.claudin/`), o `name` e o `displayName` do manifesto, o catálogo, as telas, o relatório e os documentos.
- Não há usuários ainda, então não é preciso migrar pastas antigas.

### A4 · Auditoria para publicar (M)
- **Procurar segredos** nos arquivos e em todo o histórico (gitleaks ou ferramenta parecida, como dependência justificada).
- **Retirar o que é da máquina do dono:**
  - 17 menções ao homelab e ao Teste 2 em `PROGRESSO.md`;
  - `docs/formato-observado/claude-code.md`;
  - o comentário em `src/classify/shell.ts`;
  - o endereço do remoto em scripts e documentos.
- **Confirmar que só há dados inventados** em `docs/formato-observado`, `dev/spike`, `report-ui/fixtures` e `dev/test`.
- **Retirar o material de venda:**
  - `docs/10-licenca-e-venda.md`;
  - `docs/pagina-de-venda.md`;
  - o roteiro de pagamento do piloto;
  - as seções de venda de `plan.md`.
- Decidir com o dono se `dev/spike` (a prova do mod do M0) vai junto ou sai.

### A5 · Inglês (G, o maior)
- **`README.md`** em inglês, como página principal, com:
  - o que o ClaudIn faz;
  - prints do relatório com dados inventados;
  - instalação;
  - comandos;
  - **tudo o que ele lê, grava e envia** (exigência do diretório);
  - pelo menos três exemplos de uso.

  `README.pt-BR.md` fica como tradução. Outro `README.md` vai dentro da pasta do plugin.
- **Documentação em inglês** em `docs/`, num conjunto menor que os 14 de hoje:
  - `product.md`;
  - `architecture.md`, que junta `02` e `06`;
  - `data-sources.md`;
  - `metrics.md`;
  - `wording-and-actions.md`, a régua do `05`, com as regras de texto para quem não programa;
  - `privacy-and-security.md`;
  - `ai-analyses.md`;
  - `testing.md`;
  - `languages.md`, que vem do `14` e diz como incluir um idioma.
- **`CLAUDE.md` em inglês, para qualquer colaborador.** Sai o que é da máquina do dono. "Esta máquina tem conversas reais" vira "never print, commit or send real history".
- **`plan.md` e `PROGRESSO.md`** viram `ROADMAP.md`, o histórico fica no `CHANGELOG.md` e as decisões passam para `docs/decisions.md`.
- **Comentários e nomes de testes** traduzidos numa passada mecânica, pasta por pasta, com `npm run check` passando em cada uma.
- **Mensagens de commit** em inglês daqui em diante.

### A6 · Estrutura de projeto aberto e exigências do diretório (M)
- `LICENSE`, na raiz e na pasta do plugin.
- `CONTRIBUTING.md`:
  - como rodar;
  - as regras de código do mod;
  - como incluir um idioma;
  - como atualizar `prices.json`;
  - como testar sem histórico real.
- `SECURITY.md`, para relatar uma falha em particular.
- `PRIVACY.md`, que é a política de privacidade que o diretório pede com link:
  - o que é lido;
  - o que é gravado e onde;
  - por quanto tempo;
  - o que vai ao modelo da pessoa e só com consentimento;
  - que nada vai para o projeto.
- `CODE_OF_CONDUCT.md`, modelos de issue e de PR, e um `SUPPORT.md` que aponta para as issues.
- **Dados de exemplo para revisores e para quem quer experimentar:** um modo de demonstração (por exemplo `/claudin demo`) que gera o relatório a partir de um histórico inventado que já vem no plugin. Isso atende ao "testing account with sample data" e serve para os prints do README.
- **Travas em teste:**
  - nenhum arquivo do plugin com 256 KiB ou mais;
  - no máximo 512 arquivos;
  - sem `.DS_Store`;
  - sem links simbólicos.
- **Integração contínua** (GitHub Actions) com `npm run check`. Ponto a investigar: os testes do mod dependem do `claude` instalado.

### A7 · Manifesto e versão 1.0.0 (P)
- `plugin.json` e `marketplace.json` em inglês, com:
  - `author`: nome e e-mail pessoal;
  - `homepage` e `repository`: a URL do GitHub;
  - `license`;
  - palavras-chave em inglês.
- `claude plugin validate` limpo, versão 1.0.0, `CHANGELOG.md` e etiqueta `v1.0.0` local.
- Ensaio de instalação a partir de um clone limpo, como faria uma pessoa de fora.

### A8 · Publicação (só o dono)
1. Criar o repositório público no GitHub e enviar o histórico.
2. Testar numa máquina ou num perfil limpo: `claude plugin marketplace add <dono>/<repo>` e depois `claude plugin install claudin@claudin`.
3. Se a resposta do A0.1 permitir, enviar ao diretório, como na seção 4.
4. Opcional: divulgação, com o README e os prints.

O piloto com pessoas pode correr a partir do A2. A pergunta passa a ser "você usaria e indicaria?".

## 4. Como enviar ao diretório (passo a passo)

1. Ter um plano pago no claude.ai (Pro, Max ou Ultra servem; em Team ou Enterprise, quem envia é um Owner).
2. No claude.ai, conectar a conta do GitHub que tem acesso de envio ao repositório.
3. Na máquina: `claude plugin validate ./plugins/claudin`.
4. Abrir `claude.ai/directory/manage` → **Submit new** → **Plugin bundle**.
5. **Source:**
   - Repository: `<dono>/<repo>`;
   - Plugin path: `plugins/claudin`;
   - Branch or tag: vazio ou `v1.0.0`.

   Clicar em **Validate** e corrigir o que bloquear.
6. **Listing details:** vêm do `plugin.json` e do README; revisar.
7. **Data handling**, respostas esperadas:
   - lê dados pessoais: sim, o histórico local;
   - guarda: em `~/.claudin/`, na máquina, até a pessoa apagar;
   - envia a outros serviços: não, só ao modelo da própria pessoa e com consentimento;
   - público menor de 18 anos: não.
8. **Compliance:** o e-mail de contato e as quatro declarações.
9. **Review and submit:** atualização por webhook do GitHub (padrão), decidir sobre a publicação automática, depois **Submit for review**.
10. Quando a primeira versão passar, clicar em **Publish**. As versões seguintes são verificadas a cada envio ao branch acompanhado. Cada versão nova precisa subir o `version`.

Limites: 10 envios por organização a cada 24 horas, e um envio por pasta de plugin. Um envio recusado pode ser reenviado ("Resubmit") ou contestado ("Appeal").
