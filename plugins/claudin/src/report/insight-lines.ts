// Frases dos insights para a página (docs/05, seção 3.2): o id do catálogo e os valores, já escolhidos para quem tem
// plano (tokens e parcelas) ou para quem paga pelo uso (dólar). Função pura: a página só formata e mostra (docs/09).
// Valor ausente (abaixo da amostra mínima) dá null, e a página escreve "sem dado suficiente".
import type { Headline } from '../scale/ratings';
import type { Messages, MessageId } from './messages/index';
import type { PeriodReport } from './bundle';

export type InsightKey = 'a1' | 'a5' | 'n1' | 'n2' | 'n3' | 'n4' | 'n6' | 'n8' | 'n8small' | 'n8repriced' | 'n9' | 'n10' | 'n11' | 'n12' | 'n13' | 'n15' | 'n16' | 'n17';

const tenth = (pct: number) => Math.round(pct * 10) / 100;

function h(id: string, values: Headline['values']): Headline {
  return { id: `insight.${id}`, values };
}

export function insightLines(M: Messages, p: PeriodReport, plan: boolean): Record<InsightKey, Headline | null> {
  const i = p.insights;
  const s = p.spend;
  const w = s.whereItWent;
  const top = i.topSessions?.[0] ?? null;
  const cells = i.weekMap ?? [];
  const peak = cells.length === 0 ? null : [...cells].sort((a, b) => (plan ? b.tokens - a.tokens : b.costUsd - a.costUsd) || a.weekday - b.weekday)[0]!;
  const strongest = i.modelMix?.byTier.find((t) => t.tier === 'strongest') ?? null;
  const hi = (kind: string) => i.highImpact.byKind.find((k) => k.kind === kind)?.count ?? 0;
  return {
    a1: w === null ? null : plan
      ? h('a1.where-it-went.plan', { longPct: w.longConversationsPct, pausePct: w.rereadAfterPausePct, helpersPct: w.helpersPct, restPct: w.restPct })
      : h('a1.where-it-went', { long: tenth(w.longConversationsPct), pause: tenth(w.rereadAfterPausePct), helpers: tenth(w.helpersPct), rest: tenth(w.restPct) }),
    a5: p.window.activeDays === 0 ? null : h('a5.rhythm', { days: p.window.activeDays, period: M[`ui.period.${p.id}` as MessageId].toLowerCase(), sessions: Math.round((10 * p.sessions) / p.window.activeDays) / 10 }),
    n1: plan ? (s.tokensPerDelivery === null ? null : h('n1.cost-per-delivery.plan', { tokens: s.tokensPerDelivery })) : s.costPerDelivery === null ? null : h('n1.cost-per-delivery', { usd: s.costPerDelivery }),
    n2: top === null ? null : plan
      ? h('n2.top-session.plan', { tokens: top.tokens, days: top.days, contextTokens: top.maxContextTokens })
      : h('n2.top-session', { usd: top.costUsd, days: top.days, contextTokens: top.maxContextTokens }),
    n3: i.newVsReread === null ? null : plan
      ? h('n3.reread.plan', { rereadPct: i.newVsReread.rereadPct, newPct: i.newVsReread.newWorkPct })
      : h('n3.reread', { reread: tenth(i.newVsReread.rereadPct), new: tenth(i.newVsReread.newWorkPct) }),
    n4: peak === null ? null : h('n4.week-map', { weekday: M[`ui.weekday.${peak.weekday}` as MessageId], part: M[`ui.part.${peak.part}` as MessageId] }),
    n6: i.unattended === null ? null : h('n6.unattended', { min: Math.round(i.unattended.longestMinutes), day: i.unattended.longestDay }),
    n8: strongest === null ? null : h('n8.model-mix', { pct: strongest.costPct }),
    n8small: i.modelMix?.smallOnStrongestPct == null ? null : h('n8.small-on-strongest', { pct: i.modelMix.smallOnStrongestPct }),
    n8repriced: plan || i.modelMix?.repricedOnBalancedUsd == null ? null : h('n8.repriced', { usd: i.modelMix.repricedOnBalancedUsd }),
    n9: i.toolFailures === null ? null : h('n9.failures', { pct: i.toolFailures.pct, streaks: i.toolFailures.retryStreaks }),
    n10: i.waiting === null ? null : h('n10.waiting', { min: Math.round(i.waiting.minutes), pct: i.waiting.pctOfActive }),
    n11: i.highImpact.total === 0 ? null : h('n11.high-impact', { count: i.highImpact.total, publish: hi('publish'), remote: hi('remote-change'), destructive: hi('destructive'), db: hi('database-change') }),
    n12: i.sensitiveFiles.total === 0 ? null : h('n12.sensitive-files', { count: i.sensitiveFiles.total }),
    n13: i.parallel === null || i.parallel.costInParallelPct === null ? null : h('n13.parallel', { n: i.parallel.maxSimultaneous, pct: i.parallel.costInParallelPct }),
    n15: i.startingWeight.medianTokens === null || i.startingWeight.estimatedCostPct === null ? null : h('n15.starting-weight', { tokens: i.startingWeight.medianTokens, pct: i.startingWeight.estimatedCostPct }),
    n16: i.consistency.busiestDay === null || i.consistency.busiestDayCostPct === null ? null : h('n16.busiest-day', { day: i.consistency.busiestDay, pct: i.consistency.busiestDayCostPct }),
    n17: plan ? (i.tokensPerActiveHour === null ? null : h('n17.cost-per-hour.plan', { tokens: i.tokensPerActiveHour })) : i.costPerActiveHour === null ? null : h('n17.cost-per-hour', { usd: i.costPerActiveHour }),
  };
}

/** Os três números do bloco "Quanto custou" / "Quanto você usou": no período, por dia de trabalho e por hora. */
export function spendTotals(p: PeriodReport, plan: boolean): { period: number | null; perDay: number | null; perHour: number | null } {
  if (plan) {
    const days = p.window.activeDays;
    return { period: p.spend.tokens.total, perDay: days > 0 ? Math.round(p.spend.tokens.total / days) : null, perHour: p.insights.tokensPerActiveHour };
  }
  return { period: p.spend.costUsd.total, perDay: p.spend.costUsd.perActiveDay, perHour: p.insights.costPerActiveHour };
}
