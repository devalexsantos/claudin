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
      // name taken or registration refused: the command does not show up; nothing more to do here
    }
    return next(e);
  });

  on('command.run', { command: 'claudin' }, async ($, e) => {
    // The desktop app and the extension run through the SDK: on session.start they arrive as a `-p` (no surface) and only connect
    // when something asks to draw (measured in the app on 15/12/2026: it connects in under 0.3 s after the request).
    // Someone is watching when: the start said so, there is already a surface in the list, or the command was typed by a person
    // (`composer`, or `bridge` through Remote Control). In a `-p` the origin is `sdk` and the list is empty.
    let surfaces: readonly string[] = [];
    try {
      surfaces = await $.session.surfaces();
    } catch {
      // Claude Code version without the list: keep what session.start said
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
