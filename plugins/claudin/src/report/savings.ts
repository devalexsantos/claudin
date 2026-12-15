// Economia de tokens (decisão D36, 15/12/2026): o número de destaque do relatório. Função pura.
// Possível: o maior ganho estimado entre as ações em aberto (docs/05, seção 5.3), em parte do uso.
// Conquistada: uso por dia de trabalho (tokens) nos 7 dias antes da primeira ação de uso de tokens marcada como feita
// contra os últimos 7 dias fechados depois dela. Mesmas regras de espera do antes e depois (5 dias, 2 dias de uso de
// cada lado). Nunca diz por quê: só antes, depois e a diferença.
import type { DayRecord } from '../store/days';
import type { SelectedAction } from '../scale/actions/select';
import { CATALOG } from '../scale/actions/catalog';

export interface Savings {
  possible: { kind: 'at-least' | 'up-to'; pct: number; actionId: string } | null;
  achieved: { state: 'early' } | { state: 'compared'; beforeTokens: number; afterTokens: number; pct: number } | null;
}

/** Abaixo disso a economia possível não vira destaque: "até 1%" não ajuda ninguém. */
export const SAVINGS_MIN_PCT = 5;
const DAY = 86_400_000;
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const tokensOf = (d: DayRecord, project: string | null) => d.byProject.filter((p) => project === null || p.projectId === project)
  .reduce((a, p) => a + p.tokens.input + p.tokens.cacheWrite5m + p.tokens.cacheWrite1h + p.tokens.cacheRead + p.tokens.output, 0);
const active = (d: DayRecord, project: string | null) => d.origin === 'measured' && d.byProject.some((p) => (project === null || p.projectId === project) && p.calls > 0);

export function savingsOf(input: { actions: readonly SelectedAction[]; days: readonly DayRecord[]; marks: readonly { id: string; markedDoneOn: string }[]; today: string; projectId?: string | null }): Savings {
  const project = input.projectId ?? null;
  let possible: Savings['possible'] = null;
  for (const a of input.actions) {
    if (a.following || !a.gain || a.gain.kind === 'per-10k-base' || a.gain.pct < SAVINGS_MIN_PCT) continue;
    const kind = a.gain.kind;
    if (!possible || a.gain.pct > possible.pct || (a.gain.pct === possible.pct && kind === 'at-least' && possible.kind === 'up-to')) possible = { kind, pct: a.gain.pct, actionId: a.id };
  }

  const spendIds = new Set(CATALOG.filter((c) => c.pillar === 'spend').map((c) => c.id));
  const first = [...input.marks].filter((m) => spendIds.has(m.id)).sort((x, y) => (x.markedDoneOn < y.markedDoneOn ? -1 : 1))[0];
  let achieved: Savings['achieved'] = null;
  if (first) {
    const mark = first.markedDoneOn;
    const elapsed = Math.round((Date.parse(`${input.today}T00:00:00Z`) - Date.parse(`${mark}T00:00:00Z`)) / DAY);
    const before = input.days.filter((d) => d.day >= shift(mark, -7) && d.day < mark && active(d, project));
    const from = shift(input.today, -7) > mark ? shift(input.today, -7) : shift(mark, 1);
    const after = input.days.filter((d) => d.day >= from && d.day < input.today && active(d, project));
    if (elapsed < 5 || before.length < 2 || after.length < 2) achieved = { state: 'early' };
    else {
      const b = Math.round(before.reduce((s, d) => s + tokensOf(d, project), 0) / before.length);
      const a = Math.round(after.reduce((s, d) => s + tokensOf(d, project), 0) / after.length);
      achieved = { state: 'compared', beforeTokens: b, afterTokens: a, pct: b > 0 ? Math.round((100 * (b - a)) / b) : 0 };
    }
  }
  return { possible, achieved };
}
