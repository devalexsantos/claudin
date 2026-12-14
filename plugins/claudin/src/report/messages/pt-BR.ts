// Todo texto que a pessoa lê, em português do Brasil. Regras de escrita: docs/05, seção 1
// (sem "token", "cache", "commit"...). O catálogo em inglês (en.ts) tem as mesmas chaves (docs/14).
// Os comandos ficam sempre em inglês, nos dois catálogos.

export const PT_BR = {
  'command.description': 'Relatório do seu trabalho com o Claude: gasto, ritmo e segurança',

  'summary.header': '{from} a {to} · todos os projetos desta máquina',
  'summary.headerProject': 'Projeto {name} · {from} a {to}',
  'summary.notProject': 'Esta pasta não é de um projeto. Abra o Claude dentro da pasta do projeto e rode /claudin de novo, ou rode /claudin global para ver todos os projetos juntos.',
  'summary.projectEmpty': 'Não encontrei conversas com o Claude neste projeto nos últimos 30 dias. Rode /claudin global para ver todos os projetos juntos.',
  'summary.period': 'Últimos {days} dias: {calls} pedidos à IA · custo equivalente {cost}',
  'summary.periodNoCost': 'Últimos {days} dias: {calls} pedidos à IA · custo não calculado',
  'summary.custom': 'De {from} a {to}: {calls} pedidos à IA · custo equivalente {cost}',
  'summary.customNoCost': 'De {from} a {to}: {calls} pedidos à IA · custo não calculado',
  'summary.provisional': 'Relatório provisório: as notas e as ações chegam nas próximas versões.',
  'summary.opened': 'O relatório abriu no seu navegador.',
  'summary.ifNotOpened': 'Se não abriu: {path}',
  'summary.path': 'Relatório: {path}',
  'summary.empty': 'Não encontrei conversas do Claude Code nesta máquina. Use o Claude por alguns dias e rode /claudin de novo.',
  'summary.firstRead': 'Lendo seu histórico pela primeira vez. Isso leva de um a três minutos. O relatório abre sozinho quando terminar.',
  'summary.reading': 'Ainda lendo: {pct}%. O relatório abre sozinho quando terminar.',
  'summary.partial': 'Li {pct}% do histórico. Rode o comando de novo para continuar.',
  'summary.error': 'O ClaudIn encontrou um erro e parou. Nada foi alterado na sua máquina. Código: CL-{n}.',
  'summary.notYet': 'Esse comando chega numa próxima versão do ClaudIn.',
  'summary.badPeriod': 'Não entendi as datas. Use: /claudin period AAAA-MM-DD AAAA-MM-DD',

  'help.text':
    'Comandos do ClaudIn:\n' +
    '/claudin · relatório deste projeto, dos últimos 7 e 30 dias\n' +
    '/claudin global · relatório de todos os projetos juntos\n' +
    '/claudin project · só este projeto, mesmo se o padrão for todos os projetos\n' +
    '/claudin period AAAA-MM-DD AAAA-MM-DD · acrescenta um período escolhido por você (vale também depois de global)\n' +
    '/claudin config · idioma e outros ajustes\n' +
    '/claudin help · mostra esta lista',

  'setup.reply': 'Escolha o idioma do ClaudIn no painel (setas e Enter). O relatório sai logo depois.',
  'setup.title': 'ClaudIn · idioma',
  'setup.question': 'Em que idioma o ClaudIn deve falar com você?',
  'setup.hint': 'Use as setas e aperte Enter. Os comandos continuam em inglês. Dá para mudar depois com /claudin config.',
  'setup.paneFailed': 'Não consegui abrir o painel de idioma. Segui em {language}; para mudar, rode /claudin config.',

  'config.reply': 'Os ajustes do ClaudIn abriram no painel.',
  'config.title': 'ClaudIn · ajustes',
  'config.intro': 'Escolha um ajuste com as setas e aperte Enter.',
  'config.language': 'Idioma: {value}',
  'config.openReport': 'Abrir a página sozinho: {value}',
  'config.defaultScope': 'O que o /claudin mostra: {value}',
  'config.defaultPeriod': 'Período que a página abre primeiro: {value}',
  'config.close': 'Fechar',
  'config.back': 'Voltar',
  'config.yes': 'sim',
  'config.no': 'não, só mostrar onde está o arquivo',
  'config.scopeProject': 'este projeto',
  'config.scopeGlobal': 'todos os projetos',
  'config.period7': 'últimos 7 dias',
  'config.period30': 'últimos 30 dias',
  'config.saved': 'ClaudIn: ajuste salvo.',
  'config.current': 'Ajustes do ClaudIn: idioma {language} · abrir a página sozinho: {open} · o /claudin mostra: {scope} · a página abre em: {period}.',
  'config.nonInteractive': 'Para mudar, rode /claudin config numa conversa normal do Claude.',
  'config.paneFailed': 'Não consegui abrir o painel de ajustes.',

  'status.reading': 'ClaudIn: lendo o histórico, {pct}%',
  'toast.done': 'ClaudIn: o relatório está pronto.',
  'log.done': 'O relatório do ClaudIn está pronto: {path}',

  'debug.title': 'ClaudIn · relatório provisório',
  'debug.scopeProject': 'Projeto {name}',
  'debug.scopeGlobal': 'Todos os projetos',
  'debug.intro': 'Página provisória com os números medidos. O relatório de verdade chega numa próxima versão.',
  'debug.period.7d': 'Últimos 7 dias',
  'debug.period.30d': 'Últimos 30 dias',
  'debug.period.custom': 'Período escolhido',
  'debug.window': 'De {from} a {to} ({days} dias, {active} com uso)',
  'debug.calls': 'Pedidos à IA',
  'debug.sessions': 'Conversas',
  'debug.cost': 'Custo equivalente (preço de tabela, não é a sua fatura)',
  'debug.costUnknown': 'não calculado',
  'debug.volume': 'Volume de texto lido e escrito pela IA',
  'debug.volume.read': 'Releitura do que a IA já tinha guardado',
  'debug.volume.write': 'O que a IA guardou para reler',
  'debug.volume.output': 'O que a IA escreveu',
  'debug.volume.input': 'Texto novo enviado',
  'debug.helpers': 'Parte feita por agentes auxiliares',
  'debug.long150': 'Volume em conversas muito longas (acima de 150 mil)',
  'debug.long200': 'Volume em conversas muito longas (acima de 200 mil)',
  'debug.byDay': 'Por dia',
  'debug.byModel': 'Por modelo',
  'debug.day': 'Dia',
  'debug.model': 'Modelo',
  'debug.diagnostics': 'Leitura',
  'debug.filesRead': 'Arquivos lidos agora',
  'debug.filesFromCache': 'Arquivos que já estavam lidos',
  'debug.invalidLines': 'Linhas que não deu para ler',
  'debug.unpriced': 'Pedidos de modelo sem preço na tabela',
  'debug.millions': '{n} mi',
  'debug.pricesAt': 'Preços conferidos em {date}.',
  'debug.incomplete': 'A leitura ainda não terminou: estes números vão mudar.',
} as const;

export type MessageId = keyof typeof PT_BR;
