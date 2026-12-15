// D35 (15/12/2026): chamadas feitas fora da conversa, em <conversa>/subagents/model-calls/*.jsonl.record (Q33).
// Entram no gasto do período; não entram nas conversas, no contexto, nos dias de trabalho nem nos pedidos.
import { describe, expect, test } from 'vitest';
import { BRT, NOW, fixtureHome } from './helpers';
import { runNode } from '../../node-host/run';
import { recordsFromText } from '../../../plugins/claudin/src/parse/file-records';
import { addModelCalls, modelCallsRecord } from '../../scripts/model-calls-fixture';

describe('leitura de model-calls', () => {
  test('cada resposta com contagem vira uma chamada de fora da conversa, com o modelo do envio e a origem', () => {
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

describe('de ponta a ponta, sobre o histórico single', async () => {
  const base = fixtureHome('single');
  const withSide = fixtureHome('single');
  addModelCalls(withSide, NOW - 86_400_000);
  const a = await runNode({ home: base, now: NOW, utcOffsetMinutes: BRT, quiet: true });
  const b = await runNode({ home: withSide, now: NOW, utcOffsetMinutes: BRT, quiet: true });
  const p7 = (r: typeof a) => r.bundle!.periods.find((p) => p.id === '7d')!;

  test('tokens somados à mão; pedidos, conversas e dias de trabalho iguais', () => {
    // 9.000 + 6.500 + 184.000 + 1.100
    expect(p7(b).spend.tokens.total - p7(a).spend.tokens.total).toBe(200_600);
    expect(p7(b).calls).toBe(p7(a).calls);
    expect(p7(b).sessions).toBe(p7(a).sessions);
    expect(p7(b).window.activeDays).toBe(p7(a).window.activeDays);
  });

  test('separado por origem, com custo; os totais já incluem', () => {
    const s = p7(b).spend.sideCalls;
    expect(s.claudin).toMatchObject({ calls: 2, tokens: 15_500 });
    expect(s.compaction).toMatchObject({ calls: 1, tokens: 184_000 });
    expect(s.plugin).toMatchObject({ calls: 1, tokens: 1_100 });
    expect(s.claudin.costUsd).toBeGreaterThan(0);
    const extra = (p7(b).spend.costUsd.total ?? 0) - (p7(a).spend.costUsd.total ?? 0);
    expect(extra).toBeCloseTo((s.claudin.costUsd ?? 0) + (s.compaction.costUsd ?? 0) + (s.plugin.costUsd ?? 0), 9);
    expect(p7(a).spend.sideCalls.claudin.calls).toBe(0);
  });

  test('a compactação com 180 mil de contexto não vira conversa longa nem muda o maior contexto', () => {
    expect(p7(b).spend.above150k.calls).toBe(p7(a).spend.above150k.calls);
    expect(p7(b).spend.maxContextTokens).toBe(p7(a).spend.maxContextTokens);
    expect(p7(b).spend.contextBands.map((x) => x.calls)).toEqual(p7(a).spend.contextBands.map((x) => x.calls));
  });

  test('nada do registro sai em arquivo nenhum', () => {
    expect(JSON.stringify(b.bundle)).not.toContain('TEXTO-QUE-NAO-PODE-SAIR');
  });
});
