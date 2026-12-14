// Parte pura da leitura em partes (docs/03, seção 1.7).

/** Junta a sobra com o trecho novo; devolve as linhas completas e a nova sobra. A sobra nunca é gravada. */
export function splitChunk(carry: string, chunk: string): { lines: string[]; carry: string } {
  const text = carry + chunk;
  const parts = text.split('\n');
  const rest = parts.pop() ?? '';
  return { lines: parts, carry: rest };
}

/** Posições fixas de leitura: 0, size, 2×size… até o tamanho do arquivo. */
export function chunkOffsets(fileSize: number, chunkSize: number): number[] {
  const out: number[] = [];
  for (let at = 0; at < fileSize; at += chunkSize) out.push(at);
  return out;
}
