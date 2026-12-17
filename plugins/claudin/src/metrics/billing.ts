// Plan or pay-as-you-go (decision D34; docs/04, section 0.1). Pure.
// People on a plan see the limit and tokens; people paying for usage see dollars. The cost calculation does not change.
import type { PlanLimits, PlanWindow } from '../model/claude-own';

export interface Billing {
  /** 'plan': Claude Code reported a session or week limit. 'usage': it did not. */
  kind: 'plan' | 'usage';
  /** 'now': limit read in this run. 'days': in a daily record from the last 35 days. 'none': never. */
  source: 'now' | 'days' | 'none';
}

/** How many days back a stored limit still counts to know the way of paying. */
export const BILLING_LOOKBACK_DAYS = 35;

const PLAN_WINDOWS = new Set(['five_hour', 'seven_day']);

export function hasPlanWindow(l: PlanLimits | null | undefined): boolean {
  return (l?.windows ?? []).some((w) => PLAN_WINDOWS.has(w.id));
}

/** `days`: local days ('YYYY-MM-DD') with the limit stored on that day. `today`: local day of the measurement. */
export function billingOf(now: PlanLimits | null, days: readonly { day: string; planLimits: PlanLimits | null }[], today: string): Billing {
  if (hasPlanWindow(now)) return { kind: 'plan', source: 'now' };
  const since = shiftDay(today, -BILLING_LOOKBACK_DAYS);
  if (days.some((d) => d.day >= since && d.day <= today && hasPlanWindow(d.planLimits))) return { kind: 'plan', source: 'days' };
  return { kind: 'usage', source: 'none' };
}

/** Week window, if the limit was read now. */
export function weekWindow(now: PlanLimits | null): PlanWindow | null {
  return now?.windows.find((w) => w.id === 'seven_day') ?? null;
}

function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** '2026-12-18T17:00:00.000Z' with offset −180 → '2026-12-18T14' (local hour, for `formatWhen`). */
export function localHourStamp(iso: string, offsetMinutes: number): string {
  return new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString().slice(0, 13);
}

/** The same with the minutes ('2026-12-18T14:32'), for when the limit was read. */
export function localMinuteStamp(iso: string, offsetMinutes: number): string {
  return new Date(Date.parse(iso) + offsetMinutes * 60_000).toISOString().slice(0, 16);
}
