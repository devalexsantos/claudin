// Stage 2: the ten analyses built for each report (docs/12, section 6). I2 to I7 and I9 are sums of labels,
// with no call. I1, I8 and I10 get what the calls returned. All the numbers come from the program.
import { COPY_TEXT_MAX } from '../privacy/output-guard';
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
  /** Conversations still waiting for a label (to say "pending" instead of "no data"). */
  pendingLabels: number;
  disabled: ReadonlySet<AiAnalysisId>;
  hidden: readonly HiddenEntry[];
  week: WeekResult | null;
  ruleGroups: readonly RuleGroup[] | null;
  /** null: no /insights texts; []: nothing translated yet. */
  translations: readonly Translation[] | null;
  /** I10 only translates when the language is pt-BR (docs/14). */
  translateOn: boolean;
  /** Repeated requests and rules per conversation shown (D39): a label made with more is cut to it. */
  perConversation: number;
  /** Fixed labels from the message catalog: kind of work, risky request and copy texts. */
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
    const per = input.perConversation;
    const cut = l.repeated.length > per || l.standingRules.length > per ? { ...l, repeated: l.repeated.slice(0, per), standingRules: l.standingRules.slice(0, per) } : l;
    out.push({ s, l: cut, cost: periodKey === null ? 0 : s.costByPeriod[periodKey] ?? 0 });
  }
  return out.sort((a, b) => b.cost - a.cost || b.s.lastAt - a.s.lastAt || a.s.sessionId.localeCompare(b.s.sessionId));
}

function waitingOrEmpty(input: CatalogInput, id: AiAnalysisId, period: AiAnalysis['period']): AiAnalysis {
  return blank(id, period, input.pendingLabels > 0 ? 'pending' : 'not-enough-data');
}

/** Encodes the items that can be hidden; removes the hidden ones; marks those that came back. */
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

  // I2 · Cost by topic
  if (rows.length < MIN_LABELED.i2) out.push(waitingOrEmpty(input, 'i2', p.id));
  else {
    const a = blank('i2', p.id, 'ready');
    a.items = byGroup(rows, (r) => topicKey(r.l.topic), (r) => r.l.topic)
      .map((g) => ({ code: null, label: g.label, detail: null, values: { usd: r2(g.cost), pct: pct(g.cost, total), sessions: g.sessions }, returned: false }));
    a.values = { sessions: rows.length };
    out.push(a);
  }

  // I3 · Kind of work
  if (rows.length < MIN_LABELED.i3) out.push(waitingOrEmpty(input, 'i3', p.id));
  else {
    const a = blank('i3', p.id, 'ready');
    a.items = byGroup(rows, (r) => r.l.workType, (r) => input.text.work[r.l.workType])
      .map((g) => ({ code: null, label: g.label, detail: null, values: { usd: r2(g.cost), pct: pct(g.cost, total), sessions: g.sessions }, returned: false }));
    out.push(a);
  }

  // I4 · Repeated requests (from the most expensive conversations)
  const rep = rows.flatMap((r) => r.l.repeated.map((x, pos) => ({ item: { label: x.gist, detail: r.l.topic, values: { times: x.times } }, key: `i4:${r.s.sessionId}:${pos}`, evidenceAt: r.s.startedAt })));
  // D39: every finding, the most repeated first (ties: the most expensive conversation first, as `rows` comes).
  const i4 = withFindings(input, [...rep].sort((a, b) => Number(b.item.values['times']) - Number(a.item.values['times'])));
  if (rep.length === 0) out.push(rows.length === 0 ? waitingOrEmpty(input, 'i4', p.id) : blank('i4', p.id, 'no-finding'));
  else { const a = blank('i4', p.id, i4.length > 0 ? 'ready' : 'no-finding'); a.items = i4; a.values = { cases: rep.length }; out.push(a); }

  // I5 · "That is not it", by topic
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
    a.items = [...acc.values()].sort((x, y) => y.count - x.count || x.label.localeCompare(y.label))
      .map((e) => ({ code: null, label: e.label, detail: null, values: { count: e.count, sessions: e.sessions }, returned: false }));
    a.values = { count: corr.reduce((s, r) => s + r.l.corrections, 0), sessions: rows.length };
    out.push(a);
  }

  // I7 · Way of asking: up to 3 examples from the most expensive conversations; share of vague requests
  const vague = rows.reduce((s, r) => s + r.l.vague, 0);
  const prompts = rows.reduce((s, r) => s + r.s.prompts, 0);
  const ex = rows.filter((r) => r.l.example !== null).map((r) => ({
    item: { label: (r.l.example as NonNullable<ConversationLabel['example']>).original, detail: (r.l.example as NonNullable<ConversationLabel['example']>).better, values: { why: (r.l.example as NonNullable<ConversationLabel['example']>).why } },
    key: `i7:${r.s.sessionId}`, evidenceAt: r.s.startedAt,
  }));
  const i7 = withFindings(input, ex);
  if (rows.length === 0) out.push(waitingOrEmpty(input, 'i7', p.id));
  else { const a = blank('i7', p.id, i7.length > 0 ? 'ready' : 'no-finding'); a.items = i7; a.values = { vaguePct: pct(vague, prompts), vague }; out.push(a); }

  // I9 · Risky requests, by kind and project
  const risky = new Map<string, { type: RiskyAsk; projectId: string; count: number; lastAt: number }>();
  for (const r of rows) for (const t of r.l.riskyAsks) {
    const k = `${r.s.projectId}:${t}`;
    const e = risky.get(k) ?? { type: t, projectId: r.s.projectId, count: 0, lastAt: 0 };
    e.count += 1;
    e.lastAt = Math.max(e.lastAt, r.s.startedAt);
    risky.set(k, e);
  }
  const i9 = withFindings(input, [...risky.values()].sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
    .map((e) => ({ item: { label: input.text.risky[e.type], detail: null, values: { count: e.count, project: e.projectId } }, key: `i9:${e.projectId}:${e.type}`, evidenceAt: e.lastAt })));
  if (rows.length === 0) out.push(waitingOrEmpty(input, 'i9', p.id));
  else { const a = blank('i9', p.id, i9.length > 0 ? 'ready' : 'no-finding'); a.items = i9; out.push(a); }

  return out;
}

export function buildAnalyses(input: CatalogInput): AiAnalysis[] {
  const out: AiAnalysis[] = [];
  const p7 = input.periods.find((p) => p.id === '7d');

  // I1 · Reading of the week (always 7 days)
  if (!p7 || p7.calls < 20) out.push(blank('i1', '7d', 'not-enough-data'));
  else if (!input.week) out.push(blank('i1', '7d', 'pending'));
  else { const a = blank('i1', '7d', 'ready'); a.headline = input.week.highlight; a.body = input.week.reading; a.generatedAt = input.week.generatedAt; out.push(a); }

  for (const p of input.periods) out.push(...periodAnalyses(input, p));

  // I6 · What was left half-done (14 days)
  const rows14 = labeledIn(input, input.now - 14 * DAY, input.now, '30d');
  const unf = withFindings(input, rows14.filter((r) => r.l.unfinished !== null)
    .map((r) => ({ item: { label: r.l.unfinished as string, detail: r.l.topic, values: {} }, key: `i6:${r.s.sessionId}`, evidenceAt: r.s.startedAt }))
    .sort((a, b) => b.evidenceAt - a.evidenceAt));
  if (rows14.length === 0) out.push(waitingOrEmpty(input, 'i6', '14d'));
  else { const a = blank('i6', '14d', unf.length > 0 ? 'ready' : 'no-finding'); a.items = unf; out.push(a); }

  // I8 · Rules you repeat (30 days): a group in 2 conversations or more
  if (input.ruleGroups === null) out.push(waitingOrEmpty(input, 'i8', '30d'));
  else {
    const groups = input.ruleGroups.filter((g) => new Set(g.sessionIds).size >= 2);
    const items = withFindings(input, groups.map((g) => ({ item: { label: g.text, detail: null, values: { sessions: new Set(g.sessionIds).size } }, key: rulesGroupKey(g.text), evidenceAt: g.lastStartedAt })));
    const a = blank('i8', '30d', items.length > 0 ? 'ready' : 'no-finding');
    a.items = items;
    if (items.length > 0) {
      // As many rules as fit under the output limit (about 25 at their longest): the block never leaves for it.
      let text = `${input.text.rulesCopy} ${items[0]!.label}`;
      for (const i of items.slice(1)) if (text.length + 2 + i.label.length <= COPY_TEXT_MAX) text += `; ${i.label}`;
      a.copyText = text;
    }
    out.push(a);
  }

  // I10 · What Claude says, in Portuguese
  if (!input.translateOn) out.push(blank('i10', null, 'off'));
  else if (input.translations === null) out.push(blank('i10', null, 'not-enough-data'));
  else if (input.translations.length === 0) out.push(blank('i10', null, 'pending'));
  else { const a = blank('i10', null, 'ready'); a.items = input.translations.map((t) => ({ code: null, label: t.text, detail: null, values: {}, returned: false })); out.push(a); }

  // Kind turned off: does not show up, no items.
  return out.map((a) => (input.disabled.has(a.id) ? blank(a.id, a.period, 'off') : a));
}

/** Short codes H1, H2… in the order the findings appear; the key stays in the bundle. */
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
