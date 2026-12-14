// Teste de compilação (tarefa 10 do Marco 0): o `$` real do Claude Code serve
// onde o produto pede `Host`. Não roda; só precisa compilar em `npm run typecheck`.
import type { EngineInterface } from 'claude-code';
import type { Host } from '../../../plugins/claudin/src/host/types';

export function realDollarIsHost($: EngineInterface): Host {
  return $;
}
