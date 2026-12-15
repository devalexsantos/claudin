// Resumo devolvido na conversa (docs/05, seção 4): até 8 linhas e 400 caracteres. Só números e textos do catálogo.
import { fill, formatInt, formatShortDay, formatTokens, formatUsd } from '../util/format';
import { weekWindow } from '../metrics/billing';
import { messagesFor } from './messages/index';
import type { ReportBundle } from './bundle';
import { actionTitle } from './text';

export const SUMMARY_MAX_CHARS = 400;

export function localDayOfIso(iso: string, offsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + offsetMinutes * 60_000);
  return d.toISOString().slice(0, 10);
}

export function reportSummary(b: ReportBundle, opened: boolean, reportPath: string, extra: readonly string[] = []): string {
  const M = messagesFor(b.locale);
  const L = b.locale;
  const lines: string[] = [];
  const p7 = b.periods.find((p) => p.id === '7d');
  const off = b.utcOffsetMinutes;
  const lastDay = (iso: string) => localDayOfIso(new Date(Date.parse(iso) - 1).toISOString(), off);
  if (p7) {
    const from = formatShortDay(localDayOfIso(p7.window.from, off), L);
    const to = formatShortDay(lastDay(p7.window.to), L);
    lines.push(b.scope.kind === 'project' ? fill(M['summary.headerProject'], { from, to, name: b.scope.name }) : fill(M['summary.header'], { from, to }));
  }
  // Quem tem plano vê tokens e a parte do limite da semana, nunca dólar (D34; docs/05, seção 4).
  const plan = b.billing.kind === 'plan';
  const week = plan && b.scope.kind === 'global' && b.billing.source === 'now' ? weekWindow(b.claudeOwn?.planLimits ?? null) : null;
  for (const p of b.periods) {
    const cost = p.spend.costUsd.total;
    const values = { days: p.window.days, calls: formatInt(p.calls, L), cost: cost === null ? '' : formatUsd(cost, L), tokens: formatTokens(p.spend.tokens.total, L) };
    if (p.id === 'custom') {
      const from = formatShortDay(localDayOfIso(p.window.from, off), L);
      const to = formatShortDay(lastDay(p.window.to), L);
      lines.push(fill(M[plan ? 'summary.custom.plan' : cost === null ? 'summary.customNoCost' : 'summary.custom'], { ...values, from, to }));
    } else if (plan) {
      lines.push(p.id === '7d' && week ? fill(M['summary.period.planWeek'], { ...values, pct: Math.round(week.usedPct) }) : fill(M['summary.period.plan'], values));
    } else {
      lines.push(fill(M[cost === null ? 'summary.periodNoCost' : 'summary.period'], values));
    }
  }
  const main = b.periods.find((p) => p.id === b.defaultPeriod) ?? p7;
  if (main) {
    lines.splice(1, 0, fill(M['summary.ratings'], { spend: M[`rating.${main.ratings.spend.rating}`], performance: M[`rating.${main.ratings.performance.rating}`], safety: M[`rating.${main.ratings.safety.rating}`] }));
    const first = main.actions.find((a) => !a.following);
    if (first) lines.splice(2, 0, fill(M['summary.firstAction'], { title: actionTitle(M, first.id) }));
  }
  lines.push(...extra);
  if (opened) {
    lines.push(M['summary.opened']);
    lines.push(fill(M['summary.ifNotOpened'], { path: reportPath }));
  } else {
    lines.push(fill(M['summary.path'], { path: reportPath }));
  }
  return clampSummary(lines);
}

/** No máximo 8 linhas e 400 caracteres; corta linhas inteiras do meio, nunca a do caminho. */
export function clampSummary(lines: string[]): string {
  const out = lines.slice(0, 8);
  while (out.join('\n').length > SUMMARY_MAX_CHARS && out.length > 2) out.splice(out.length - 2, 1);
  return out.join('\n').slice(0, SUMMARY_MAX_CHARS);
}
