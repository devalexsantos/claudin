// Reading in chunks of up to 4 MiB, at fixed positions (docs/03, section 1.7). The leftover lives only in memory.
import type { Host } from '../host/types';
import { splitChunk } from '../util/lines';

export const MAX_CHUNK = 4 * 1024 * 1024;

/**
 * Claude Code before 2.1.326: reading in chunks does not exist, and asking for a chunk returns more than was asked
 * (docs/06, section 2). Becomes the sentence "Update Claude Code" (CL-010).
 */
export class OldClaudeCodeError extends Error {
  constructor() {
    super('old-claude-code');
    this.name = 'OldClaudeCodeError';
  }
}

/**
 * Hands each complete line to `onLine`. The last one (with no \n at the end) arrives with `isLast`.
 * A smaller `chunkSize` is only for the tests.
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
    // Each character takes at least one byte: more characters than bytes requested means the chunk is ignored.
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
