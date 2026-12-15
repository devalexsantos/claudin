// Gasto, parte 2 (docs/04, seção 1): G5 peso de partida, G6 releitura depois de pausa, G7 custo por atividade, A1.
import type { Activity, ModelCall, Session } from '../model/types';
import { appliedPrices, callCost } from '../pricing/cost';
import { ACTIVITY_ORDER } from '../classify/tables';
import { pct, totalTokens } from './spend';

export interface BaseContext { sessions: number; medianTokens: number | null; maxTokens: number | null }

export interface ColdResumes {
  count: number;
  extraCostUsd: number | null;
  extraCostPct: number | null;
  byCause: { afterPause: number; afterCompaction: number; other: number };
}

export interface ActivityShare { activity: Activity; calls: number; tokensPct: number; costPct: number | null }

/** A2: parte do gasto por extensão. `name` é o nome do servidor, da skill ou do tipo de agente, nunca caminho. */
export interface ExtensionShare { kind: 'mcp-server' | 'skill' | 'plugin' | 'subagent-type'; name: string; calls: number; tokensPct: number; costPct: number | null }

export interface WhereItWent { rereadAfterPausePct: number; helpersPct: number; longConversationsPct: number; restPct: number }

export interface SpendDetails {
  baseContext: BaseContext;
  coldResumes: ColdResumes;
  byActivity: ActivityShare[];
  whereItWent: WhereItWent | null;
  /** A2: as cinco extensões que mais pesam; vazio quando nenhuma chamada passou por extensão. */
  extensions: ExtensionShare[];
}

/** Mínimo de conversas para G5 e N15. */
export const MIN_BASE_SESSIONS = 3;
const PAUSE_MS = 5 * 60_000;
const COLD_MIN_CONTEXT = 50_000;

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? (v[mid] as number) : ((v[mid - 1] as number) + (v[mid] as number)) / 2;
}

/** G5: contexto da primeira chamada da conversa principal, para conversas iniciadas no período. */
export function baseContextOf(sessions: readonly Session[]): { values: Map<string, number>; summary: BaseContext } {
  const values = new Map<string, number>();
  for (const s of sessions) {
    if (!s.startedInWindow || !s.firstMainCallId) continue;
    const first = s.calls.find((c) => c.callId === s.firstMainCallId);
    if (first) values.set(s.id, first.contextTokens);
  }
  const list = [...values.values()];
  const enough = list.length >= MIN_BASE_SESSIONS;
  return {
    values,
    summary: { sessions: list.length, medianTokens: enough ? median(list) : null, maxTokens: enough ? Math.max(...list) : null },
  };
}

export interface ColdResume { call: ModelCall; extraCostUsd: number | null; cause: 'afterPause' | 'afterCompaction' | 'other'; gapMs: number }

/** G6: releituras da conversa principal (fora a primeira chamada), com custo a mais e causa. */
export function coldResumesOf(sessions: readonly Session[]): ColdResume[] {
  const out: ColdResume[] = [];
  for (const s of sessions) {
    let prevAt = s.priorMainCallAt;
    for (const c of s.calls) {
      if (c.isSubagent) continue;
      const prev = prevAt;
      prevAt = c.at;
      if (c.callId === s.firstMainCallId || prev === null) continue;
      const written = c.tokens.cacheWrite5m + c.tokens.cacheWrite1h;
      if (c.contextTokens <= COLD_MIN_CONTEXT || written <= 0.5 * c.contextTokens) continue;
      const p = appliedPrices(c);
      const extra = p ? (c.tokens.cacheWrite5m * (p.cacheWrite5m - p.cacheRead) + c.tokens.cacheWrite1h * (p.cacheWrite1h - p.cacheRead)) / 1e6 : null;
      const compacted = s.compactionTimes.some((t) => t > prev && t <= c.at);
      const gap = c.at - prev;
      out.push({ call: c, extraCostUsd: extra, cause: compacted ? 'afterCompaction' : gap >= PAUSE_MS ? 'afterPause' : 'other', gapMs: gap });
    }
  }
  return out;
}

/** Atividades de uma chamada: a de cada ferramenta pedida; sem ferramenta, `conversation`. */
export function activitiesOf(c: ModelCall): Activity[] {
  return c.toolUses.length === 0 ? ['conversation'] : c.toolUses.map((t) => t.activity);
}

export function spendDetails(sessions: readonly Session[], priced: boolean): SpendDetails {
  const calls = sessions.flatMap((s) => s.calls);
  let totalCost = 0;
  let totalTok = 0;
  const costOf = new Map<ModelCall, number>();
  for (const c of calls) {
    const v = callCost(c)?.total ?? 0;
    costOf.set(c, v);
    totalCost += v;
    totalTok += totalTokens(c.tokens);
  }

  // G7
  const acts = new Map<Activity, { calls: number; tokens: number; cost: number }>();
  for (const c of calls) {
    const list = activitiesOf(c);
    const share = 1 / list.length;
    const seen = new Set<Activity>();
    for (const a of list) {
      const e = acts.get(a) ?? { calls: 0, tokens: 0, cost: 0 };
      if (!seen.has(a)) e.calls += 1;
      seen.add(a);
      e.tokens += totalTokens(c.tokens) * share;
      e.cost += (costOf.get(c) ?? 0) * share;
      acts.set(a, e);
    }
  }
  const byActivity = ACTIVITY_ORDER.filter((a) => acts.has(a))
    .map((a) => {
      const e = acts.get(a) as { calls: number; tokens: number; cost: number };
      return { activity: a, calls: e.calls, tokensPct: pct(e.tokens, totalTok), costPct: priced ? pct(e.cost, totalCost) : null };
    })
    .sort((x, y) => (y.costPct ?? y.tokensPct) - (x.costPct ?? x.tokensPct));

  // A2 (docs/04, seção 5): chamada atribuída (skill, servidor, tipo de agente) vai inteira para ela; sem
  // atribuição, a parte de cada ferramenta de servidor de extensão, dividida como em G7.
  const ext = new Map<string, { kind: ExtensionShare['kind']; name: string; calls: number; tokens: number; cost: number }>();
  const addExt = (kind: ExtensionShare['kind'], name: string, share: number, c: ModelCall) => {
    const key = `${kind}:${name}`;
    const e = ext.get(key) ?? { kind, name, calls: 0, tokens: 0, cost: 0 };
    e.calls += 1;
    e.tokens += totalTokens(c.tokens) * share;
    e.cost += (costOf.get(c) ?? 0) * share;
    ext.set(key, e);
  };
  for (const c of calls) {
    if (c.attributedTo) { addExt(c.attributedTo.kind, c.attributedTo.name, 1, c); continue; }
    const tools = c.toolUses.length;
    if (tools === 0) continue;
    const servers = new Map<string, number>();
    for (const t of c.toolUses) if (t.name.startsWith('mcp__')) servers.set(t.name.slice(5), (servers.get(t.name.slice(5)) ?? 0) + 1);
    for (const [name, n] of servers) addExt('mcp-server', name, n / tools, c);
  }
  const extensions = [...ext.values()]
    .map((e) => ({ kind: e.kind, name: e.name, calls: e.calls, tokensPct: pct(e.tokens, totalTok), costPct: priced ? pct(e.cost, totalCost) : null }))
    .sort((x, y) => (y.costPct ?? y.tokensPct) - (x.costPct ?? x.tokensPct) || (x.name < y.name ? -1 : 1))
    .slice(0, 5);

  // G6
  const cold = coldResumesOf(sessions);
  const coldExtra = cold.reduce((sum, r) => sum + (r.extraCostUsd ?? 0), 0);
  const byCause = { afterPause: 0, afterCompaction: 0, other: 0 };
  for (const r of cold) byCause[r.cause] += 1;

  // A1: cada chamada numa fatia, na ordem; da releitura só entra o que custou a mais.
  let whereItWent: WhereItWent | null = null;
  if (priced && totalCost > 0) {
    const extraByCall = new Map<ModelCall, number>();
    for (const r of cold) extraByCall.set(r.call, r.extraCostUsd ?? 0);
    let reread = 0;
    let helpers = 0;
    let long = 0;
    for (const c of calls) {
      const cost = costOf.get(c) ?? 0;
      const extra = extraByCall.get(c) ?? 0;
      reread += extra;
      if (c.isSubagent) helpers += cost;
      else if (c.contextTokens > 150_000) long += cost - extra;
    }
    const a = pct(reread, totalCost);
    const b = pct(helpers, totalCost);
    const l = pct(long, totalCost);
    whereItWent = { rereadAfterPausePct: a, helpersPct: b, longConversationsPct: l, restPct: Math.round((100 - a - b - l) * 10) / 10 };
  }

  return {
    baseContext: baseContextOf(sessions).summary,
    coldResumes: {
      count: cold.length,
      extraCostUsd: priced ? coldExtra : null,
      extraCostPct: priced ? pct(coldExtra, totalCost) : null,
      byCause,
    },
    byActivity,
    whereItWent,
    extensions,
  };
}
