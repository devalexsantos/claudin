// Etapa 2: as dez análises montadas a cada relatório (docs/12, seção 6). I2 a I7 e I9 são soma de rótulos,
// sem chamada. I1, I8 e I10 recebem o que as chamadas devolveram. Os números são todos do programa.
import type { AiAnalysis, AiAnalysisId, AiItem, ConversationLabel, RiskyAsk, WorkType } from './types';
import type { SessionFacts } from './labels';
import type { HiddenEntry } from './findings';
import { rulesGroupKey, visibility } from './findings';
import { topicKey } from './topics';

export type PeriodId = '7d' | '30d' | 'custom';

export interface CatalogPeriod { id: PeriodId; from: number; to: number; calls: number }

export interface WeekResult { reading: string; highlight: string; generatedAt: string }
export interface RuleGroup { text: string; sessionIds: string[]; lastStartedAt: number }
export interface Translation { text: string }

export interface CatalogInput {
  now: number;
  periods: readonly CatalogPeriod[];
  sessions: readonly SessionFacts[];
  labels: ReadonlyMap<string, ConversationLabel>;
  /** Conversas que ainda esperam rótulo (para dizer "pendente" em vez de "sem dados"). */
  pendingLabels: number;
  disabled: ReadonlySet<AiAnalysisId>;
  hidden: readonly HiddenEntry[];
  week: WeekResult | null;
  ruleGroups: readonly RuleGroup[] | null;
  /** null: sem textos do /insights; []: nada traduzido ainda. */
  translations: readonly Translation[] | null;
  /** I10 só traduz quando o idioma é pt-BR (docs/14). */
  translateOn: boolean;
  /** Rótulos fixos do catálogo de mensagens: tipo de trabalho, pedido arriscado e textos de copiar. */
  text: {
    work: Record<WorkType, string>;
    risky: Record<RiskyAsk, string>;
    rulesCopy: string;
  };
}

export const MIN_LABELED = { i2: 3, i3: 3, i5: 5 } as const;
const DAY = 86_400_000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

function blank(id: AiAnalysisId, period: AiAnalysis['period'], state: AiAnalysis['state']): AiAnalysis {
  return { id, period, state, generatedAt: null, headline: null, body: null, items: [], copyText: null, values: {} };
}

interface Labeled { s: SessionFacts; l: ConversationLabel; cost: number }

function labeledIn(input: CatalogInput, from: number, to: number, periodKey: string | null): Labeled[] {
  const out: Labeled[] = [];
  for (const s of input.sessions) {
    if (s.lastAt < from || s.startedAt > to) continue;
    const l = input.labels.get(s.sessionId);
    if (!l) continue;
    out.push({ s, l, cost: periodKey === null ? 0 : s.costByPeriod[periodKey] ?? 0 });
  }
  return out.sort((a, b) => b.cost - a.cost || b.s.lastAt - a.s.lastAt || a.s.sessionId.localeCompare(b.s.sessionId));
}

function waitingOrEmpty(input: CatalogInput, id: AiAnalysisId, period: AiAnalysis['period']): AiAnalysis {
  return blank(id, period, input.pendingLabels > 0 ? 'pending' : 'not-enough-data');
}

/** Codifica os itens que podem ser escondidos; tira os escondidos; marca os que voltaram. */
function withFindings(input: CatalogInput, items: { item: Omit<AiItem, 'code' | 'returned'>; key: string | null; evidenceAt: number }[]): AiItem[] {
  const out: AiItem[] = [];
  for (const x of items) {
    if (x.key === null) { out.push({ ...x.item, code: null, returned: false }); continue; }
    const v = visibility(x.key, x.evidenceAt, input.hidden);
    if (v === 'hidden') continue;
    out.push({ ...x.item, code: x.key, returned: v === 'returned' });
  }
  return out;
}

function byGroup(rows: readonly Labeled[], keyOf: (r: Labeled) => string, labelOf: (r: Labeled) => string): { label: string; cost: number; sessions: number }[] {
  const acc = new Map<string, { label: string; cost: number; sessions: number }>();
  for (const r of rows) {
    const k = keyOf(r);
    const e = acc.get(k) ?? { label: labelOf(r), cost: 0, sessions: 0 };
    e.cost += r.cost;
    e.sessions += 1;
    acc.set(k, e);
  }
  return [...acc.values()].sort((a, b) => b.cost - a.cost || b.sessions - a.sessions || a.label.localeCompare(b.label));
}

function periodAnalyses(input: CatalogInput, p: CatalogPeriod): AiAnalysis[] {
  const rows = labeledIn(input, p.from, p.to, p.id);
  const total = rows.reduce((s, r) => s + r.cost, 0);
  const out: AiAnalysis[] = [];

  // I2 · Custo por assunto
  if (rows.length < MIN_LABELED.i2) out.push(waitingOrEmpty(input, 'i2', p.id));
  else {
    const a = blank('i2', p.id, 'ready');
    a.items = byGroup(rows, (r) => topicKey(r.l.topic), (r) => r.l.topic).slice(0, 8)
      .map((g) => ({ code: null, label: g.label, detail: null, values: { usd: r2(g.cost), pct: pct(g.cost, total), sessions: g.sessions }, returned: false }));
    a.values = { sessions: rows.length };
    out.push(a);
  }

  // I3 · Tipo de trabalho
  if (rows.length < MIN_LABELED.i3) out.push(waitingOrEmpty(input, 'i3', p.id));
  else {
    const a = blank('i3', p.id, 'ready');
    a.items = byGroup(rows, (r) => r.l.workType, (r) => input.text.work[r.l.workType])
      .map((g) => ({ code: null, label: g.label, detail: null, values: { usd: r2(g.cost), pct: pct(g.cost, total), sessions: g.sessions }, returned: false }));
    out.push(a);
  }

  // I4 · Pedidos repetidos (das conversas mais caras)
  const rep = rows.flatMap((r) => r.l.repeated.map((x, pos) => ({ item: { label: x.gist, detail: r.l.topic, values: { times: x.times } }, key: `i4:${r.s.sessionId}:${pos}`, evidenceAt: r.s.startedAt })));
  const i4 = withFindings(input, rep).slice(0, 5);
  if (rep.length === 0) out.push(rows.length === 0 ? waitingOrEmpty(input, 'i4', p.id) : blank('i4', p.id, 'no-finding'));
  else { const a = blank('i4', p.id, i4.length > 0 ? 'ready' : 'no-finding'); a.items = i4; a.values = { cases: rep.length }; out.push(a); }

  // I5 · "Não era isso", por assunto
  if (rows.length < MIN_LABELED.i5) out.push(waitingOrEmpty(input, 'i5', p.id));
  else {
    const corr = rows.filter((r) => r.l.corrections > 0);
    const a = blank('i5', p.id, corr.length > 0 ? 'ready' : 'no-finding');
    const acc = new Map<string, { label: string; count: number; sessions: number }>();
    for (const r of corr) {
      const k = topicKey(r.l.topic);
      const e = acc.get(k) ?? { label: r.l.topic, count: 0, sessions: 0 };
      e.count += r.l.corrections;
      e.sessions += 1;
      acc.set(k, e);
    }
    a.items = [...acc.values()].sort((x, y) => y.count - x.count || x.label.localeCompare(y.label)).slice(0, 8)
      .map((e) => ({ code: null, label: e.label, detail: null, values: { count: e.count, sessions: e.sessions }, returned: false }));
    a.values = { count: corr.reduce((s, r) => s + r.l.corrections, 0), sessions: rows.length };
    out.push(a);
  }

  // I7 · Jeito de pedir: até 3 exemplos das conversas mais caras; parcela de pedidos vagos
  const vague = rows.reduce((s, r) => s + r.l.vague, 0);
  const prompts = rows.reduce((s, r) => s + r.s.prompts, 0);
  const ex = rows.filter((r) => r.l.example !== null).map((r) => ({
    item: { label: (r.l.example as NonNullable<ConversationLabel['example']>).original, detail: (r.l.example as NonNullable<ConversationLabel['example']>).better, values: { why: (r.l.example as NonNullable<ConversationLabel['example']>).why } },
    key: `i7:${r.s.sessionId}`, evidenceAt: r.s.startedAt,
  }));
  const i7 = withFindings(input, ex).slice(0, 3);
  if (rows.length === 0) out.push(waitingOrEmpty(input, 'i7', p.id));
  else { const a = blank('i7', p.id, i7.length > 0 ? 'ready' : 'no-finding'); a.items = i7; a.values = { vaguePct: pct(vague, prompts), vague }; out.push(a); }

  // I9 · Pedidos arriscados, por tipo e projeto
  const risky = new Map<string, { type: RiskyAsk; projectId: string; count: number; lastAt: number }>();
  for (const r of rows) for (const t of r.l.riskyAsks) {
    const k = `${r.s.projectId}:${t}`;
    const e = risky.get(k) ?? { type: t, projectId: r.s.projectId, count: 0, lastAt: 0 };
    e.count += 1;
    e.lastAt = Math.max(e.lastAt, r.s.startedAt);
    risky.set(k, e);
  }
  const i9 = withFindings(input, [...risky.values()].sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
    .map((e) => ({ item: { label: input.text.risky[e.type], detail: null, values: { count: e.count } }, key: `i9:${e.projectId}:${e.type}`, evidenceAt: e.lastAt })));
  if (rows.length === 0) out.push(waitingOrEmpty(input, 'i9', p.id));
  else { const a = blank('i9', p.id, i9.length > 0 ? 'ready' : 'no-finding'); a.items = i9; out.push(a); }

  return out;
}

export function buildAnalyses(input: CatalogInput): AiAnalysis[] {
  const out: AiAnalysis[] = [];
  const p7 = input.periods.find((p) => p.id === '7d');

  // I1 · Leitura da semana (sempre 7 dias)
  if (!p7 || p7.calls < 20) out.push(blank('i1', '7d', 'not-enough-data'));
  else if (!input.week) out.push(blank('i1', '7d', 'pending'));
  else { const a = blank('i1', '7d', 'ready'); a.headline = input.week.highlight; a.body = input.week.reading; a.generatedAt = input.week.generatedAt; out.push(a); }

  for (const p of input.periods) out.push(...periodAnalyses(input, p));

  // I6 · O que ficou pela metade (14 dias)
  const rows14 = labeledIn(input, input.now - 14 * DAY, input.now, '30d');
  const unf = withFindings(input, rows14.filter((r) => r.l.unfinished !== null)
    .map((r) => ({ item: { label: r.l.unfinished as string, detail: r.l.topic, values: {} }, key: `i6:${r.s.sessionId}`, evidenceAt: r.s.startedAt }))).slice(0, 5);
  if (rows14.length === 0) out.push(waitingOrEmpty(input, 'i6', '14d'));
  else { const a = blank('i6', '14d', unf.length > 0 ? 'ready' : 'no-finding'); a.items = unf; out.push(a); }

  // I8 · Regras que você repete (30 dias): grupo em 2 conversas ou mais
  if (input.ruleGroups === null) out.push(waitingOrEmpty(input, 'i8', '30d'));
  else {
    const groups = input.ruleGroups.filter((g) => new Set(g.sessionIds).size >= 2);
    const items = withFindings(input, groups.map((g) => ({ item: { label: g.text, detail: null, values: { sessions: new Set(g.sessionIds).size } }, key: rulesGroupKey(g.text), evidenceAt: g.lastStartedAt })));
    const a = blank('i8', '30d', items.length > 0 ? 'ready' : 'no-finding');
    a.items = items;
    if (items.length > 0) a.copyText = `${input.text.rulesCopy} ${items.map((i) => i.label).join('; ')}`;
    out.push(a);
  }

  // I10 · O que o Claude diz, em português
  if (!input.translateOn) out.push(blank('i10', null, 'off'));
  else if (input.translations === null) out.push(blank('i10', null, 'not-enough-data'));
  else if (input.translations.length === 0) out.push(blank('i10', null, 'pending'));
  else { const a = blank('i10', null, 'ready'); a.items = input.translations.slice(0, 10).map((t) => ({ code: null, label: t.text, detail: null, values: {}, returned: false })); out.push(a); }

  // Tipo desligado: não aparece, sem itens.
  return out.map((a) => (input.disabled.has(a.id) ? blank(a.id, a.period, 'off') : a));
}

/** Códigos curtos H1, H2… na ordem em que os achados aparecem; a chave fica no pacote. */
export function assignCodes(analyses: AiAnalysis[]): Record<string, string> {
  const codes: Record<string, string> = {};
  const byKey = new Map<string, string>();
  let n = 0;
  for (const a of analyses) for (const it of a.items) {
    if (it.code === null) continue;
    const key = it.code;
    let code = byKey.get(key);
    if (!code) { n += 1; code = `H${n}`; byKey.set(key, code); codes[code] = key; }
    it.code = code;
  }
  return codes;
}
