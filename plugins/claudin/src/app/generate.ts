import type { Host } from '../host/types';
import { MESSAGES } from '../report/messages/pt-BR';

export interface GenerateInput {
  args: string;
  surface: string;
  isInteractive: boolean;
}

/** Marco 0: só responde que está em construção. */
export async function generate($: Host, input: GenerateInput): Promise<string> {
  void $;
  void input;
  return MESSAGES['summary.underConstruction'];
}
