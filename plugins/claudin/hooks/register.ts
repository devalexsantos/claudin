import type { On } from 'claude-code';
import { generate } from '../src/app/generate';
import { MESSAGES } from '../src/report/messages/pt-BR';

let surface = 'terminal';
let isInteractive = true;

export function register(on: On) {
  on('session.start', async ($, e, next) => {
    surface = e.surface ?? surface;
    isInteractive = e.isInteractive ?? isInteractive;
    try {
      await $.command.register({
        name: 'claudin',
        description: MESSAGES['command.description'],
        argumentHint: MESSAGES['command.argumentHint'],
      });
    } catch {
      // nome ocupado ou registro recusado: o comando não aparece; nada mais a fazer aqui
    }
    return next(e);
  });

  on('command.run', { command: 'claudin' }, async ($, e) => {
    const text = await generate($, { args: e.args ?? '', surface, isInteractive });
    return { text, isTextDisplayOnly: true };
  });
}
