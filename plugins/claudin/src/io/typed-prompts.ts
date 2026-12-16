// Rereads a conversation's main file only to take what the person typed (docs/12, section 4.1).
// The text stays in memory during the model call; it is never written.
import type { Host } from '../host/types';
import { typedPromptText } from '../ai/typed';
import { readLines } from './read-lines';

/** At most 400 requests per conversation: the excerpt selection only uses 12. */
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
