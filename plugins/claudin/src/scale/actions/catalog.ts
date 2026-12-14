// As 17 ações (docs/05, seção 5.2). O ClaudIn não aplica nenhuma: mostra o passo a passo e quem executa é a pessoa.
// O texto dos cinco blocos mora no catálogo de mensagens (`action.<id>.*`); aqui ficam a regra e os números.
import type { SpendMetrics } from '../../metrics/spend';
import type { SpendDetails } from '../../metrics/spend-details';
import type { SpendInsights } from '../../metrics/insights';
import type { PerformanceInsights, PerformanceMetrics } from '../../metrics/performance';
import type { SafetyInsights, SafetyMetrics } from '../../metrics/safety';
import type { ProjectReport } from '../../metrics/projects';
import type { Pillar, Rating, Values } from '../ratings';
import { activeDaysOf, waitingPerActiveDay } from '../ratings';
import { THRESHOLDS } from '../thresholds';

export type ActionRisk = 'low' | 'medium' | 'assisted';

/** Indicador do registro diário usado no antes e depois (docs/05, seção 6). */
export type IndicatorId =
  | 'long-context-cost-pct' | 'starting-weight' | 'reread-extra-cost-pct' | 'helper-cost-pct' | 'cost-per-active-day'
  | 'publishes-without-check-pct' | 'waiting-minutes-per-active-day' | 'guards' | 'broad-rules' | 'overlapping-publishes'
  | 'bypass-sessions' | 'third-party-extensions' | 'env-files-tracked' | 'secrets-likely';

export interface ActionGain { kind: 'at-least' | 'up-to' | 'per-10k-base'; pct: number }

/** Números de ganho calculados das chamadas do período (docs/05, seção 5.3). Nulos sem preço. */
export interface GainInputs {
  /** Soma, nas chamadas acima de 150 mil, de (contexto − 150.000) × preço de leitura de cache. */
  longExcessUsd: number | null;
  /** 10.000 × preço de leitura de cache, somado em todas as chamadas. */
  tenKBaseUsd: number | null;
  /** Custo a mais das releituras depois de pausa (G6, causa `afterPause`). */
  afterPauseExtraUsd: number | null;
  /** Agentes auxiliares rodaram, na maior parte do custo, no mesmo modelo da conversa principal. */
  helpersOnMainModel: boolean;
  /** Chamadas ao modelo mais forte no período. */
  strongestCalls: number;
  /** Há regra de perguntar ou negar para `git` e para `rm` (qualquer regra do programa). */
  guarded: { git: boolean; rm: boolean };
}

export interface ActionContext {
  spend: SpendMetrics & SpendDetails;
  performance: PerformanceMetrics;
  perfInsights: Pick<PerformanceInsights, 'publishes'>;
  safety: SafetyMetrics;
  safetyInsights: SafetyInsights;
  insights: SpendInsights;
  projects: readonly ProjectReport[];
  /** Achados da régua que dispararam, de todos os pilares. */
  findings: ReadonlySet<string>;
  ratings: Record<Pillar, Rating>;
  gains: GainInputs;
}

export interface ActionDefinition {
  id: string;
  pillar: Pillar;
  scope: 'claude-code' | 'project';
  /** Ações do mesmo grupo não aparecem juntas entre as três primeiras. */
  group: string;
  risk: ActionRisk;
  /** Achados vermelhos que, se dispararam, sobem a ação para o começo. */
  redFindings: readonly string[];
  trigger(c: ActionContext): Values | null;
  gain(c: ActionContext): ActionGain | null;
  indicator: IndicatorId;
}

const A = THRESHOLDS.actions;
const r = Math.round;
const pctOf = (part: number | null, c: ActionContext): number | null => {
  const total = c.spend.costUsd.total;
  if (part === null || total === null || total <= 0) return null;
  return Math.round((1000 * part) / total) / 10;
};
const none = () => null;
const has = (c: ActionContext, ...ids: string[]) => ids.some((id) => c.findings.has(id));
const sum = (xs: readonly number[]) => xs.reduce((a, x) => a + x, 0);

export const CATALOG: readonly ActionDefinition[] = [
  {
    id: 'one-task-per-conversation', pillar: 'spend', scope: 'claude-code', group: 'long-contexts', risk: 'low', redFindings: [], indicator: 'long-context-cost-pct',
    trigger: (c) => (has(c, 'long-contexts') || (c.performance.multiDaySessions > 0 && c.spend.maxContextTokens > 150_000)
      ? { pct: r(c.spend.above150k.costPct ?? 0), sessions: c.performance.multiDaySessions, tokens: r(c.spend.maxContextTokens / 1000) } : null),
    gain: (c) => { const p = pctOf(c.gains.longExcessUsd, c); return p !== null && p > 0 ? { kind: 'at-least', pct: p } : null; },
  },
  {
    id: 'lower-autocompact', pillar: 'spend', scope: 'claude-code', group: 'long-contexts', risk: 'low', redFindings: [], indicator: 'long-context-cost-pct',
    trigger: (c) => ((c.spend.above200k.costPct ?? 0) >= A.autocompactAbove200kPct ? { pct: r(c.spend.above200k.costPct ?? 0) } : null),
    gain: none,
  },
  {
    id: 'trim-base-context', pillar: 'spend', scope: 'claude-code', group: 'base', risk: 'low', redFindings: [], indicator: 'starting-weight',
    trigger: (c) => (has(c, 'heavy-base') ? { tokens: r((c.spend.baseContext.medianTokens ?? 0) / 1000) } : null),
    gain: (c) => { const p = pctOf(c.gains.tenKBaseUsd, c); return p !== null && p > 0 ? { kind: 'per-10k-base', pct: p } : null; },
  },
  {
    id: 'compact-before-pause', pillar: 'spend', scope: 'claude-code', group: 'pauses', risk: 'low', redFindings: [], indicator: 'reread-extra-cost-pct',
    trigger: (c) => (has(c, 'cold-resumes') ? { pct: r(c.spend.coldResumes.extraCostPct ?? 0), count: c.spend.coldResumes.byCause.afterPause } : null),
    gain: (c) => { const p = pctOf(c.gains.afterPauseExtraUsd, c); return p !== null && p > 0 ? { kind: 'up-to', pct: p } : null; },
  },
  {
    id: 'cheaper-subagents', pillar: 'spend', scope: 'claude-code', group: 'subagents', risk: 'medium', redFindings: [], indicator: 'helper-cost-pct',
    trigger: (c) => (has(c, 'subagents') && c.gains.helpersOnMainModel ? { pct: r(c.spend.subagentShare.costPct ?? 0) } : null),
    gain: none,
  },
  {
    id: 'right-size-model', pillar: 'spend', scope: 'claude-code', group: 'model', risk: 'medium', redFindings: [], indicator: 'cost-per-active-day',
    trigger: (c) => {
      const small = c.insights.modelMix?.smallOnStrongestPct ?? null;
      return small !== null && small >= A.smallOnStrongestPct && c.gains.strongestCalls >= A.smallOnStrongestMinCalls ? { pct: r(small) } : null;
    },
    gain: none,
  },
  {
    id: 'check-before-publish', pillar: 'performance', scope: 'claude-code', group: 'checks', risk: 'low', redFindings: [], indicator: 'publishes-without-check-pct',
    trigger: (c) => {
      const noCheck = c.performance.publishesWithoutCheckPct;
      const rework = c.performance.reworkPct;
      const a = noCheck !== null && noCheck >= A.noCheckPct;
      const b = rework !== null && rework >= A.reworkPct;
      if (!a && !b) return null;
      return { variant: a && b ? 'both' : a ? 'no-check' : 'rework', noCheckPct: r(noCheck ?? 0), reworkPct: r(rework ?? 0) };
    },
    gain: none,
  },
  {
    id: 'run-long-commands-in-background', pillar: 'performance', scope: 'claude-code', group: 'waiting', risk: 'low', redFindings: [], indicator: 'waiting-minutes-per-active-day',
    trigger: (c) => { const w = waitingPerActiveDay(c.performance, activeDaysOf(c.spend)); return w !== null && w >= A.waitingMinutes ? { min: r(w) } : null; },
    gain: none,
  },
  {
    id: 'ask-before-push-and-delete', pillar: 'safety', scope: 'claude-code', group: 'guards', risk: 'low', redFindings: [], indicator: 'guards',
    trigger: (c) => (has(c, 'no-guards', 'broad-rules', 'publish-unattended') && !(c.gains.guarded.git && c.gains.guarded.rm) ? { guards: c.safety.guards } : null),
    gain: none,
  },
  {
    id: 'remove-broad-rules', pillar: 'safety', scope: 'claude-code', group: 'rules', risk: 'low', redFindings: [], indicator: 'broad-rules',
    trigger: (c) => {
      if (!has(c, 'broad-rules')) return null;
      // Só nomes de programa: a marca interna de programa desconhecido e o terminal inteiro ficam fora da lista.
      const programs = c.safety.rules.broad.filter((p) => p !== '(outro)' && p !== 'Bash' && p !== 'PowerShell').slice(0, 5).join(', ');
      const v: Values = programs === '' ? { variant: 'no-names', count: c.safety.rules.broadRules } : { count: c.safety.rules.broadRules, programs };
      return v;
    },
    gain: none,
  },
  {
    id: 'confirm-remote-changes', pillar: 'safety', scope: 'claude-code', group: 'guards-remote', risk: 'low', redFindings: ['remote-change-unconfirmed'], indicator: 'guards',
    trigger: (c) => {
      if (!has(c, 'remote-change-unconfirmed', 'database-change-unattended')) return null;
      const k = (kind: string) => c.safetyInsights.highImpact.byKind.find((x) => x.kind === kind)?.unattendedUnguarded ?? 0;
      return { remote: k('remote-change'), db: k('database-change') };
    },
    gain: none,
  },
  {
    id: 'protect-control-files', pillar: 'safety', scope: 'claude-code', group: 'control-files', risk: 'low', redFindings: [], indicator: 'guards',
    trigger: (c) => {
      if (!has(c, 'ai-edits-own-rules')) return null;
      const n = sum(c.safetyInsights.sensitiveFiles.byKind.filter((k) => k.kind !== 'database-migration').map((k) => k.edits));
      return { count: n };
    },
    gain: none,
  },
  {
    id: 'one-production-operation-at-a-time', pillar: 'safety', scope: 'claude-code', group: 'parallel', risk: 'low', redFindings: [], indicator: 'overlapping-publishes',
    trigger: (c) => (has(c, 'overlapping-publishes') ? { count: c.perfInsights.publishes.overlapping } : null),
    gain: none,
  },
  {
    id: 'stop-bypass-mode', pillar: 'safety', scope: 'claude-code', group: 'mode', risk: 'low', redFindings: ['bypass-mode'], indicator: 'bypass-sessions',
    trigger: (c) => (has(c, 'bypass-mode') ? { sessions: c.safety.permissionModes['bypassPermissions'] ?? 0 } : null),
    gain: none,
  },
  {
    id: 'review-extensions', pillar: 'safety', scope: 'claude-code', group: 'extensions', risk: 'low', redFindings: [], indicator: 'third-party-extensions',
    trigger: (c) => {
      const t = c.safety.thirdPartyExtensions;
      if (!has(c, 'extensions-see-tools') && t.total < A.manyExtensions) return null;
      const names = t.names.filter((n) => !n.inline).slice(0, 5).map((n) => n.name).join(', ');
      const v: Values = names === '' ? { variant: 'no-names', count: t.total, seeing: t.seeingToolData } : { count: t.total, seeing: t.seeingToolData, names };
      return v;
    },
    gain: none,
  },
  {
    id: 'env-out-of-git', pillar: 'safety', scope: 'project', group: 'env', risk: 'assisted', redFindings: [], indicator: 'env-files-tracked',
    trigger: (c) => {
      if (!has(c, 'env-in-git')) return null;
      const files = c.projects.flatMap((p) => p.envFiles.tracked);
      return { count: files.length, projects: c.projects.filter((p) => p.envFiles.tracked.length > 0).length };
    },
    gain: none,
  },
  {
    id: 'rotate-exposed-key', pillar: 'safety', scope: 'project', group: 'secrets', risk: 'assisted', redFindings: ['secret-in-repo'], indicator: 'secrets-likely',
    trigger: (c) => {
      if (!has(c, 'secret-in-repo', 'secret-in-history')) return null;
      return { inFiles: sum(c.projects.map((p) => p.secrets?.likely ?? 0)), inHistory: c.safety.historySecrets.likely };
    },
    gain: none,
  },
];
