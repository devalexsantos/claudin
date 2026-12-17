// ReportBundle: only what already exists (docs/02, section 10). The other fields arrive in later milestones.
import type { Diagnostics } from '../model/types';
import type { PeriodId, TimeWindow } from '../model/window';
import type { SpendMetrics } from '../metrics/spend';
import type { SpendDetails } from '../metrics/spend-details';
import type { SpendInsights } from '../metrics/insights';
import type { PerformanceInsights, PerformanceMetrics } from '../metrics/performance';
import type { ScopeInfo } from '../model/scope';
import type { Locale } from '../model/locale';
import type { AiBundle } from '../ai/types';
import type { DefaultPeriod } from '../model/settings';
import type { SafetyInsights, SafetyMetrics } from '../metrics/safety';
import type { ProjectReport } from '../metrics/projects';
import type { ClaudeOwnData } from '../model/claude-own';
import type { Pillar, RatingResult } from '../scale/ratings';
import type { SelectedAction } from '../scale/actions/select';
import type { Comparison, DayRecord } from '../store/days';
import type { Billing } from '../metrics/billing';
import type { Savings } from './savings';
import type { DayRange } from './compare';

/** `costPerDelivery`: G8, with 5 deliveries or more in the period (M5). */
export type FullSpend = SpendMetrics & SpendDetails & { costPerDelivery: number | null; tokensPerDelivery: number | null };

export interface PeriodCounters { compactions: number; multiDaySessions: number; unpairedToolUses: number; toolUses: number }

export interface PeriodReport {
  id: PeriodId;
  window: { from: string; to: string; days: number; activeDays: number };
  sessions: number;
  calls: number;
  spend: FullSpend;
  /** Pace (M3). Experimental: no rating until the scale. */
  performance: PerformanceMetrics;
  /** Safety of the way of working (M4): S1 to S7. S8 and S9 arrive in M5. */
  safety: SafetyMetrics;
  insights: SpendInsights & PerformanceInsights & SafetyInsights;
  /** Per project (M5): cost, deliveries, secrets and `.env` files. No absolute path. */
  /** `ratings`: N7, only with 20 calls or more in the project. */
  projects: (ProjectReport & { ratings: Record<Pillar, RatingResult> | null })[];
  counters: PeriodCounters;
  /** Scale (M7). */
  ratings: Record<Pillar, RatingResult>;
  /** Actions fired: the top three first, then the rest, and those "being followed" (M7). */
  actions: SelectedAction[];
  /** D36: token savings. Filled in after the daily record; absent in an old bundle. */
  savings?: Savings;
}

export interface ReportBundle {
  schemaVersion: 1;
  tool: { name: 'claudin'; version: string };
  generatedAt: string;
  locale: Locale;
  /** Period the page shows first (the person's setting, docs/14). */
  defaultPeriod: DefaultPeriod;
  anonymous: boolean;
  /** Session project or everything (docs/13). No path: only identifier and folder name. */
  scope: ScopeInfo;
  /** Offset used for local days, in minutes, at the measurement instant. */
  utcOffsetMinutes: number;
  /** Plan or pay-as-you-go (D34; docs/04, section 0.1): decides whether the screen shows limit and tokens or dollars. */
  billing: Billing;
  periods: PeriodReport[];
  prices: { verifiedAt: string };
  notVerified: string[];
  /** What Claude itself already computes (M6): plan limit, totals and /insights labels. Null in the old tests. */
  claudeOwn: ClaudeOwnData | null;
  /** Daily record, up to 400 days (M7). In the project scope, only the project's part. */
  days: DayRecord[];
  /** Actions marked as done and the before and after of each one (docs/05, section 6). */
  actionsLog: { id: string; markedDoneOn: string; comparison: Comparison }[];
  /** D40: the two periods asked for with `/claudin compare`; the ready comparisons come from `days`. Absent in an old bundle. */
  compare?: { custom: { a: DayRange; b: DayRange } | null };
  /** AI analyses (docs/12, section 11). Without consent: state 'off', nothing written by the AI. */
  ai: AiBundle;
  diagnostics: Diagnostics;
}

export function isoOf(at: number): string {
  return new Date(at).toISOString();
}

export function periodReport(id: PeriodId, w: TimeWindow, sessions: number, spend: FullSpend, performance: PerformanceMetrics, safety: SafetyMetrics, insights: SpendInsights & PerformanceInsights & SafetyInsights, counters: PeriodCounters, projects: PeriodReport['projects'], ratings: Record<Pillar, RatingResult>, actions: SelectedAction[]): PeriodReport {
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
    ratings,
    actions,
  };
}
