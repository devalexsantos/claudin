import { describe, expect, test } from 'vitest';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';

// Linhas fabricadas. A resposta do modelo vem em várias linhas com o mesmo message.id, uma por bloco.
const u = { input_tokens: 1, cache_read_input_tokens: 100, cache_creation_input_tokens: 0, output_tokens: 5 };
const a = (id: string, at: string, content: unknown[]) => JSON.stringify({ type: 'assistant', sessionId: 's', timestamp: at, message: { id, model: 'claude-opus-5-5', content, usage: u } });
const prompt = (at: string) => JSON.stringify({ type: 'user', sessionId: 's', timestamp: at, origin: { kind: 'human' }, promptSource: 'typed', message: { role: 'user', content: 'x' } });
const result = (at: string, id: string) => JSON.stringify({ type: 'user', sessionId: 's', timestamp: at, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'y' }] } });

describe('pedido de cada chamada', () => {
  test('resposta em várias linhas: o pedido é o evento antes da primeira linha, e a chamada termina na última', () => {
    const text = [
      prompt('2026-12-10T12:00:00Z'),
      a('m1', '2026-12-10T12:00:02Z', [{ type: 'thinking', thinking: '' }]),
      a('m1', '2026-12-10T12:00:09Z', [{ type: 'tool_use', id: 't1', name: 'Read', input: {} }]),
      result('2026-12-10T12:00:10Z', 't1'),
      a('m2', '2026-12-10T12:00:13Z', [{ type: 'text', text: 'z' }]),
      a('m2', '2026-12-10T12:00:20Z', [{ type: 'text', text: 'z' }]),
      a('m3', '2026-12-10T12:00:25Z', [{ type: 'text', text: 'z' }]),
    ].join('\n') + '\n';
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, text);
    const byId = Object.fromEntries(r.calls.map((c) => [c.callId, c]));
    expect(byId['m1']?.at).toBe(Date.parse('2026-12-10T12:00:09Z'));
    expect([byId['m1']?.requestedAt, byId['m1']?.trigger]).toEqual([Date.parse('2026-12-10T12:00:00Z'), 'user']);
    expect([byId['m2']?.requestedAt, byId['m2']?.trigger]).toEqual([Date.parse('2026-12-10T12:00:10Z'), 'tool']);
    // m3 vem logo depois de outra chamada, sem pedido nem resultado no meio.
    expect([byId['m3']?.requestedAt, byId['m3']?.trigger]).toEqual([null, 'unknown']);
  });

  test('depois de compactação ou interrupção: sem pedido', () => {
    const text = [
      prompt('2026-12-10T12:00:00Z'),
      JSON.stringify({ type: 'system', subtype: 'compact_boundary', sessionId: 's', timestamp: '2026-12-10T12:00:01Z' }),
      a('m1', '2026-12-10T12:00:05Z', [{ type: 'text', text: 'z' }]),
    ].join('\n') + '\n';
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, text);
    expect(r.calls[0]?.requestedAt).toBeNull();
  });
});
