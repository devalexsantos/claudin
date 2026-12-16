// Numbers for the gain formulas (docs/05, section 5.3) and for the triggers that read the calls. Pure.
import type { ModelCall, Session } from '../model/types';
import type { PermissionRule } from '../model/safety';
import type { SpendMetrics } from '../metrics/spend';
import { coldResumesOf } from '../metrics/spend-details';
import { appliedPrices, callCost } from '../pricing/cost';
import type { GainInputs } from './actions/catalog';

const LONG = 150_000;

export function gainInputsOf(sessions: readonly Session[], spend: SpendMetrics, rules: readonly PermissionRule[]): GainInputs {
  const calls: ModelCall[] = sessions.flatMap((s) => s.calls);
  const priced = spend.costUsd.total !== null;
  let longExcess = 0;
  let tenK = 0;
  for (const c of calls) {
    const p = appliedPrices(c);
    if (!p) continue;
    tenK += (10_000 * p.cacheRead) / 1e6;
    if (c.contextTokens > LONG) longExcess += ((c.contextTokens - LONG) * p.cacheRead) / 1e6;
  }
  const afterPause = coldResumesOf(sessions).filter((x) => x.cause === 'afterPause');
  const afterPauseExtra = afterPause.some((x) => x.extraCostUsd === null) ? null : afterPause.reduce((a, x) => a + (x.extraCostUsd ?? 0), 0);

  // Main-conversation model: the costliest one; helper agents on the same model for more than half of their cost.
  const byModel = (list: ModelCall[]) => {
    const m = new Map<string, number>();
    for (const c of list) m.set(c.model, (m.get(c.model) ?? 0) + (callCost(c)?.total ?? 0));
    return m;
  };
  const main = [...byModel(calls.filter((c) => !c.isSubagent))].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
  const helpers = byModel(calls.filter((c) => c.isSubagent));
  const helpersTotal = [...helpers.values()].reduce((a, x) => a + x, 0);
  const helpersOnMainModel = main !== null && helpersTotal > 0 && (helpers.get(main) ?? 0) / helpersTotal > 0.5;

  const guardFor = (program: string) => rules.some((r) => (r.list === 'ask' || r.list === 'deny') && (r.tool === 'Bash' || r.tool === 'PowerShell') && (r.program === '*' || r.program === program));
  return {
    longExcessUsd: priced ? longExcess : null,
    tenKBaseUsd: priced ? tenK : null,
    afterPauseExtraUsd: priced ? afterPauseExtra : null,
    helpersOnMainModel,
    strongestCalls: spend.byModel.filter((m) => m.tier === 'strongest').reduce((a, m) => a + m.calls, 0),
    guarded: { git: guardFor('git'), rm: guardFor('rm') },
  };
}
