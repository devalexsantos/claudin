// Types of the AI analyses (docs/12, sections 2, 5.2, 9 and 11). Only types and closed lists.

export type AiAnalysisId = 'i1' | 'i2' | 'i3' | 'i4' | 'i5' | 'i6' | 'i7' | 'i8' | 'i9' | 'i10';
export const AI_ANALYSES: readonly AiAnalysisId[] = ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8', 'i9', 'i10'];
export function isAiAnalysisId(v: unknown): v is AiAnalysisId {
  return typeof v === 'string' && (AI_ANALYSES as readonly string[]).includes(v);
}

export type AiTier = 'fast' | 'balanced';
export type WorkType = 'new' | 'fix' | 'visual' | 'question' | 'setup' | 'data' | 'publish' | 'other';
export const WORK_TYPES: readonly WorkType[] = ['new', 'fix', 'visual', 'question', 'setup', 'data', 'publish', 'other'];
export type RiskyAsk = 'publish-unchecked' | 'delete' | 'paste-secret' | 'skip-confirmation';
export const RISKY_ASKS: readonly RiskyAsk[] = ['publish-unchecked', 'delete', 'paste-secret', 'skip-confirmation'];

/** How many repeated requests and standing rules the AI notes per conversation (D39): 3 by default. */
export const PER_CONVERSATION_OPTIONS = [3, 5, 10] as const;
export type PerConversation = (typeof PER_CONVERSATION_OPTIONS)[number];
export const DEFAULT_PER_CONVERSATION: PerConversation = 3;

export function isPerConversation(v: unknown): v is PerConversation {
  return PER_CONVERSATION_OPTIONS.includes(v as PerConversation);
}

export interface ConversationLabel {
  sessionId: string;
  /** Project and conversation start, to sum by project and by period after the history is gone. */
  projectId: string;
  startedAt: number;
  labelVersion: number;
  modelId: string;
  labeledAt: number;
  promptsSeen: number;
  topic: string;
  workType: WorkType;
  repeated: { gist: string; times: number }[];
  corrections: number;
  vague: number;
  standingRules: string[];
  unfinished: string | null;
  riskyAsks: RiskyAsk[];
  /** `original` is the excerpt the program cut and cleaned; the model only returns the excerpt number. */
  example: { original: string; better: string; why: string } | null;
  /** The per-conversation limit asked of the AI (D39); labels from before it were made with 3. */
  perConversation: PerConversation;
}

export interface ModelRequest {
  tier: AiTier;
  system: string;
  /** Fixed instructions: they go first and are marked for caching. */
  staticPrompt: string;
  dynamicPrompt: string;
  maxTokens: number;
  timeoutMs: number;
}

export interface ModelUsage { input: number; output: number; cacheRead: number; cacheWrite: number }

/**
 * Room for the model's thinking, on top of the reply's own cap. Some models think even when not asked, and the
 * thinking spends from the same cap: with no room, a label batch came back empty after 3,098 output tokens against
 * a cap of 1,050 (seen 2026-12-17). Calls also ask for low effort, so the room is rarely used.
 */
export const THINKING_ROOM_TOKENS = 4096;

/** The cap actually sent: the reply's own cap plus the room for thinking. */
export function replyCap(maxTokens: number): number {
  return maxTokens + THINKING_ROOM_TOKENS;
}

export type ModelAnswer =
  | { ok: true; text: string; usage: ModelUsage; modelId: string }
  | { ok: false; reason: 'blocked' | 'api-error' | 'empty-reply' | 'timeout' | 'refused'; usage: ModelUsage | null; status?: number | null };

export interface AiUsage { calls: number; inputTokens: number; outputTokens: number; costUsd: number | null }

/** `skipped`: the person said "No, this time" (D38); `off`: "Never", or no answer yet. */
export type AiState = 'off' | 'skipped' | 'running' | 'ready' | 'partial' | 'limit' | 'blocked' | 'failed';

/** Progress of a reading the person said yes to (D38): the loading page shows it and watches `updatedAt`. */
export interface AiProgress { done: number; total: number; updatedAt: string }

export interface AiItem {
  /** "H3"; null when the item cannot be hidden. */
  code: string | null;
  /** AI text: topic, repeated request, rule. Or a catalog label (kind of work). */
  label: string;
  detail: string | null;
  /** Numbers computed by the program. */
  values: Record<string, number | string>;
  returned: boolean;
}

export interface AiAnalysis {
  id: AiAnalysisId;
  period: '7d' | '14d' | '30d' | 'custom' | null;
  state: 'ready' | 'pending' | 'no-finding' | 'off' | 'not-enough-data';
  generatedAt: string | null;
  /** Only I1 and I10 carry text written by the AI here. */
  headline: string | null;
  body: string | null;
  items: AiItem[];
  copyText: string | null;
  /** Numbers of the block, computed by the program (share of vague requests, conversations summed). */
  values: Record<string, number | string>;
}

export interface AiBundle {
  consent: 'granted' | 'declined' | 'not-asked';
  state: AiState;
  tier: AiTier;
  coverage: { labeled: number; pending: number };
  analyses: AiAnalysis[];
  topicTrend: { month: string; projectId: string | null; topic: string; costUsd: number }[];
  codes: Record<string, string>;
  usage: { thisRun: AiUsage; thisMonth: AiUsage };
  /** The days the AI read conversations from (D38), local days `YYYY-MM-DD`; null with no reading. */
  window: { from: string; to: string } | null;
  /** Only on the loading page, while a reading runs; null in the report. */
  progress: AiProgress | null;
  /** Repeated requests and rules the AI notes per conversation (D39), for the line under those blocks. */
  perConversation: PerConversation;
}

export function emptyUsage(): AiUsage {
  return { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
}

/** AI bundle with nothing written by the AI (no consent, turned off, anonymous, deleted). */
export function emptyAiBundle(consent: AiBundle['consent'], tier: AiTier, state: AiState = 'off'): AiBundle {
  return { consent, state, tier, coverage: { labeled: 0, pending: 0 }, analyses: [], topicTrend: [], codes: {}, usage: { thisRun: emptyUsage(), thisMonth: emptyUsage() }, window: null, progress: null, perConversation: DEFAULT_PER_CONVERSATION };
}
