// A própria guarda pega o que deve pegar (texto inventado, não arquivo do produto).
import { expect, test } from 'vitest';
import { codeOnly } from './plugin-files';
import { parseNoteList } from '../../scripts/check-mod';

test('codeOnly ignora $ em comentário e em texto', () => {
  expect(codeOnly("// usa $.fs.read\nconst a = '$.model.fork';")).not.toMatch(/\$\./);
  expect(codeOnly('await $.fs.read(p);')).toMatch(/\$\.fs\.read/);
});

test('leitura das notas da validação', () => {
  expect(parseNoteList('./register.ts calls: $.command.register, $.fs.read (via a, b), $.ui.open', 'calls'))
    .toEqual(['$.command.register', '$.fs.read', '$.ui.open']);
  expect(parseNoteList('./register.ts hooks: session.start, command.run{command=claudin}', 'hooks'))
    .toEqual(['session.start', 'command.run{command=claudin}']);
  expect(parseNoteList('./register.ts env reads: nothing', 'env reads')).toEqual([]);
  expect(parseNoteList('outra nota', 'calls')).toBeNull();
});
