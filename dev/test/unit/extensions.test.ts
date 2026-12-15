// A2 (docs/04, seção 5): parte do gasto por extensão, contada à mão.
import { expect, test } from 'vitest';
import { spendDetails } from '../../../plugins/claudin/src/metrics/spend-details';
import type { ModelCall, Session, ToolUse } from '../../../plugins/claudin/src/model/types';

const tool = (name: string): ToolUse => ({ id: name + Math.random(), name, activity: 'mcp', startedAt: 0, endedAt: 1, background: false, failed: false, shell: null, sensitiveFile: null });
const call = (id: string, tools: ToolUse[], attributedTo: ModelCall['attributedTo'] = null): ModelCall => ({
  sessionId: 's', callId: id, at: 1, requestedAt: null, trigger: 'tool', model: 'claude-sonnet-5-5', effort: null,
  tokens: { input: 1000, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 }, contextTokens: 1000, isSubagent: false,
  attributedTo, speed: 'standard', toolUses: tools,
});
const session = (calls: ModelCall[]): Session => ({ id: 's', projectPath: '/p', startedAt: 0, startedInWindow: true, calls, timeline: [], permissionModes: {}, compactions: 0, firstMainCallId: null, priorMainCallAt: null, compactionTimes: [], daysWithCalls: 1, secrets: [] });

test('atribuída vai inteira; sem atribuição, a parte de cada ferramenta de servidor; cinco maiores', () => {
  const d = spendDetails([session([
    call('a', [], { kind: 'skill', name: 'revisar' }),          // 1000 para a skill
    call('b', [tool('mcp__github'), tool('Read')]),             // 500 para github
    call('c', [tool('mcp__github'), tool('mcp__linear')]),      // 500 github, 500 linear
    call('d', [tool('Bash')]),                                  // nenhuma extensão
  ])], true);
  // total 4000 tokens: skill 25%, github 25%, linear 12,5%
  expect(d.extensions.map((e) => [e.kind, e.name, e.tokensPct])).toEqual([
    ['mcp-server', 'github', 25],
    ['skill', 'revisar', 25],
    ['mcp-server', 'linear', 12.5],
  ]);
  expect(d.extensions[0]?.costPct).toBe(25);
});
