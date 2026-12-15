// Plano ou pagamento pelo uso (decisão D34; docs/04, seção 0.1). Pura.
// Quem tem plano vê limite e tokens; quem paga pelo uso vê dólar. O cálculo do custo não muda.
import type { PlanLimits, PlanWindow } from '../model/claude-own';

export interface Billing {
  /** 'plan': o Claude Code informou limite de sessão ou de semana. 'usage': não informou. */
  kind: 'plan' | 'usage';
  /** 'now': limite lido nesta execução. 'days': num registro diário dos últimos 35 dias. 'none': nunca. */
  source: 'now' | 'days' | 'none';
}

/** Quantos dias para trás um limite guardado ainda vale para saber a forma de pagar. */
export const BILLING_LOOKBACK_DAYS = 35;

const PLAN_WINDOWS = new Set(['five_hour', 'seven_day']);

export function hasPlanWindow(l: PlanLimits | null | undefined): boolean {
  return (l?.windows ?? []).some((w) => PLAN_WINDOWS.has(w.id));
}

/** `days`: dias locais ('AAAA-MM-DD') com o limite guardado naquele dia. `today`: dia local da medição. */
export function billingOf(now: PlanLimits | null, days: readonly { day: string; planLimits: PlanLimits | null }[], today: string): Billing {
  if (hasPlanWindow(now)) return { kind: 'plan', source: 'now' };
  const since = shiftDay(today, -BILLING_LOOKBACK_DAYS);
  if (days.some((d) => d.day >= since && d.day <= today && hasPlanWindow(d.planLimits))) return { kind: 'plan', source: 'days' };
  return { kind: 'usage', source: 'none' };
}

/** Janela da semana, se o limite foi lido agora. */
export function weekWindow(now: PlanLimits | null): PlanWindow | null {
  return now?.windows.find((w) => w.id === 'seven_day') ?? null;
}

function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** '2026-12-18T17:00:00.000Z' com deslocamento −180 → '2026-12-18T14' (hora local, para `formatWhen`). */
export function localHourStamp(iso: string, offsetMinutes: number): string {
  return new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString().slice(0, 13);
}
