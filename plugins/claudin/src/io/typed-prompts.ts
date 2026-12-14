// Relê o arquivo principal de uma conversa só para tirar o que a pessoa digitou (docs/12, seção 4.1).
// O texto fica em memória durante a chamada ao modelo; nunca é gravado.
import type { Host } from '../host/types';
import { typedPromptText } from '../ai/typed';
import { readLines } from './read-lines';

/** No máximo 400 pedidos por conversa: a seleção de trechos só usa 12. */
export const MAX_TYPED = 400;

export async function readTypedPrompts($: Host, path: string, size: number): Promise<string[]> {
  const out: string[] = [];
  await readLines($, path, size, (line) => {
    if (out.length >= MAX_TYPED || !line.includes('"human"')) return;
    let o: unknown;
    try {
      o = JSON.parse(line) as unknown;
    } catch {
      return;
    }
    const t = typedPromptText(o);
    if (t !== null) out.push(t);
  });
  return out;
}
