// Summary returned in the conversation (docs/05, section 4): up to 8 lines and 400 characters. Only numbers and catalog texts.
import { fill, formatInt, formatShortDay, formatTokens } from '../util/format';
import { weekWindow } from '../metrics/billing';
import { messagesFor } from './messages/index';
import type { ReportBundle } from './bundle';
import { actionTitle } from './text';
import { comparePeriods } from './compare';
import { rangeText, tokensChangeText } from './compare-text';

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
  // D36: everyone sees tokens; people on a plan also see the share of the week limit. Never dollars in the summary.
  const plan = b.billing.kind === 'plan';
  const week = plan && b.scope.kind === 'global' && b.billing.source === 'now' ? weekWindow(b.claudeOwn?.planLimits ?? null) : null;
  for (const p of b.periods) {
    const values = { days: p.window.days, calls: formatInt(p.calls, L), tokens: formatTokens(p.spend.tokens.total, L) };
    if (p.id === 'custom') {
      const from = formatShortDay(localDayOfIso(p.window.from, off), L);
      const to = formatShortDay(lastDay(p.window.to), L);
      lines.push(fill(M['summary.custom'], { ...values, from, to }));
    } else {
      lines.push(p.id === '7d' && week ? fill(M['summary.period.planWeek'], { ...values, pct: Math.round(week.usedPct) }) : fill(M['summary.period'], values));
    }
  }
  // D40: after /claudin compare, one line with the headline of the comparison.
  const custom = b.compare?.custom ?? null;
  if (custom) {
    const c = comparePeriods({ id: 'custom', days: b.days, a: custom.a, b: custom.b, projectId: null, today: localDayOfIso(b.generatedAt, off), marks: b.actionsLog });
    lines.splice(lines.length > 0 ? 1 : 0, 0, fill(M['summary.compare'], { a: rangeText(M, custom.a, L), b: rangeText(M, { from: custom.b.from, to: c.b.to }, L), change: tokensChangeText(M, c.headline, L) }));
  }
  const main = b.periods.find((p) => p.id === b.defaultPeriod) ?? p7;
  if (main) {
    lines.splice(1, 0, fill(M['summary.ratings'], { spend: M[`rating.${main.ratings.spend.rating}`], performance: M[`rating.${main.ratings.performance.rating}`], safety: M[`rating.${main.ratings.safety.rating}`] }));
    const first = main.actions.find((a) => !a.following);
    if (first) lines.splice(2, 0, fill(M['summary.firstAction'], { title: actionTitle(M, first.id) }));
    // D36: token savings right after the ratings.
    const s = main.savings;
    const saved = s?.achieved?.state === 'compared' && s.achieved.pct > 0 ? fill(M['summary.saved'], { pct: formatInt(s.achieved.pct, L) }) : null;
    const possible = s?.possible ? fill(M[`summary.savings.${s.possible.kind}`], { pct: formatInt(s.possible.pct, L) }) : null;
    for (const line of [saved, possible].reverse()) if (line) lines.splice(2, 0, line);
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

/** At most 8 lines and 400 characters; cuts whole lines from the middle, never the path line. */
export function clampSummary(lines: string[]): string {
  const out = lines.slice(0, 8);
  while (out.join('\n').length > SUMMARY_MAX_CHARS && out.length > 2) out.splice(out.length - 2, 1);
  return out.join('\n').slice(0, SUMMARY_MAX_CHARS);
}
