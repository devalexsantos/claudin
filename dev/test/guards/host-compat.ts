// Compile test (M0, task 10): Claude Code's real `$` fits
// where the product asks for `Host`. It does not run; it only has to compile in `npm run typecheck`.
import type { EngineInterface } from 'claude-code';
import type { Host } from '../../../plugins/claudin/src/host/types';

export function realDollarIsHost($: EngineInterface): Host {
  return $;
}
