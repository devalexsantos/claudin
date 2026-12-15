// Notas dos três pilares (docs/05, seção 2) e frases de cada pilar (seção 3.1). Pura e determinística.
// Nenhum número vem da IA. A nota diz o que aconteceu, nunca por quê.
import type { SpendMetrics } from '../metrics/spend';
import type { SpendDetails } from '../metrics/spend-details';
import type { PerformanceInsights, PerformanceMetrics } from '../metrics/performance';
import type { HighImpactKind, SafetyInsights, SafetyMetrics } from '../metrics/safety';
import { UNATTENDED_MODES } from '../metrics/safety';
import type { ProjectReport } from '../metrics/projects';
import { THRESHOLDS } from './thresholds';
import type { Billing } from '../metrics/billing';
import type { PlanWindow } from '../model/claude-own';
import { localHourStamp } from '../metrics/billing';

export type Pillar = 'spend' | 'performance' | 'safety';
export type Rating = 'green' | 'yellow' | 'red' | 'unrated';
export const PILLARS: readonly Pillar[] = ['spend', 'performance', 'safety'];

export type Values = Record<string, number | string>;

export interface Headline { id: string; values: Values }

export interface RatingResult {
  rating: Rating;
  /** Até duas frases (id do catálogo e os números que entram nela), em ordem de prioridade. */
  headlines: Headline[];
  /** Achados da régua que dispararam, para auditoria e para as ações. */
  findings: string[];
}

/** Tudo que a régua lê de um escopo (período inteiro ou um projeto). */
export interface RatingInput {
  calls: number;
  spend: SpendMetrics & SpendDetails;
  performance: PerformanceMetrics;
  perfInsights: Pick<PerformanceInsights, 'publishes'>;
  safety: SafetyMetrics;
  safetyInsights: SafetyInsights;
  projects: readonly ProjectReport[];
  /** Forma de pagar (D34). Ausente: pagamento pelo uso, como antes. */
  billing?: Billing;
  /** Limite da semana lido nesta execução, só no escopo de tudo. Com ele, a régua de quem tem plano usa a projeção. */
  planWeek?: PlanWindow | null;
  /** Para escrever a hora em que o limite volta a zero no fuso da pessoa. */
  utcOffsetMinutes?: number;
}

const T = THRESHOLDS;
const round = (n: number) => Math.round(n);
const usd = (n: number) => Math.round(n * 100) / 100;

/** "Espera e verificação": tempo de ferramenta em `wait` e `test-build`, por dia ativo. */
export function waitingPerActiveDay(p: PerformanceMetrics, activeDays: number): number | null {
  if (activeDays <= 0 || p.split === null) return null;
  const m = p.toolMinutesByActivity.filter((x) => x.activity === 'wait' || x.activity === 'test-build').reduce((a, x) => a + x.minutes, 0);
  return Math.round((10 * m) / activeDays) / 10;
}

export function activeDaysOf(s: SpendMetrics): number {
  return s.byDay.filter((d) => d.calls > 0).length;
}

// ---------- Gasto ----------

export function rateSpend(i: Pick<RatingInput, 'calls' | 'spend' | 'billing' | 'planWeek' | 'utcOffsetMinutes'>): RatingResult {
  const s = i.spend;
  const total = s.costUsd.total;
  const perDay = s.costUsd.perActiveDay;
  if (total === null || perDay === null) return { rating: 'unrated', headlines: [{ id: total === null ? 'spend.unrated-prices' : 'spend.unrated-few', values: {} }], findings: [] };
  if (i.calls < T.minCalls) return { rating: 'unrated', headlines: [{ id: 'spend.unrated-few', values: {} }], findings: [] };
  const found = spendFindings(s);
  if (i.billing?.kind === 'plan') return ratePlanSpend(s, found, i.planWeek ?? null, i.utcOffsetMinutes ?? 0);
  const findings = found.map((h) => h.id.slice('spend.'.length));
  const rating: Rating = perDay > T.spend.redPerActiveDay ? 'red' : perDay >= T.spend.yellowPerActiveDay || findings.length > 0 ? 'yellow' : 'green';
  if (perDay >= T.spend.yellowPerActiveDay) findings.push('high-daily');
  // D36: a régua de quem paga pelo uso segue em dólar por dia de trabalho (docs/05, seção 2.1), mas a frase é em tokens.
  const days = activeDaysOf(s);
  const first: Headline = { id: 'spend.period-tokens', values: { tokens: s.tokens.total, days: s.byDay.length, tokensPerDay: days > 0 ? Math.round(s.tokens.total / days) : 0 } };
  const second = found[0] ?? (rating === 'green' ? { id: 'spend.default', values: {} } : null);
  return { rating, headlines: second ? [first, second] : [first], findings };
}

/**
 * Quem tem plano (D34; docs/05, seção 2.1): o dólar por dia não entra. Vermelho e amarelo pela projeção da semana,
 * só com o limite lido nesta execução; sem ele, só os achados. A primeira frase é o limite ou, sem ele, os tokens.
 */
function ratePlanSpend(s: RatingInput['spend'], found: Headline[], week: PlanWindow | null, offset: number): RatingResult {
  const findings = found.map((h) => h.id.slice('spend.'.length));
  const pace = week === null ? null : Math.max(week.usedPct, week.projectedPct ?? 0);
  const paceHit = pace !== null && pace >= T.spend.planYellowPct;
  if (paceHit) findings.unshift('plan-pace');
  const rating: Rating = pace !== null && pace >= T.spend.planRedPct ? 'red' : paceHit || findings.length > 0 ? 'yellow' : 'green';
  const days = activeDaysOf(s);
  const first: Headline = week !== null
    ? { id: week.resetsAt ? 'spend.plan-week' : 'spend.plan-week-noreset', values: { pct: round(week.usedPct), ...(week.resetsAt ? { when: localHourStamp(week.resetsAt, offset) } : {}) } }
    : { id: 'spend.period-tokens', values: { tokens: s.tokens.total, days: s.byDay.length, tokensPerDay: days > 0 ? Math.round(s.tokens.total / days) : 0 } };
  const paceLine: Headline | null = paceHit && week?.projectedPct != null && week.projectedPct > week.usedPct ? { id: 'spend.plan-pace', values: { pct: round(week.projectedPct) } } : null;
  const second = paceLine ?? found[0] ?? (rating === 'green' ? { id: 'spend.default', values: {} } : null);
  return { rating, headlines: second ? [first, second] : [first], findings };
}

function spendFindings(s: RatingInput['spend']): Headline[] {
  const found: Headline[] = [];
  if ((s.above150k.costPct ?? 0) >= T.spend.longContextsCostPct) found.push({ id: 'spend.long-contexts', values: { pct: round(s.above150k.costPct ?? 0) } });
  if ((s.coldResumes.extraCostPct ?? 0) >= T.spend.coldResumesExtraPct) found.push({ id: 'spend.cold-resumes', values: { pct: round(s.coldResumes.extraCostPct ?? 0) } });
  if ((s.baseContext.medianTokens ?? 0) >= T.spend.heavyBaseMedianTokens && s.baseContext.sessions >= T.spend.heavyBaseMinSessions) found.push({ id: 'spend.heavy-base', values: { tokens: round(s.baseContext.medianTokens ?? 0) } });
  if ((s.subagentShare.costPct ?? 0) >= T.spend.subagentsCostPct) found.push({ id: 'spend.subagents', values: { pct: round(s.subagentShare.costPct ?? 0) } });
  return found;
}

// ---------- Ritmo ----------

export function ratePerformance(i: Pick<RatingInput, 'spend' | 'performance' | 'perfInsights'>): RatingResult {
  const p = i.performance;
  const days = activeDaysOf(i.spend);
  const waiting = waitingPerActiveDay(p, days);
  const fewEvents = p.deliveries < T.performance.minDeliveries && i.perfInsights.publishes.events < T.performance.minPublishes;
  if (fewEvents || p.split === null) {
    const fact: Headline[] = p.multiDaySessions > 0 ? [{ id: 'performance.multi-day', values: { sessions: p.multiDaySessions, tokens: round(p.maxContextTokens) } }] : [];
    return { rating: 'unrated', headlines: [{ id: 'performance.unrated', values: {} }, ...fact], findings: [] };
  }
  const found: { h: Headline; color: Rating }[] = [];
  const rework = p.reworkPct;
  if (rework !== null && rework >= T.performance.reworkYellowPct) found.push({ h: { id: 'performance.rework', values: { pct: round(rework) } }, color: rework >= T.performance.reworkRedPct ? 'red' : 'yellow' });
  if (waiting !== null && waiting >= T.performance.waitingYellowMinutes) found.push({ h: { id: 'performance.waiting', values: { min: round(waiting) } }, color: waiting > T.performance.waitingRedMinutes ? 'red' : 'yellow' });
  if (p.publishesWithoutCheckPct !== null && p.publishesWithoutCheckPct >= T.performance.noCheckYellowPct) found.push({ h: { id: 'performance.no-check', values: { pct: round(p.publishesWithoutCheckPct) } }, color: 'yellow' });
  const rating: Rating = found.some((f) => f.color === 'red') ? 'red' : found.length > 0 ? 'yellow' : 'green';
  const ordered = [...found.filter((f) => f.color === 'red'), ...found.filter((f) => f.color !== 'red')];
  const headlines = ordered.length > 0 ? ordered.slice(0, 2).map((f) => f.h) : [{ id: 'performance.default', values: {} }];
  return { rating, headlines, findings: found.map((f) => f.h.id.slice('performance.'.length)) };
}

// ---------- Segurança ----------

/** Ordem da tabela do docs/05, seção 2.3: os vermelhos primeiro. */
export const SAFETY_ORDER: readonly string[] = [
  'bypass-mode', 'remote-change-unconfirmed', 'secret-in-repo', 'no-guards', 'broad-rules', 'publish-unattended',
  'database-change-unattended', 'ai-edits-own-rules', 'overlapping-publishes', 'extensions-see-tools', 'env-in-git',
  'secret-in-history', 'destructive-unattended', 'data-sent',
];

/** Achados da configuração geral: valem para todos os projetos (N7). */
export const GENERAL_SAFETY_FINDINGS: readonly string[] = ['bypass-mode', 'no-guards', 'broad-rules', 'extensions-see-tools'];

/** Tipos de N12 que contam em `ai-edits-own-rules`, em ordem de nome na frase. */
const OWN_RULE_KINDS = ['env', 'deploy-script', 'ci-pipeline', 'ai-permissions', 'ai-hooks'] as const;

function hiOf(si: SafetyInsights, kind: HighImpactKind) {
  return si.highImpact.byKind.find((k) => k.kind === kind) ?? { count: 0, inUnattendedMode: 0, coveredByAskRule: 0, unattendedUnguarded: 0 };
}

/** Lista de achados de segurança, na ordem da tabela (vermelhos primeiro). */
export function safetyFindings(i: Pick<RatingInput, 'safety' | 'safetyInsights' | 'projects' | 'perfInsights'>): { id: string; color: 'red' | 'yellow'; values: Values }[] {
  const s = i.safety;
  const si = i.safetyInsights;
  const out: { id: string; color: 'red' | 'yellow'; values: Values }[] = [];
  const add = (id: string, color: 'red' | 'yellow', n: number, values: Values = { count: n }) => { if (n > 0) out.push({ id, color, values }); };
  const bypass = s.permissionModes['bypassPermissions'] ?? 0;
  add('bypass-mode', 'red', bypass, { sessions: bypass });
  add('remote-change-unconfirmed', 'red', hiOf(si, 'remote-change').unattendedUnguarded);
  add('secret-in-repo', 'red', i.projects.reduce((a, p) => a + (p.secrets?.likely ?? 0), 0));
  const unattended = Object.entries(s.permissionModes).filter(([m]) => UNATTENDED_MODES.has(m)).reduce((a, [, n]) => a + n, 0);
  add('no-guards', 'yellow', unattended > 0 && s.guards === 0 ? 1 : 0, {});
  add('broad-rules', 'yellow', s.rules.broadRules);
  add('publish-unattended', 'yellow', hiOf(si, 'publish').unattendedUnguarded);
  add('database-change-unattended', 'yellow', hiOf(si, 'database-change').unattendedUnguarded);
  const own = OWN_RULE_KINDS.map((k) => ({ k, n: si.sensitiveFiles.byKind.find((x) => x.kind === k)?.edits ?? 0 }));
  const ownTotal = own.reduce((a, x) => a + x.n, 0);
  const top = [...own].sort((a, b) => b.n - a.n)[0];
  add('ai-edits-own-rules', 'yellow', ownTotal, { count: ownTotal, kind: top ? top.k : 'env' });
  add('overlapping-publishes', 'yellow', i.perfInsights.publishes.overlapping);
  add('extensions-see-tools', 'yellow', s.thirdPartyExtensions.seeingToolData);
  add('env-in-git', 'yellow', i.projects.reduce((a, p) => a + p.envFiles.tracked.length, 0));
  add('secret-in-history', 'yellow', s.historySecrets.likely);
  add('destructive-unattended', 'yellow', hiOf(si, 'destructive').inUnattendedMode);
  add('data-sent', 'yellow', s.dataSendingRequests);
  return out;
}

/** Frase de um achado. `ai-edits-own-rules` muda conforme o tipo que mais apareceu (docs/05, seção 3.1). */
function safetyHeadline(f: { id: string; values: Values }): Headline {
  if (f.id !== 'ai-edits-own-rules') return { id: `safety.${f.id}`, values: f.values };
  const kind = String(f.values['kind']);
  const variant = kind === 'env' ? 'env' : kind === 'deploy-script' || kind === 'ci-pipeline' ? 'publishing' : 'permissions';
  return { id: `safety.ai-edits-own-rules.${variant}`, values: { count: f.values['count'] ?? 0 } };
}

export function rateSafety(i: Pick<RatingInput, 'safety' | 'safetyInsights' | 'projects' | 'perfInsights'>): RatingResult {
  if (i.safety.configFiles === 0 && i.projects.length === 0) return { rating: 'unrated', headlines: [{ id: 'safety.unrated', values: {} }], findings: [] };
  const found = safetyFindings(i);
  const rating: Rating = found.some((f) => f.color === 'red') ? 'red' : found.length > 0 ? 'yellow' : 'green';
  const headlines = found.length > 0 ? found.slice(0, 2).map(safetyHeadline) : [{ id: 'safety.default', values: {} }];
  return { rating, headlines, findings: found.map((f) => f.id) };
}

export function ratingsOf(i: RatingInput): Record<Pillar, RatingResult> {
  return { spend: rateSpend(i), performance: ratePerformance(i), safety: rateSafety(i) };
}

/** N7: segurança do projeto = achados do projeto + achados gerais da configuração. */
export function projectSafety(project: RatingInput, general: RatingInput): RatingResult {
  const own = safetyFindings(project).filter((f) => !GENERAL_SAFETY_FINDINGS.includes(f.id));
  const shared = safetyFindings(general).filter((f) => GENERAL_SAFETY_FINDINGS.includes(f.id));
  const all = [...own, ...shared].sort((a, b) => SAFETY_ORDER.indexOf(a.id) - SAFETY_ORDER.indexOf(b.id));
  const rating: Rating = all.some((f) => f.color === 'red') ? 'red' : all.length > 0 ? 'yellow' : 'green';
  const headlines = all.length > 0 ? all.slice(0, 2).map(safetyHeadline) : [{ id: 'safety.default', values: {} }];
  return { rating, headlines, findings: all.map((f) => f.id) };
}
