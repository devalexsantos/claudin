import { describe, expect, test } from 'vitest';
import { duplicates, single } from '../../scripts/gen-fixtures';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';
import { normalizeUsage } from '../../../plugins/claudin/src/parse/session-line';
import { assemble, sessionsIn } from '../../../plugins/claudin/src/parse/assemble';
import expectedDup from '../fixtures/expected/duplicates.json';

const ALL = { from: 0, to: Number.MAX_SAFE_INTEGER };

describe('leitura de linhas', () => {
  test('tokens com e sem cache_creation detalhado', () => {
    expect(normalizeUsage({ input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3, cache_creation_input_tokens: 9, cache_creation: { ephemeral_5m_input_tokens: 4, ephemeral_1h_input_tokens: 5 } }))
      .toEqual({ tokens: { input: 1, cacheRead: 2, output: 3, cacheWrite5m: 4, cacheWrite1h: 5 }, splitKnown: true });
    expect(normalizeUsage({ input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3, cache_creation_input_tokens: 9 }))
      .toEqual({ tokens: { input: 1, cacheRead: 2, output: 3, cacheWrite5m: 9, cacheWrite1h: 0 }, splitKnown: false });
  });

  test('linha inválida conta; última linha pela metade não; tipo desconhecido conta', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, '{x\n{"type":"novo-tipo"}\n{"type":"user","timest');
    expect(r.counters.invalidLines).toBe(1);
    expect(r.counters.unknownLineTypes).toEqual({ 'novo-tipo': 1 });
  });

  test('arquivo vazio', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: false }, '');
    expect(r.calls).toEqual([]);
    expect(r.counters.invalidLines).toBe(0);
  });

  test('ferramenta pareada com o resultado e com a marca de erro', () => {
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

  test('o registro não guarda texto: nenhum trecho do enchimento sobrevive', () => {
    const files = single();
    const r = recordsFromText({ sessionId: 'sess-a', isSubagentFile: false }, files['.claude/projects/-work-alpha/sess-a.jsonl'] ?? '');
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/lorem|pedido|"command"|"input":\{/);
  });
});

describe('deduplicação', () => {
  const files = duplicates();
  const recC = recordsFromText({ sessionId: 'sess-c', isSubagentFile: false }, files['.claude/projects/-work-gamma/sess-c.jsonl'] ?? '');
  const recD = recordsFromText({ sessionId: 'sess-d', isSubagentFile: false }, files['.claude/projects/-work-gamma/sess-d.jsonl'] ?? '');

  test('mesma chamada em várias linhas do arquivo: uma chamada, maior usage, ferramentas somadas', () => {
    expect(recC.calls).toHaveLength(1);
    const c1 = recC.calls[0];
    expect(c1?.tokens.output).toBe(expectedDup.c1.output);
    expect(c1?.toolUses.map((t) => t.name).sort()).toEqual(['Bash', 'Read']);
    expect(c1?.toolUses.find((t) => t.name === 'Bash')?.failed).toBe(expectedDup.c1.bashFailed);
    expect(c1?.toolUses.find((t) => t.name === 'Read')?.failed).toBe(expectedDup.c1.readFailed);
    expect(c1?.at).toBe(Date.parse('2026-12-11T10:00:07Z'));
  });

  test('mesma chamada em dois arquivos: conta uma vez, na conversa de origem; a ordem dos arquivos não muda nada', () => {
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

  test('chamada de agente auxiliar pertence à conversa-mãe', () => {
    const f = single();
    const main = recordsFromText({ sessionId: 'sess-a', isSubagentFile: false }, f['.claude/projects/-work-alpha/sess-a.jsonl'] ?? '');
    const sub = recordsFromText({ sessionId: 'sess-a', isSubagentFile: true }, f['.claude/projects/-work-alpha/sess-a/subagents/agent-helper-01.jsonl'] ?? '');
    const s = sessionsIn(assemble([sub, main]), ALL);
    expect(s).toHaveLength(1);
    expect(s[0]?.calls.map((c) => [c.callId, c.isSubagent])).toEqual([['msg-a1', false], ['msg-a2', false], ['msg-s1', true]]);
    expect(s[0]?.projectPath).toBe('/work/alpha');
  });
});
