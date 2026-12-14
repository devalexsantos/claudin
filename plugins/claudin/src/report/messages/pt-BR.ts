// Todo texto que o usuário lê. Regras de escrita: docs/05, seção 1 (sem "token", "cache", "commit"...).

export const MESSAGES = {
  'command.description': 'Relatório do seu trabalho com o Claude: gasto, ritmo e segurança',
  'command.argumentHint': '[global] [periodo AAAA-MM-DD AAAA-MM-DD] | ajuda',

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
  'summary.badPeriod': 'Não entendi as datas. Use: /claudin periodo AAAA-MM-DD AAAA-MM-DD',

  'help.text':
    'Comandos do ClaudIn:\n' +
    '/claudin · relatório deste projeto, dos últimos 7 e 30 dias\n' +
    '/claudin global · relatório de todos os projetos juntos\n' +
    '/claudin periodo AAAA-MM-DD AAAA-MM-DD · acrescenta um período escolhido por você (vale também depois de global)\n' +
    '/claudin ajuda · mostra esta lista',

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
  'debug.pricesAt': 'Preços conferidos em {date}.',
  'debug.incomplete': 'A leitura ainda não terminou: estes números vão mudar.',
} as const;

export type MessageId = keyof typeof MESSAGES;

export function t(id: MessageId): string {
  return MESSAGES[id];
}
