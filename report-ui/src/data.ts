// Leitura do bloco de dados (docs/09, seção 9.4). A interface não calcula métrica: escolhe o período e o projeto
// e entrega aos blocos o que o núcleo já calculou.
import type { PeriodReport, ReportBundle } from '../../plugins/claudin/src/report/bundle';

export type { PeriodReport, ReportBundle };

/** Maior versão do pacote de dados que esta interface sabe mostrar. */
export const KNOWN_SCHEMA = 1;

export type ReadResult = { ok: true; bundle: ReportBundle } | { ok: false; reason: 'missing' | 'newer' };

export function readBundle(text: string | null | undefined): ReadResult {
  if (!text) return { ok: false, reason: 'missing' };
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'missing' };
  }
  const o = v as { schemaVersion?: unknown; periods?: unknown };
  if (typeof o !== 'object' || o === null || typeof o.schemaVersion !== 'number' || !Array.isArray(o.periods)) return { ok: false, reason: 'missing' };
  if (o.schemaVersion > KNOWN_SCHEMA) return { ok: false, reason: 'newer' };
  return { ok: true, bundle: v as ReportBundle };
}

export function periodOf(b: ReportBundle, id: string): PeriodReport | null {
  return b.periods.find((p) => p.id === id) ?? b.periods[0] ?? null;
}

/** Dia local de um instante do pacote (o núcleo grava o deslocamento usado). */
export function localDay(b: ReportBundle, iso: string): string {
  return new Date(Date.parse(iso) + b.utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}
