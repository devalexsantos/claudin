// Régua (docs/05, seção 2): limites provisórios, como dados. Mudar um número sobe THRESHOLDS_VERSION;
// cada registro diário guarda a versão que o avaliou.

/** 2: régua de quem tem plano (D34, 15/12/2026). */
export const THRESHOLDS_VERSION = 2;

export const THRESHOLDS = {
  /** Chamadas mínimas no período para dar nota ao gasto, e por projeto (N7). */
  minCalls: 20,
  spend: {
    /** US$ por dia ativo (documentação do Claude Code: média de 13, 90% abaixo de 30). */
    redPerActiveDay: 30,
    yellowPerActiveDay: 13,
    /** Quem tem plano (D34): uso ou projeção do limite da semana, em %, lido nesta execução. */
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
    /** Ação marcada como feita há menos disto sai das três primeiras e fica "em acompanhamento". */
    followDays: 14,
  },
} as const;
