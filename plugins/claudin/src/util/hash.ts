// Hash curto e determinístico para nomes de arquivo do cache. Não é criptográfico.

function fnv1a(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function hex8(n: number): string {
  let s = n.toString(16);
  while (s.length < 8) s = '0' + s;
  return s;
}

/** 16 caracteres hexadecimais. */
export function shortHash(text: string): string {
  return hex8(fnv1a(text, 0x811c9dc5)) + hex8(fnv1a(text, 0x01234567));
}
