// The guard itself catches what it should (made-up text, not a product file).
import { expect, test } from 'vitest';
import { codeOnly } from './plugin-files';
import { parseNoteList } from '../../scripts/check-mod';

test('codeOnly ignores $ in comments and strings', () => {
  expect(codeOnly("// usa $.fs.read\nconst a = '$.model.fork';")).not.toMatch(/\$\./);
  expect(codeOnly('await $.fs.read(p);')).toMatch(/\$\.fs\.read/);
});

test('reading the validation notes', () => {
  expect(parseNoteList('./register.ts calls: $.command.register, $.fs.read (via a, b), $.ui.open', 'calls'))
    .toEqual(['$.command.register', '$.fs.read', '$.ui.open']);
  expect(parseNoteList('./register.ts hooks: session.start, command.run{command=claudin}', 'hooks'))
    .toEqual(['session.start', 'command.run{command=claudin}']);
  expect(parseNoteList('./register.ts env reads: nothing', 'env reads')).toEqual([]);
  expect(parseNoteList('outra nota', 'calls')).toBeNull();
});
