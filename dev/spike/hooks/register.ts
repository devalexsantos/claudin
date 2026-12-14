import type { On } from 'claude-code';
import { runSpike } from '../src/app/run';
import { isOurPane, renderPane } from '../src/app/pane';

let surface = 'terminal';
let isInteractive = true;

export function register(on: On) {
  on('session.start', async ($, e, next) => {
    surface = e.surface ?? surface;
    isInteractive = e.isInteractive ?? isInteractive;
    try {
      await $.command.register({ name: 'claudin-spike', description: 'Prova do Marco 0 do ClaudIn', argumentHint: '[ping | env | fs | usage | policy | read | open | pane | model]' });
    } catch {
      // nome ocupado
    }
    return next(e);
  });

  on('command.run', { command: 'claudin-spike' }, async ($, e) => {
    const text = await runSpike($, e.args ?? '', { surface, isInteractive });
    return { text, isTextDisplayOnly: true };
  });

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isOurPane(e.requestId)) return next(e);
    return renderPane($, e);
  });
}
