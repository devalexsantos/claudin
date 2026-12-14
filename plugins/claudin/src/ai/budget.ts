// Teto de cada execução (docs/12, seção 7): chamadas, tempo e o limite do plano.

export const AI_TIME_LIMIT_MS = 90_000;

export interface Budget { maxCalls: number; calls: number; startedAt: number }

export function newBudget(maxCalls: number, now: number): Budget {
  return { maxCalls: Math.max(0, Math.floor(maxCalls)), calls: 0, startedAt: now };
}

export function canCall(b: Budget, now: number): boolean {
  return b.calls < b.maxCalls && now - b.startedAt < AI_TIME_LIMIT_MS;
}

/** Limite do plano acima do teto em qualquer janela que o Claude informou. Sem leitura: não bloqueia. */
export function planTooHigh(limits: readonly { kind: string; percentUsed: number }[], skipAbovePct: number): boolean {
  return limits.some((l) => (l.kind === 'five_hour' || l.kind === 'seven_day') && l.percentUsed >= skipAbovePct);
}
