// What the program knows about each main conversation, to label and sum (with no content at all).
import type { Session } from '../model/types';
import type { TimeWindow } from '../model/window';
import { callCost } from '../pricing/cost';
import type { SessionFacts } from './labels';

export function sessionFacts(sessions: readonly Session[], projectOf: (projectPath: string) => string | null, periods: readonly { id: string; window: TimeWindow }[], dayOf: (at: number) => string): SessionFacts[] {
  const out: SessionFacts[] = [];
  for (const s of sessions) {
    const costByPeriod: Record<string, number> = {};
    const costByDay: Record<string, number> = {};
    let lastAt = s.startedAt;
    for (const c of s.calls) {
      lastAt = Math.max(lastAt, c.at);
      const cost = callCost(c)?.total ?? 0;
      const d = dayOf(c.at);
      costByDay[d] = (costByDay[d] ?? 0) + cost;
      for (const p of periods) if (c.at >= p.window.from && c.at <= p.window.to) costByPeriod[p.id] = (costByPeriod[p.id] ?? 0) + cost;
    }
    for (const e of s.timeline) lastAt = Math.max(lastAt, e.at);
    out.push({
      sessionId: s.id,
      projectId: projectOf(s.projectPath) ?? 'none',
      startedAt: s.startedAt,
      lastAt,
      prompts: s.timeline.filter((e) => e.kind === 'user-prompt').length,
      costByPeriod,
      costByDay,
    });
  }
  return out.sort((a, b) => a.startedAt - b.startedAt || a.sessionId.localeCompare(b.sessionId));
}

/** Neutral name of each project ("A", "B"…), from the most to the least expensive in the month. */
export function projectLetters(facts: readonly SessionFacts[]): Map<string, number> {
  const cost = new Map<string, number>();
  for (const f of facts) cost.set(f.projectId, (cost.get(f.projectId) ?? 0) + (f.costByPeriod['30d'] ?? 0));
  const order = [...cost.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
  return new Map(order.map((id, i) => [id, i]));
}
