// What Claude itself already computes (docs/03, section 2; docs/04, section 5.2: A4, A5, A6).
// Only numbers and closed-list labels. No free text and never the conversation's first request.

export interface PlanWindow {
  /** `five_hour`, `seven_day` or `spend_limit`. */
  id: string;
  usedPct: number;
  resetsAt: string | null;
  /** "At this pace you reach X% before the reset": only with 20% of the window elapsed; up to 999. */
  projectedPct: number | null;
}

export interface PlanLimits {
  readAt: string;
  windows: PlanWindow[];
}

/** A5: "since you started", from Claude's own count (`stats-cache.json`). An approximation. */
export interface AllTime {
  firstSessionDate: string | null;
  totalSessions: number | null;
  totalMessages: number | null;
  /** Up to three hours of the day with the most conversations started, from most to least used. */
  busiestHours: number[];
  /** Up to which day Claude computed (the file may be behind). */
  computedUntil: string | null;
}

/** A day counted by Claude, from before the history that still exists (origin `claude-stats`). */
export interface ClaudeStatsDay {
  date: string;
  sessions: number;
  messages: number;
  toolCalls: number;
}

export interface LabelCount {
  id: string;
  count: number;
}

/** A6: closed-list labels from `/insights`. `id` is Claude's value; the translation is in the catalog. */
export interface OwnInsights {
  reportDate: string | null;
  /** Claude's original report, for the "open" button. Absent in anonymous mode. */
  reportPath: string | null;
  sessionsAnalyzed: number;
  outcomes: LabelCount[];
  helpfulness: LabelCount[];
  friction: LabelCount[];
  satisfaction: LabelCount[];
  sessionTypes: LabelCount[];
  primarySuccess: LabelCount[];
  /** Values outside the translation table: they show up as "other". */
  unknownValues: number;
  /** The unknown values with a label shape (short `snake_case`), to go into the table. */
  unknownLabels: Record<string, number>;
}

export interface ClaudeOwnData {
  planLimits: PlanLimits | null;
  allTime: AllTime | null;
  /** Days from before the history, for the daily record (M7). */
  statsDays: ClaudeStatsDay[];
  insights: OwnInsights | null;
  /** Reading of the settings imposed by the organization: null if the reading failed. */
  managedSettings: { present: boolean } | null;
}
