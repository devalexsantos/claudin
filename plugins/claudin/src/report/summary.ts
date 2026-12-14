// Resumo devolvido na conversa (docs/05, seção 4): até 8 linhas e 400 caracteres. Só números e textos do catálogo.
import { fill, formatInt, formatUsd } from '../util/format';
import { shortBrDate } from '../util/time';
import { MESSAGES } from './messages/pt-BR';
import type { ReportBundle } from './bundle';

export const SUMMARY_MAX_CHARS = 400;

export function localDayOfIso(iso: string, offsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + offsetMinutes * 60_000);
  return d.toISOString().slice(0, 10);
}

export function reportSummary(b: ReportBundle, opened: boolean, reportPath: string): string {
  const lines: string[] = [];
  const p7 = b.periods.find((p) => p.id === '7d');
  const off = b.utcOffsetMinutes;
  if (p7) {
    const from = shortBrDate(localDayOfIso(p7.window.from, off));
    const to = shortBrDate(localDayOfIso(new Date(Date.parse(p7.window.to) - 1).toISOString(), off));
    lines.push(b.scope.kind === 'project' ? fill(MESSAGES['summary.headerProject'], { from, to, name: b.scope.name }) : fill(MESSAGES['summary.header'], { from, to }));
  }
  for (const p of b.periods) {
    const cost = p.spend.costUsd.total;
    const values = { days: p.window.days, calls: formatInt(p.calls), cost: cost === null ? '' : formatUsd(cost) };
    if (p.id === 'custom') {
      const from = shortBrDate(localDayOfIso(p.window.from, off));
      const to = shortBrDate(localDayOfIso(new Date(Date.parse(p.window.to) - 1).toISOString(), off));
      lines.push(fill(MESSAGES[cost === null ? 'summary.customNoCost' : 'summary.custom'], { ...values, from, to }));
    } else {
      lines.push(fill(MESSAGES[cost === null ? 'summary.periodNoCost' : 'summary.period'], values));
    }
  }
  lines.push(MESSAGES['summary.provisional']);
  if (opened) {
    lines.push(MESSAGES['summary.opened']);
    lines.push(fill(MESSAGES['summary.ifNotOpened'], { path: reportPath }));
  } else {
    lines.push(fill(MESSAGES['summary.path'], { path: reportPath }));
  }
  return clampSummary(lines);
}

/** No máximo 8 linhas e 400 caracteres; corta linhas inteiras do meio, nunca a do caminho. */
export function clampSummary(lines: string[]): string {
  const out = lines.slice(0, 8);
  while (out.join('\n').length > SUMMARY_MAX_CHARS && out.length > 2) out.splice(out.length - 2, 1);
  return out.join('\n').slice(0, SUMMARY_MAX_CHARS);
}
