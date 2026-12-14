import type { EngineInterface } from 'claude-code';

/** Terceiro nível de repasse de $: register → app → io/history → io/dir. */
export async function listDir($: EngineInterface, path: string) {
  return await $.fs.list(path);
}
