// Tipos das análises com IA (docs/12, seções 2, 5.2, 9 e 11). Só tipos e listas fechadas.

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

export interface ConversationLabel {
  sessionId: string;
  /** Projeto e início da conversa, para somar por projeto e por período depois que o histórico sumir. */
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
  /** `original` é o trecho que o programa cortou e limpou; o modelo só devolve o número do trecho. */
  example: { original: string; better: string; why: string } | null;
}

export interface ModelRequest {
  tier: AiTier;
  system: string;
  /** Instruções fixas: vão primeiro e são marcadas para cache. */
  staticPrompt: string;
  dynamicPrompt: string;
  maxTokens: number;
  timeoutMs: number;
}

export interface ModelUsage { input: number; output: number; cacheRead: number; cacheWrite: number }

export type ModelAnswer =
  | { ok: true; text: string; usage: ModelUsage; modelId: string }
  | { ok: false; reason: 'blocked' | 'not-answered' | 'timeout' | 'refused'; usage: ModelUsage | null };

export interface AiUsage { calls: number; inputTokens: number; outputTokens: number; costUsd: number | null }

export type AiState = 'off' | 'running' | 'ready' | 'partial' | 'limit' | 'blocked' | 'failed';

export interface AiItem {
  /** "H3"; null quando o item não pode ser escondido. */
  code: string | null;
  /** Texto da IA: assunto, pedido repetido, regra. Ou um rótulo do catálogo (tipo de trabalho). */
  label: string;
  detail: string | null;
  /** Números calculados pelo programa. */
  values: Record<string, number | string>;
  returned: boolean;
}

export interface AiAnalysis {
  id: AiAnalysisId;
  period: '7d' | '14d' | '30d' | 'custom' | null;
  state: 'ready' | 'pending' | 'no-finding' | 'off' | 'not-enough-data';
  generatedAt: string | null;
  /** Só I1 e I10 trazem texto escrito pela IA aqui. */
  headline: string | null;
  body: string | null;
  items: AiItem[];
  copyText: string | null;
  /** Números do bloco, calculados pelo programa (parcela de pedidos vagos, conversas somadas). */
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
}

export function emptyUsage(): AiUsage {
  return { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
}

/** Pacote de IA sem nada escrito pela IA (sem consentimento, desligado, anônimo, apagado). */
export function emptyAiBundle(consent: AiBundle['consent'], tier: AiTier, state: AiState = 'off'): AiBundle {
  return { consent, state, tier, coverage: { labeled: 0, pending: 0 }, analyses: [], topicTrend: [], codes: {}, usage: { thisRun: emptyUsage(), thisMonth: emptyUsage() } };
}
