// Leitura em partes de até 4 MiB, em posições fixas (docs/03, seção 1.7). A sobra vive só em memória.
import type { Host } from '../host/types';
import { splitChunk } from '../util/lines';

export const MAX_CHUNK = 4 * 1024 * 1024;

/**
 * Claude Code anterior a 2.1.326: a leitura em partes não existe, e o pedido de uma parte devolve mais do que se pediu
 * (docs/06, seção 2). Vira a frase "Atualize o Claude Code" (CL-010).
 */
export class OldClaudeCodeError extends Error {
  constructor() {
    super('old-claude-code');
    this.name = 'OldClaudeCodeError';
  }
}

/**
 * Entrega cada linha completa a `onLine`. A última (sem \n no fim) chega com `isLast`.
 * `chunkSize` menor só serve aos testes.
 */
export async function readLines(
  $: Host,
  path: string,
  size: number,
  onLine: (line: string, isLast: boolean) => void,
  chunkSize: number = MAX_CHUNK,
): Promise<number> {
  const step = Math.min(Math.max(1, chunkSize), MAX_CHUNK);
  let carry = '';
  let bytes = 0;
  for (let offset = 0; offset < size; offset += step) {
    const length = Math.min(step, size - offset);
    const text = await $.fs.read(path, { offset, length });
    // Cada caractere ocupa pelo menos um byte: mais caracteres que bytes pedidos é parte ignorada.
    if (text.length > length) throw new OldClaudeCodeError();
    bytes += length;
    if (text.length === 0) break;
    const r = splitChunk(carry, text);
    carry = r.carry;
    for (const l of r.lines) onLine(l, false);
  }
  if (carry.length > 0) onLine(carry, true);
  return bytes;
}
