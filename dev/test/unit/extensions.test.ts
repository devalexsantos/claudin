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

test('versão para compartilhar troca o nome da extensão em A2 pelo mesmo número de Segurança', async () => {
  const { readFileSync } = await import('node:fs');
  const { anonymize } = await import('../../../plugins/claudin/src/privacy/anonymize');
  const { PT_BR } = await import('../../../plugins/claudin/src/report/messages/pt-BR');
  const b = JSON.parse(readFileSync(new URL('../../../report-ui/fixtures/red.json', import.meta.url), 'utf8'));
  for (const p of b.periods) p.spend.extensions = [{ kind: 'mcp-server', name: 'github', calls: 3, tokensPct: 10, costPct: 10 }, { kind: 'skill', name: 'segredo-do-cliente', calls: 1, tokensPct: 1, costPct: 1 }];
  const a = anonymize(b, PT_BR);
  const text = JSON.stringify(a);
  expect(text).not.toContain('github');
  expect(text).not.toContain('segredo-do-cliente');
  // red.json tem a extensão github em Segurança: o mesmo número nos dois lugares.
  const idx = b.periods[0].safety.thirdPartyExtensions.names.findIndex((o: { kind: string; name: string }) => o.kind === 'mcp-server' && o.name === 'github');
  expect(a.periods[0]!.spend.extensions[0]!.name).toBe(a.periods[0]!.safety.thirdPartyExtensions.names[idx]!.name);
  expect(a.periods[0]!.spend.extensions[0]!.name).toMatch(/^extensão \d+$/);
  expect(a.periods.map((p) => p.spend.extensions[0]!.name)).toEqual(a.periods.map(() => a.periods[0]!.spend.extensions[0]!.name));
});
