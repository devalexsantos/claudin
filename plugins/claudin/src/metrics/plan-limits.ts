// A4 (docs/04, seção 5.2): limite do plano e projeção. Pura.
import type { PlanLimits, PlanWindow } from '../model/claude-own';
import type { HostRateLimit } from '../host/types';

/** Tamanho de cada janela conhecida. `spend_limit` não tem tamanho: sem projeção. */
const WINDOW_MS: Record<string, number> = { five_hour: 5 * 3_600_000, seven_day: 7 * 86_400_000 };

export function planLimitsOf(limits: readonly HostRateLimit[], now: number): PlanLimits | null {
  const windows: PlanWindow[] = [];
  for (const l of limits) {
    if (typeof l.kind !== 'string' || typeof l.percentUsed !== 'number' || !Number.isFinite(l.percentUsed)) continue;
    const reset = typeof l.resetsAt === 'string' ? Date.parse(l.resetsAt) : NaN;
    const len = WINDOW_MS[l.kind];
    let projectedPct: number | null = null;
    if (len !== undefined && Number.isFinite(reset)) {
      const elapsed = 1 - (reset - now) / len;
      if (elapsed >= 0.2 && elapsed <= 1) projectedPct = Math.min(999, Math.round(l.percentUsed / elapsed));
    }
    windows.push({ id: /^[a-z_]{1,30}(?![\s\S])/.test(l.kind) ? l.kind : 'other', usedPct: l.percentUsed, resetsAt: Number.isFinite(reset) ? new Date(reset).toISOString() : null, projectedPct });
  }
  return windows.length > 0 ? { readAt: new Date(now).toISOString(), windows } : null;
}
