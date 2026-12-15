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
    // O app de computador e a extensão rodam pelo SDK: no session.start vêm como um `-p` (sem tela) e só depois
    // se ligam. Quem decide se há alguém olhando é a lista de telas na hora do comando (vazia num `-p` puro).
    let surfaces: readonly string[] = [];
    try {
      surfaces = await $.session.surfaces();
    } catch {
      // versão do Claude Code sem a lista: fica o que o session.start disse
    }
    const here = surfaces[0] ?? surface;
    const screen = isInteractive || surfaces.length > 0;
    const text = await generate($, { args: e.args ?? '', surface: here, isInteractive: screen, mayAsk: !screen });
    return { text, isTextDisplayOnly: true };
  });

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isClaudinPanel(e.requestId)) return next(e);
    return renderPanel($, e);
  });
}
