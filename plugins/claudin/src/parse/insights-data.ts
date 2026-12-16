// `/insights` data (docs/03, section 2.2; A6). Pure. Only closed-list fields from `facets/<session>.json`:
// free text (goal, friction detail, summary) and `goal_categories` (open labels, written by
// Claude's AI) stay out. `session-meta` is not read: it carries the conversation's first request.
// Shape checked on the Mac on 14/12/2026 (docs/observed-format, section 11).
import type { LabelCount, OwnInsights } from '../model/claude-own';

/** Known values of each field; each one has a sentence in `messages/` (`own.<field>.<value>`). */
export const KNOWN_LABELS = {
  outcome: ['fully_achieved', 'mostly_achieved', 'partially_achieved', 'not_achieved', 'unclear_from_transcript'],
  helpfulness: ['essential', 'very_helpful', 'moderately_helpful', 'slightly_helpful', 'unhelpful'],
  sessionType: ['single_task', 'multi_task', 'iterative_refinement', 'exploration', 'quick_question'],
  primarySuccess: ['correct_code_edits', 'fast_accurate_search', 'good_debugging', 'good_explanations', 'multi_file_changes', 'proactive_help', 'none'],
  satisfaction: ['happy', 'satisfied', 'likely_satisfied', 'unclear', 'dissatisfied', 'frustrated'],
  friction: [
    'buggy_code', 'wrong_approach', 'misunderstood_request', 'user_rejected_action', 'environment_issues',
    'external_service_issue', 'external_environment_blocker', 'tool_blocked', 'tool_limitation', 'tool_permission_blocked',
    'excessive_changes', 'slow_or_verbose',
  ],
} as const;

export type LabelField = keyof typeof KNOWN_LABELS;

/** Label shape: only then is an unknown value stored by name (to go into the table). */
const LABEL_SHAPE = /^[a-z][a-z_]{0,39}(?![\s\S])/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface InsightsAcc {
  sessions: number;
  counts: Record<LabelField, Map<string, number>>;
  unknownValues: number;
  unknownLabels: Map<string, number>;
}

export function emptyInsightsAcc(): InsightsAcc {
  return {
    sessions: 0,
    counts: { outcome: new Map(), helpfulness: new Map(), sessionType: new Map(), primarySuccess: new Map(), satisfaction: new Map(), friction: new Map() },
    unknownValues: 0,
    unknownLabels: new Map(),
  };
}

function add(acc: InsightsAcc, field: LabelField, value: unknown, n: number): void {
  if (typeof value !== 'string' || !(n > 0) || !Number.isFinite(n)) return;
  const known = (KNOWN_LABELS[field] as readonly string[]).includes(value);
  const id = known ? value : 'other';
  if (!known) {
    acc.unknownValues += 1;
    if (LABEL_SHAPE.test(value)) {
      const k = `${field}.${value}`;
      acc.unknownLabels.set(k, (acc.unknownLabels.get(k) ?? 0) + 1);
    }
  }
  const m = acc.counts[field];
  m.set(id, (m.get(id) ?? 0) + n);
}

/** Adds one analyzed conversation. Free-text fields are not even touched. */
export function addFacet(acc: InsightsAcc, raw: unknown): void {
  if (!isObj(raw)) return;
  acc.sessions += 1;
  add(acc, 'outcome', raw['outcome'], 1);
  add(acc, 'helpfulness', raw['claude_helpfulness'], 1);
  add(acc, 'sessionType', raw['session_type'], 1);
  add(acc, 'primarySuccess', raw['primary_success'], 1);
  for (const [field, key] of [['satisfaction', 'user_satisfaction_counts'], ['friction', 'friction_counts']] as const) {
    const o = raw[key];
    if (!isObj(o)) continue;
    for (const [label, n] of Object.entries(o)) add(acc, field, label, typeof n === 'number' ? n : 0);
  }
}

const list = (m: Map<string, number>): LabelCount[] => [...m].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));

export function insightsOf(acc: InsightsAcc, reportDate: string | null, reportPath: string | null): OwnInsights | null {
  if (acc.sessions === 0) return null;
  return {
    reportDate,
    reportPath,
    sessionsAnalyzed: acc.sessions,
    outcomes: list(acc.counts.outcome),
    helpfulness: list(acc.counts.helpfulness),
    friction: list(acc.counts.friction),
    satisfaction: list(acc.counts.satisfaction),
    sessionTypes: list(acc.counts.sessionType),
    primarySuccess: list(acc.counts.primarySuccess),
    unknownValues: acc.unknownValues,
    unknownLabels: Object.fromEntries([...acc.unknownLabels].sort()),
  };
}

/** Date of the most recent report, from the name `report-YYYY-MM-DD-HHMMSS.html`. */
export function latestReportDate(names: readonly string[]): string | null {
  let best: string | null = null;
  for (const n of names) {
    const m = /^report-(\d{4}-\d{2}-\d{2})-\d{6}\.html(?![\s\S])/.exec(n);
    if (m && (best === null || m[1]! > best)) best = m[1]!;
  }
  return best;
}

/** Conversation file name: `<session_id>.json`. */
export function facetSessionId(name: string): string | null {
  const m = /^([A-Za-z0-9-]{8,80})\.json(?![\s\S])/.exec(name);
  return m ? m[1]! : null;
}
