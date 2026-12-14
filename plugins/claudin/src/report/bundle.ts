// ReportBundle: só o que já existe (docs/02, seção 10). Os demais campos chegam nos marcos seguintes.
import type { Diagnostics } from '../model/types';
import type { PeriodId, TimeWindow } from '../model/window';
import type { SpendMetrics } from '../metrics/spend';
import type { SpendDetails } from '../metrics/spend-details';
import type { SpendInsights } from '../metrics/insights';
import type { PerformanceInsights, PerformanceMetrics } from '../metrics/performance';
import type { ScopeInfo } from '../model/scope';
import type { Locale } from '../model/locale';
import type { DefaultPeriod } from '../model/settings';
import type { SafetyInsights, SafetyMetrics } from '../metrics/safety';
import type { ProjectReport } from '../metrics/projects';
import type { ClaudeOwnData } from '../model/claude-own';

/** `costPerDelivery`: G8, com 5 entregas ou mais no período (Marco 5). */
export type FullSpend = SpendMetrics & SpendDetails & { costPerDelivery: number | null };

export interface PeriodCounters { compactions: number; multiDaySessions: number; unpairedToolUses: number; toolUses: number }

export interface PeriodReport {
  id: PeriodId;
  window: { from: string; to: string; days: number; activeDays: number };
  sessions: number;
  calls: number;
  spend: FullSpend;
  /** Ritmo (Marco 3). Experimental: sem nota até a régua. */
  performance: PerformanceMetrics;
  /** Segurança do jeito de trabalhar (Marco 4): S1 a S7. S8 e S9 chegam no Marco 5. */
  safety: SafetyMetrics;
  insights: SpendInsights & PerformanceInsights & SafetyInsights;
  /** Por projeto (Marco 5): custo, entregas, segredos e arquivos `.env`. Sem caminho absoluto. */
  projects: ProjectReport[];
  counters: PeriodCounters;
}

export interface ReportBundle {
  schemaVersion: 1;
  tool: { name: 'claudin'; version: string };
  generatedAt: string;
  locale: Locale;
  /** Período que a página mostra primeiro (ajuste da pessoa, docs/14). */
  defaultPeriod: DefaultPeriod;
  anonymous: boolean;
  /** Projeto da sessão ou tudo (docs/13). Sem caminho: só identificador e nome da pasta. */
  scope: ScopeInfo;
  /** Deslocamento usado para os dias locais, em minutos, no instante da medição. */
  utcOffsetMinutes: number;
  periods: PeriodReport[];
  prices: { verifiedAt: string };
  notVerified: string[];
  /** O que o próprio Claude já calcula (Marco 6): limite do plano, totais e rótulos do /insights. Nulo nos testes antigos. */
  claudeOwn: ClaudeOwnData | null;
  diagnostics: Diagnostics;
}

export function isoOf(at: number): string {
  return new Date(at).toISOString();
}

export function periodReport(id: PeriodId, w: TimeWindow, sessions: number, spend: FullSpend, performance: PerformanceMetrics, safety: SafetyMetrics, insights: SpendInsights & PerformanceInsights & SafetyInsights, counters: PeriodCounters, projects: ProjectReport[] = []): PeriodReport {
  const activeDays = spend.byDay.filter((d) => d.calls > 0).length;
  const calls = spend.byDay.reduce((s, d) => s + d.calls, 0);
  return {
    id,
    window: { from: isoOf(w.from), to: isoOf(w.to), days: spend.byDay.length, activeDays },
    sessions,
    calls,
    spend,
    performance,
    safety,
    projects,
    insights,
    counters,
  };
}
