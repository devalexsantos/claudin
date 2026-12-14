// Contagem de linhas do histórico sem guardar conteúdo.

export interface LineStats {
  lines: number;
  invalid: number;
  assistantWithUsage: number;
  byType: Record<string, number>;
  maxLineChars: number;
}

export function emptyStats(): LineStats {
  return { lines: 0, invalid: 0, assistantWithUsage: 0, byType: {}, maxLineChars: 0 };
}

/** Interpreta uma linha completa e soma nas contagens. A linha é descartada. */
export function countLine(stats: LineStats, line: string): void {
  if (line.length === 0) return;
  stats.lines += 1;
  if (line.length > stats.maxLineChars) stats.maxLineChars = line.length;
  let obj: unknown;
  try {
    obj = JSON.parse(line);
  } catch {
    stats.invalid += 1;
    return;
  }
  if (typeof obj !== 'object' || obj === null) return;
  const rec = obj as Record<string, unknown>;
  const type = typeof rec['type'] === 'string' ? (rec['type'] as string) : '(sem tipo)';
  stats.byType[type] = (stats.byType[type] ?? 0) + 1;
  const msg = rec['message'];
  if (type === 'assistant' && typeof msg === 'object' && msg !== null && 'usage' in msg) {
    stats.assistantWithUsage += 1;
  }
}

/** Junta a sobra com o trecho novo; devolve as linhas completas e a nova sobra. */
export function splitChunk(carry: string, chunk: string): { lines: string[]; carry: string } {
  const text = carry + chunk;
  const parts = text.split('\n');
  const rest = parts.pop() ?? '';
  return { lines: parts, carry: rest };
}

/** Posição, em bytes, logo depois do último \n do buffer; -1 se não houver. */
export function afterLastNewline(bytes: Uint8Array): number {
  for (let i = bytes.length - 1; i >= 0; i--) if (bytes[i] === 10) return i + 1;
  return -1;
}
