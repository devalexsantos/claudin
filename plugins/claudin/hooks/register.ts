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
    // O app de computador e a extensão rodam pelo SDK: no session.start vêm como um `-p` (sem tela) e só se ligam
    // quando algo pede para desenhar (medido no app em 15/12/2026: liga-se em menos de 0,3 s depois do pedido).
    // Há alguém olhando quando: o início disse, já há tela na lista, ou o comando foi digitado por uma pessoa
    // (`composer`, ou `bridge` pelo Remote Control). Num `-p` a origem é `sdk` e a lista é vazia.
    let surfaces: readonly string[] = [];
    try {
      surfaces = await $.session.surfaces();
    } catch {
      // versão do Claude Code sem a lista: fica o que o session.start disse
    }
    const here = surfaces[0] ?? surface;
    const kind = (e as { origin?: { kind?: string } }).origin?.kind;
    const screen = isInteractive || surfaces.length > 0 || kind === 'composer' || kind === 'bridge';
    const text = await generate($, { args: e.args ?? '', surface: here, isInteractive: screen, mayAsk: !screen });
    return { text, isTextDisplayOnly: true };
  });

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isClaudinPanel(e.requestId)) return next(e);
    return renderPanel($, e);
  });
}
