// D35 (2026-12-15): calls made outside the conversation, in <conversation>/subagents/model-calls/*.jsonl.record (Q33).
// They count toward the period usage; not toward conversations, context, work days or requests.
import { describe, expect, test } from 'vitest';
import { BRT, NOW, fixtureHome } from './helpers';
import { runNode } from '../../node-host/run';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';
import { addModelCalls, modelCallsRecord } from '../../scripts/model-calls-fixture';

describe('reading model-calls', () => {
  test('each reply with a count becomes an outside-conversation call, with the request model and the origin', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: true, isModelCallsFile: true }, modelCallsRecord(NOW - 86_400_000));
    expect(r.calls.map((c) => [c.callId, c.side, c.model, c.trigger, c.isSubagent])).toEqual([
      ['model-call:req_1', 'claudin', 'claude-haiku-5-5', 'background', false],
      ['model-call:req_2', 'claudin', 'claude-haiku-5-5', 'background', false],
      ['model-call:req_3', 'compaction', 'claude-opus-5-5', 'background', false],
      ['model-call:req_4', 'plugin', 'claude-haiku-5-5', 'background', false],
    ]);
    expect(r.calls[2]?.tokens).toEqual({ input: 2_000, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 178_000, output: 4_000 });
    expect(r.timeline).toEqual([]);
    expect(r.secretsSeen).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('TEXTO-QUE-NAO-PODE-SAIR');
  });
});

describe('reading model-calls, newer records with lines in between', () => {
  // Shape seen on 2026-12-16 (structure only): the answer hangs under `user`/`assistant` lines, and the send is one
  // to three steps above. Made-up text.
  const iso = (ms: number) => new Date(ms).toISOString();
  const u = { input_tokens: 1_000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const sent = (id: string, model: string) => ({ type: 'attachment', uuid: id, parentUuid: null, timestamp: iso(NOW), attachment: { type: 'model_call', source: 'complete', sent: { model, max_tokens: 10, turns: [] } } });
  const line = (type: string, id: string, up: string) => ({ type, uuid: id, parentUuid: up, timestamp: iso(NOW), message: { role: type, content: 'TEXTO-QUE-NAO-PODE-SAIR' } });
  const came = (id: string, up: string, req: string) => ({ type: 'attachment', uuid: id, parentUuid: up, timestamp: iso(NOW + 1000), attachment: { type: 'model_call', source: 'complete', came: { requestId: req, usage: u } } });
  const text = [
    sent('s1', 'claude-haiku-5-5'), line('user', 'u1', 's1'), came('c1', 'u1', 'req_a'),
    sent('s2', 'claude-opus-5-5'), line('user', 'u2', 's2'), line('user', 'u3', 'u2'), line('assistant', 'a1', 'u3'), came('c2', 'a1', 'req_b'),
    came('c3', 'nowhere', 'req_c'),
  ].map((l) => JSON.stringify(l)).join('\n') + '\n';

  test('the model is found by climbing to the send; an answer with no send stays unknown', () => {
    const r = recordsFromText({ sessionId: 's', isSubagentFile: true, isModelCallsFile: true }, text);
    expect(r.calls.map((c) => [c.callId, c.model])).toEqual([
      ['model-call:req_a', 'claude-haiku-5-5'],
      ['model-call:req_b', 'claude-opus-5-5'],
      ['model-call:req_c', 'unknown'],
    ]);
    expect(JSON.stringify(r)).not.toContain('TEXTO-QUE-NAO-PODE-SAIR');
  });
});

describe('end to end, on the single history', async () => {
  const base = fixtureHome('single');
  const withSide = fixtureHome('single');
  addModelCalls(withSide, NOW - 86_400_000);
  const a = await runNode({ home: base, now: NOW, utcOffsetMinutes: BRT, quiet: true });
  const b = await runNode({ home: withSide, now: NOW, utcOffsetMinutes: BRT, quiet: true });
  const p7 = (r: typeof a) => r.bundle!.periods.find((p) => p.id === '7d')!;

  test('tokens summed by hand; requests, conversations and work days unchanged', () => {
    // 9.000 + 6.500 + 184.000 + 1.100
    expect(p7(b).spend.tokens.total - p7(a).spend.tokens.total).toBe(200_600);
    expect(p7(b).calls).toBe(p7(a).calls);
    expect(p7(b).sessions).toBe(p7(a).sessions);
    expect(p7(b).window.activeDays).toBe(p7(a).window.activeDays);
  });

  test('split by origin, with cost; the totals already include them', () => {
    const s = p7(b).spend.sideCalls;
    expect(s.claudin).toMatchObject({ calls: 2, tokens: 15_500 });
    expect(s.compaction).toMatchObject({ calls: 1, tokens: 184_000 });
    expect(s.plugin).toMatchObject({ calls: 1, tokens: 1_100 });
    expect(s.claudin.costUsd).toBeGreaterThan(0);
    const extra = (p7(b).spend.costUsd.total ?? 0) - (p7(a).spend.costUsd.total ?? 0);
    expect(extra).toBeCloseTo((s.claudin.costUsd ?? 0) + (s.compaction.costUsd ?? 0) + (s.plugin.costUsd ?? 0), 9);
    expect(p7(a).spend.sideCalls.claudin.calls).toBe(0);
  });

  test('the compaction with 180k context does not become a long conversation or change the largest context', () => {
    expect(p7(b).spend.above150k.calls).toBe(p7(a).spend.above150k.calls);
    expect(p7(b).spend.maxContextTokens).toBe(p7(a).spend.maxContextTokens);
    expect(p7(b).spend.contextBands.map((x) => x.calls)).toEqual(p7(a).spend.contextBands.map((x) => x.calls));
  });

  test('nothing from the record goes into any file', () => {
    expect(JSON.stringify(b.bundle)).not.toContain('TEXTO-QUE-NAO-PODE-SAIR');
  });
});
