// Scale (docs/05, section 2): provisional limits, as data. Changing a number bumps THRESHOLDS_VERSION;
// each daily record keeps the version that rated it.

/** 2: scale for people on a plan (D34, 15/12/2026). */
export const THRESHOLDS_VERSION = 2;

export const THRESHOLDS = {
  /** Minimum calls in the period to rate usage, and per project (N7). */
  minCalls: 20,
  spend: {
    /** US$ per active day (Claude Code documentation: average of 13, 90% below 30). */
    redPerActiveDay: 30,
    yellowPerActiveDay: 13,
    /** People on a plan (D34): usage or projection of the week limit, in %, read in this run. */
    planYellowPct: 80,
    planRedPct: 100,
    longContextsCostPct: 30,
    coldResumesExtraPct: 10,
    heavyBaseMedianTokens: 60_000,
    heavyBaseMinSessions: 3,
    subagentsCostPct: 25,
  },
  performance: {
    minDeliveries: 5,
    minPublishes: 5,
    reworkRedPct: 20,
    reworkYellowPct: 10,
    waitingRedMinutes: 60,
    waitingYellowMinutes: 30,
    noCheckYellowPct: 50,
  },
  actions: {
    autocompactAbove200kPct: 20,
    smallOnStrongestPct: 30,
    smallOnStrongestMinCalls: 50,
    waitingMinutes: 30,
    reworkPct: 10,
    noCheckPct: 50,
    manyExtensions: 3,
    /** An action marked as done less than this long ago leaves the top three and becomes "being followed". */
    followDays: 14,
  },
} as const;
