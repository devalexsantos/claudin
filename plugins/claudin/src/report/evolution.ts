// Séries da seção Evolução (docs/09, seção 4.5), montadas a partir do registro diário. Função pura: a página só desenha.
// Semana começa na segunda. Quem tem plano vê volume em tokens; quem paga pelo uso, dólar a preço de tabela (D34).
import type { DayRecord } from '../store/days';
import { weekWindow } from '../metrics/billing';

export type EvolutionRange = '3m' | '6m' | 'all';
export interface SeriesPoint { key: string; value: number }
export interface TopicMonth { month: string; parts: { topic: string | null; value: number; pct: number }[] }

export interface EvolutionSeries {
  measuredDays: number;
  /** Custo (ou volume) por dia de trabalho, por semana. */
  perActiveDay: SeriesPoint[];
  /** Parte do gasto em conversas longas, por semana (percentual). */
  longShare: SeriesPoint[];
  guards: SeriesPoint[];
  broadRules: SeriesPoint[];
  deliveries: SeriesPoint[];
  /** Leituras do limite da semana guardadas (percentual usado), por dia. */
  planWeek: SeriesPoint[];
  /** Dias de antes do ClaudIn (contagem do próprio Claude): conversas por semana. */
  before: SeriesPoint[];
  /** Assuntos mês a mês: os 4 maiores do período e "outros" (topic null). */
  topics: { names: string[]; months: TopicMonth[] };
  /** Semana de cada ação marcada como feita, para as marcas verticais. */
  marks: { key: string; id: string }[];
}

const DAY = 86_400_000;
const TOPICS = 4;

export function weekKey(day: string): string {
  const t = Date.parse(`${day}T00:00:00Z`);
  const wd = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - wd * DAY).toISOString().slice(0, 10);
}

function startOf(range: EvolutionRange, today: string): string | null {
  if (range === 'all') return null;
  return new Date(Date.parse(`${today}T00:00:00Z`) - (range === '3m' ? 91 : 182) * DAY).toISOString().slice(0, 10);
}

const tokensOf = (t: DayRecord['byProject'][number]['tokens']) => t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead + t.output;

export function evolutionSeries(input: {
  days: readonly DayRecord[];
  range: EvolutionRange;
  today: string;
  plan: boolean;
  projectId: string | null;
  marks: readonly { id: string; markedDoneOn: string }[];
  topicTrend: readonly { month: string; projectId: string | null; topic: string; costUsd: number }[];
}): EvolutionSeries {
  const from = startOf(input.range, input.today);
  const days = [...input.days].filter((d) => from === null || d.day >= from).sort((a, b) => (a.day < b.day ? -1 : 1));
  const measured = days.filter((d) => d.origin === 'measured');
  const weeks = new Map<string, { value: number; active: number; cost: number; long: number; deliveries: number }>();
  for (const d of measured) {
    const parts = d.byProject.filter((x) => input.projectId === null || x.projectId === input.projectId);
    const calls = parts.reduce((a, x) => a + x.calls, 0);
    const k = weekKey(d.day);
    const w = weeks.get(k) ?? { value: 0, active: 0, cost: 0, long: 0, deliveries: 0 };
    w.value += parts.reduce((a, x) => a + (input.plan ? tokensOf(x.tokens) : x.costUsd ?? 0), 0);
    w.cost += parts.reduce((a, x) => a + (x.costUsd ?? 0), 0);
    w.long += parts.reduce((a, x) => a + (x.longContextCostUsd ?? 0), 0);
    w.deliveries += parts.reduce((a, x) => a + x.deliveries, 0);
    if (calls > 0) w.active += 1;
    weeks.set(k, w);
  }
  const ordered = [...weeks.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

  const before = new Map<string, number>();
  for (const d of days) if (d.origin === 'claude-stats' && d.claudeStats) before.set(weekKey(d.day), (before.get(weekKey(d.day)) ?? 0) + d.claudeStats.sessions);

  const trend = input.topicTrend.filter((t) => (input.projectId === null || t.projectId === input.projectId) && (from === null || `${t.month}-31` >= from));
  const totals = new Map<string, number>();
  for (const t of trend) totals.set(t.topic, (totals.get(t.topic) ?? 0) + t.costUsd);
  const names = [...totals.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TOPICS).map((x) => x[0]);
  const months = [...new Set(trend.map((t) => t.month))].sort().map((month) => {
    const rows = trend.filter((t) => t.month === month);
    const sum = rows.reduce((a, t) => a + t.costUsd, 0);
    const parts: TopicMonth['parts'] = names.map((topic) => ({ topic, value: rows.filter((t) => t.topic === topic).reduce((a, t) => a + t.costUsd, 0), pct: 0 }));
    parts.push({ topic: null, value: rows.filter((t) => !names.includes(t.topic)).reduce((a, t) => a + t.costUsd, 0), pct: 0 });
    for (const x of parts) { x.value = round(x.value); x.pct = sum > 0 ? round((100 * x.value) / sum, 1) : 0; }
    return { month, parts };
  });

  return {
    measuredDays: measured.length,
    perActiveDay: ordered.filter(([, w]) => w.active > 0).map(([key, w]) => ({ key, value: input.plan ? Math.round(w.value / w.active) : round(w.value / w.active) })),
    longShare: ordered.filter(([, w]) => w.cost > 0).map(([key, w]) => ({ key, value: round((100 * w.long) / w.cost, 1) })),
    guards: measured.filter((d) => d.snapshot !== null).map((d) => ({ key: d.day, value: d.snapshot!.guards })),
    broadRules: measured.filter((d) => d.snapshot !== null).map((d) => ({ key: d.day, value: d.snapshot!.broadRules })),
    deliveries: ordered.map(([key, w]) => ({ key, value: w.deliveries })),
    planWeek: days.flatMap((d) => { const w = weekWindow(d.planLimits); return w ? [{ key: d.day, value: w.usedPct }] : []; }),
    before: [...before.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([key, value]) => ({ key, value })),
    topics: { names, months },
    marks: input.marks.filter((m) => from === null || m.markedDoneOn >= from).map((m) => ({ key: weekKey(m.markedDoneOn), id: m.id })),
  };
}
