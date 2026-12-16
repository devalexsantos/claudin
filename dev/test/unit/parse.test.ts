import { describe, expect, test } from 'vitest';
import { duplicates, single } from '../../scripts/gen-fixtures';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';
import { normalizeUsage } from '../../../plugins/claudin/src/parse/session-line';
import { assemble, sessionsIn } from '../../../plugins/claudin/src/parse/assemble';
import expectedDup from '../fixtures/expected/duplicates.json';

const ALL = { from: 0, to: Number.MAX_SAFE_INTEGER };

describe('line parsing', () => {
  test('tokens with and without detailed cache_creation', () => {
    expect(normalizeUsage({ input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3, cache_creation_input_tokens: 9, cache_creation: { ephemeral_5m_input_tokens: 4, ephemeral_1h_input_tokens: 5 } }))
      .toEqual({ tokens: { input: 1, cacheRead: 2, output: 3, cacheWrite5m: 4, cacheWrite1h: 5 }, splitKnown: true });
    expect(normalizeUsage({ input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3, cache_creation_input_tokens: 9 }))
      .toEqual({ tokens: { input: 1, cacheRead: 2, output: 3, cacheWrite5m: 9, cacheWrite1h: 0 }, splitKnown: false });
  });

  test('invalid line counts; a half last line does not; unknown type counts', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, '{x\n{"type":"novo-tipo"}\n{"type":"user","timest');
    expect(r.counters.invalidLines).toBe(1);
    expect(r.counters.unknownLineTypes).toEqual({ 'novo-tipo': 1 });
  });

  test('empty file', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, '');
    expect(r.calls).toEqual([]);
    expect(r.counters.invalidLines).toBe(0);
  });

  test('tool paired with its result and the error mark', () => {
    const files = single();
    const r = recordsFromText({ sessionId: 'sess-a', isSubagentFile: false }, files['.claude/projects/-work-alpha/sess-a.jsonl'] ?? '');
    const a1 = r.calls.find((c) => c.callId === 'msg-a1');
    expect(a1?.toolUses).toHaveLength(1);
    expect(a1?.toolUses[0]?.endedAt).toBe(Date.parse('2026-12-10T12:00:20Z'));
    expect(a1?.toolUses[0]?.failed).toBe(false);
    expect(r.permissionModes).toEqual({ auto: 1 });
    expect(r.timeline.map((e) => e.kind)).toEqual(['user-prompt', 'assistant', 'tool-result', 'assistant']);
    expect(r.cwdCounts).toEqual({ '/work/alpha': 4 });
  });

  test('the record keeps no text: no part of the filler survives', () => {
    const files = single();
    const r = recordsFromText({ sessionId: 'sess-a', isSubagentFile: false }, files['.claude/projects/-work-alpha/sess-a.jsonl'] ?? '');
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/lorem|pedido|"command"|"input":\{/);
  });
});

describe('deduplication', () => {
  const files = duplicates();
  const recC = recordsFromText({ sessionId: 'sess-c', isSubagentFile: false }, files['.claude/projects/-work-gamma/sess-c.jsonl'] ?? '');
  const recD = recordsFromText({ sessionId: 'sess-d', isSubagentFile: false }, files['.claude/projects/-work-gamma/sess-d.jsonl'] ?? '');

  test('same call on several lines of the file: one call, largest usage, tools summed', () => {
    expect(recC.calls).toHaveLength(1);
    const c1 = recC.calls[0];
    expect(c1?.tokens.output).toBe(expectedDup.c1.output);
    expect(c1?.toolUses.map((t) => t.name).sort()).toEqual(['Bash', 'Read']);
    expect(c1?.toolUses.find((t) => t.name === 'Bash')?.failed).toBe(expectedDup.c1.bashFailed);
    expect(c1?.toolUses.find((t) => t.name === 'Read')?.failed).toBe(expectedDup.c1.readFailed);
    expect(c1?.at).toBe(Date.parse('2026-12-11T10:00:07Z'));
  });

  test('same call in two files: counts once, in the source conversation; file order changes nothing', () => {
    for (const order of [[recC, recD], [recD, recC]]) {
      const a = assemble(order);
      expect(a.calls).toHaveLength(expectedDup.calls);
      expect(a.crossFileDuplicates).toBe(expectedDup.crossFileDuplicates);
      expect(a.calls.find((c) => c.callId === 'msg-c1')?.sessionId).toBe(expectedDup.c1.session);
      const total = a.calls.reduce((s, c) => s + c.tokens.input + c.tokens.cacheRead + c.tokens.cacheWrite5m + c.tokens.cacheWrite1h + c.tokens.output, 0);
      expect(total).toBe(expectedDup.totalTokens);
      expect(sessionsIn(a, ALL)).toHaveLength(expectedDup.sessions);
    }
  });

  test('a side agent call belongs to the parent conversation', () => {
    const f = single();
    const main = recordsFromText({ sessionId: 'sess-a', isSubagentFile: false }, f['.claude/projects/-work-alpha/sess-a.jsonl'] ?? '');
    const sub = recordsFromText({ sessionId: 'sess-a', isSubagentFile: true }, f['.claude/projects/-work-alpha/sess-a/subagents/agent-helper-01.jsonl'] ?? '');
    const s = sessionsIn(assemble([sub, main]), ALL);
    expect(s).toHaveLength(1);
    expect(s[0]?.calls.map((c) => [c.callId, c.isSubagent])).toEqual([['msg-a1', false], ['msg-a2', false], ['msg-s1', true]]);
    expect(s[0]?.projectPath).toBe('/work/alpha');
  });
});
