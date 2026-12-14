// Funções puras da prova de leitura (dev/spike): retomada exata no último fim de linha.
import { expect, test } from 'vitest';
import { afterLastNewline, countLine, emptyStats, splitChunk } from '../../spike/src/pure/lines';

test('splitChunk guarda o pedaço depois do último fim de linha', () => {
  const a = splitChunk('', '{"a":1}\n{"b"');
  expect(a.lines).toEqual(['{"a":1}']);
  expect(a.carry).toBe('{"b"');
  const b = splitChunk(a.carry, ':2}\n');
  expect(b.lines).toEqual(['{"b":2}']);
  expect(b.carry).toBe('');
});

test('afterLastNewline conta bytes, não caracteres', () => {
  const bytes = new TextEncoder().encode('ação\nfim');
  expect(afterLastNewline(bytes)).toBe(new TextEncoder().encode('ação\n').length);
});

test('countLine conta tipo e linha inválida', () => {
  const s = emptyStats();
  countLine(s, '{"type":"assistant","message":{"usage":{"input_tokens":1}}}');
  countLine(s, 'não é json');
  expect(s.lines).toBe(2);
  expect(s.invalid).toBe(1);
  expect(s.assistantWithUsage).toBe(1);
  expect(afterLastNewline(new Uint8Array([97, 98]))).toBe(-1);
});
