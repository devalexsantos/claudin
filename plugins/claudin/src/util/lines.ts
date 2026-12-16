// Pure part of reading in chunks (docs/03, section 1.7).

/** Joins the leftover with the new chunk; returns the complete lines and the new leftover. The leftover is never written. */
export function splitChunk(carry: string, chunk: string): { lines: string[]; carry: string } {
  const text = carry + chunk;
  const parts = text.split('\n');
  const rest = parts.pop() ?? '';
  return { lines: parts, carry: rest };
}

/** Fixed read positions: 0, size, 2×size… up to the file size. */
export function chunkOffsets(fileSize: number, chunkSize: number): number[] {
  const out: number[] = [];
  for (let at = 0; at < fileSize; at += chunkSize) out.push(at);
  return out;
}
