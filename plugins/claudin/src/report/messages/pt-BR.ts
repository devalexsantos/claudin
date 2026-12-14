// Todo texto que o usuário lê mora aqui.
export const MESSAGES = {
  'command.description': 'Relatório do seu trabalho com o Claude: gasto, ritmo e segurança',
  'command.argumentHint': '[ativar | ajustar | feito N | anonimo | ajuda]',
  'summary.underConstruction': 'em construção. O relatório chega nas próximas versões.',
} as const;

export type MessageId = keyof typeof MESSAGES;
