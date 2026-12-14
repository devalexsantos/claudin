import { expect, mock, test } from 'claude-code/testing';

const run = (args: string) => ({ command: 'claudin-spike', args }) as never;

test('ping responde com o marcador', async ($, on) => {
  const r = await $.command.run(run(''));
  expect(r.text).toMatch(/CLDSPIKE-SAIDA-4417/);
});

test('model recusa sem --d19, sem chamar o modelo', async ($, on) => {
  let calls = 0;
  on('model.complete', () => { calls += 1; return { value: { isAnswered: true, text: 'x', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }; });
  const r = await $.command.run(run('model'));
  expect(r.text).toMatch(/recusado/);
  expect(calls).toBe(0);
});

test('substitutos de fs.read, process.run, relógio e ambiente', async ($, on) => {
  mock.clock(on, { now: 1_765_000_000_000 });
  mock.env(on, { HOME: '/casa', OS: undefined as never });
  const seen: string[] = [];
  on('process.run', ($2, e) => { seen.push(e.argv.join(' ')); return { value: { exitCode: 0, stdout: 'Linux\n', stderr: '' } } as never; });
  on('fs.write', ($2, e) => { seen.push(`write ${e.path}`); return { value: undefined }; });
  on('fs.read', ($2, e) => ({ value: '{}' }));
  const r = await $.command.run(run('env'));
  expect(r.text).toMatch(/"uname":\{"exitCode":0,"stdout":"Linux"\}/);
  expect(seen).toContain('uname -s');
  expect(seen.some((s) => s.startsWith('write /casa/.claudin/spike/env.json'))).toBe(true);
});

test('modelo de mentira: cinco chamadas com --d19, nenhuma de verdade', async ($, on) => {
  mock.clock(on);
  mock.env(on, { HOME: '/casa' });
  let calls = 0;
  on('model.complete', () => { calls += 1; return { value: { isAnswered: true, text: 'abacaxi 5', model: 'fake', usage: { input_tokens: 10, output_tokens: 2, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }; });
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'five_hour', percentUsed: 12.5 }] } } as never));
  on('fs.write', () => ({ value: undefined }));
  const r = await $.command.run(run('model --d19'));
  expect(r.text).toMatch(/chamadas=5/);
  expect(calls).toBe(5);
});
