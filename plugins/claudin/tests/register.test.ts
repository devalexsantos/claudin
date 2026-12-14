import { expect, test } from 'claude-code/testing';

test('session.start registra /claudin', async ($, on) => {
  const registered: string[] = [];
  on('command.register', ($2, e) => { registered.push(e.name); return { value: undefined } as never; });
  on('session.start', ($2, e) => ({ cwd: e.cwd }) as never);
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' } as never);
  expect(registered).toEqual(['claudin']);
});

test('/claudin responde "em construção" só para a pessoa', async ($, on) => {
  const r = await $.command.run({ command: 'claudin', args: '' } as never);
  expect(r.text).toMatch(/em construção/);
  expect(r.isTextDisplayOnly).toBe(true);
});
