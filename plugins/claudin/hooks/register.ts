import type { On } from 'claude-code';
import { generate } from '../src/app/generate';
import { ARGUMENT_HINT } from '../src/app/args';
import { isClaudinPanel, renderPanel } from '../src/app/panel';
import { commandDescription } from '../src/app/describe';

let surface = 'terminal';
let isInteractive = true;

export function register(on: On) {
  on('session.start', async ($, e, next) => {
    surface = e.surface ?? surface;
    isInteractive = e.isInteractive ?? isInteractive;
    try {
      await $.command.register({
        name: 'claudin',
        description: await commandDescription($),
        argumentHint: ARGUMENT_HINT,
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

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isClaudinPanel(e.requestId)) return next(e);
    return renderPanel($, e);
  });
}
