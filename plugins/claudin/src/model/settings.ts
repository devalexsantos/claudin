// The person's settings, in ~/.claudin/settings.json (docs/14, section 3.4). Tolerant reading:
// an unknown value or unreadable file becomes the default, with no error. The `ai` block is from M8 (docs/12, section 9).
import type { Locale } from './locale';
import { isLocale } from './locale';
import type { AiAnalysisId, AiTier, PerConversation } from '../ai/types';
import { DEFAULT_PER_CONVERSATION, isAiAnalysisId, isPerConversation } from '../ai/types';

/**
 * Whether to run the AI analyses (D38): ask before each run (with the estimate), always, or never.
 * Replaces the one-time consent: 'granted' became 'always', 'declined' became 'never', no answer became 'ask'.
 */
export type AiChoice = 'ask' | 'always' | 'never';

export interface AiSettings {
  choice: AiChoice;
  decidedAt: string | null;
  tier: AiTier;
  disabled: AiAnalysisId[];
  /** Repeated requests and standing rules the AI notes per conversation: 3, 5 or 10 (D39). */
  perConversation: PerConversation;
  maxCallsPerRun: number;
  skipAbovePlanUsagePct: number;
  monthlyWarnUsd: number;
}

export function defaultAiSettings(): AiSettings {
  return { choice: 'ask', decidedAt: null, tier: 'fast', disabled: [], perConversation: DEFAULT_PER_CONVERSATION, maxCallsPerRun: 12, skipAbovePlanUsagePct: 85, monthlyWarnUsd: 1 };
}

function parseAi(raw: unknown): AiSettings {
  const out = defaultAiSettings();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (r['choice'] === 'ask' || r['choice'] === 'always' || r['choice'] === 'never') out.choice = r['choice'];
  else if (r['consent'] === 'granted') out.choice = 'always';
  else if (r['consent'] === 'declined') out.choice = 'never';
  if (typeof r['decidedAt'] === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z(?![\s\S])/.test(r['decidedAt'])) out.decidedAt = r['decidedAt'];
  if (r['tier'] === 'fast' || r['tier'] === 'balanced') out.tier = r['tier'];
  if (isPerConversation(r['perConversation'])) out.perConversation = r['perConversation'];
  if (Array.isArray(r['disabled'])) out.disabled = [...new Set(r['disabled'].filter(isAiAnalysisId))];
  if (typeof r['maxCallsPerRun'] === 'number' && Number.isInteger(r['maxCallsPerRun']) && r['maxCallsPerRun'] >= 0 && r['maxCallsPerRun'] <= 100) out.maxCallsPerRun = r['maxCallsPerRun'];
  if (typeof r['skipAbovePlanUsagePct'] === 'number' && r['skipAbovePlanUsagePct'] > 0 && r['skipAbovePlanUsagePct'] <= 100) out.skipAbovePlanUsagePct = r['skipAbovePlanUsagePct'];
  if (typeof r['monthlyWarnUsd'] === 'number' && r['monthlyWarnUsd'] >= 0 && r['monthlyWarnUsd'] <= 1000) out.monthlyWarnUsd = r['monthlyWarnUsd'];
  return out;
}

export type DefaultScope = 'project' | 'global';
export type DefaultPeriod = '7d' | '30d';

export interface Settings {
  schemaVersion: 1;
  /** null: the person has not chosen yet (the initial setup asks). */
  language: Locale | null;
  openReport: boolean;
  defaultScope: DefaultScope;
  defaultPeriod: DefaultPeriod;
  ai: AiSettings;
}

export function defaultSettings(): Settings {
  return { schemaVersion: 1, language: null, openReport: true, defaultScope: 'project', defaultPeriod: '7d', ai: defaultAiSettings() };
}

export function parseSettings(raw: unknown): Settings {
  const out = defaultSettings();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (isLocale(r['language'])) out.language = r['language'];
  if (typeof r['openReport'] === 'boolean') out.openReport = r['openReport'];
  if (r['defaultScope'] === 'project' || r['defaultScope'] === 'global') out.defaultScope = r['defaultScope'];
  if (r['defaultPeriod'] === '7d' || r['defaultPeriod'] === '30d') out.defaultPeriod = r['defaultPeriod'];
  out.ai = parseAi(r['ai']);
  return out;
}

/** The language that applies now: the chosen one or, before the choice, the suggestion. */
export function effectiveLocale(s: Settings, suggested: Locale): Locale {
  return s.language ?? suggested;
}
