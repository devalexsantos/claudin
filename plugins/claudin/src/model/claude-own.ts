// O que o próprio Claude já calcula (docs/03, seção 2; docs/04, seção 5.2: A4, A5, A6).
// Só números e rótulos de lista fechada. Nenhum texto livre e nunca o primeiro pedido da conversa.

export interface PlanWindow {
  /** `five_hour`, `seven_day` ou `spend_limit`. */
  id: string;
  usedPct: number;
  resetsAt: string | null;
  /** "Nesse ritmo você chega a X% antes do reinício": só com 20% da janela decorrida; até 999. */
  projectedPct: number | null;
}

export interface PlanLimits {
  readAt: string;
  windows: PlanWindow[];
}

/** A5: "desde que você começou", pela contagem do próprio Claude (`stats-cache.json`). Aproximação. */
export interface AllTime {
  firstSessionDate: string | null;
  totalSessions: number | null;
  totalMessages: number | null;
  /** Até três horas do dia com mais conversas iniciadas, da mais usada para a menos. */
  busiestHours: number[];
  /** Até que dia o Claude calculou (o arquivo pode estar atrasado). */
  computedUntil: string | null;
}

/** Dia contado pelo Claude, de antes do histórico que ainda existe (origem `claude-stats`). */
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

/** A6: rótulos de lista fechada do `/insights`. `id` é o valor do Claude; a tradução está no catálogo. */
export interface OwnInsights {
  reportDate: string | null;
  /** Relatório original do Claude, para o botão "abrir". Ausente no modo anônimo. */
  reportPath: string | null;
  sessionsAnalyzed: number;
  outcomes: LabelCount[];
  helpfulness: LabelCount[];
  friction: LabelCount[];
  satisfaction: LabelCount[];
  sessionTypes: LabelCount[];
  primarySuccess: LabelCount[];
  /** Valores fora da tabela de tradução: aparecem como "outro". */
  unknownValues: number;
  /** Os valores desconhecidos com forma de rótulo (`snake_case` curto), para entrar na tabela. */
  unknownLabels: Record<string, number>;
}

export interface ClaudeOwnData {
  planLimits: PlanLimits | null;
  allTime: AllTime | null;
  /** Dias de antes do histórico, para o registro diário (Marco 7). */
  statsDays: ClaudeStatsDay[];
  insights: OwnInsights | null;
  /** Leitura da configuração imposta pela organização: null se a leitura falhou. */
  managedSettings: { present: boolean } | null;
}
