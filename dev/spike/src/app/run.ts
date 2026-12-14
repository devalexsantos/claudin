import type { EngineInterface } from 'claude-code';
import { envProof } from './env-proof';
import { fsProof } from './fs-proof';
import { modelProof } from './model-proof';
import { openPane } from './pane';
import { openProof } from './open-proof';
import { readBench } from './read-bench';
import { policyProof, usageProof } from './usage-proof';
import { spikeDir, writeJson } from '../io/json-file';

export const SPIKE_OUTPUT_MARKER = 'CLDSPIKE-SAIDA-4417';

/** Segundo nível: o gancho chama isto, que chama io/, que chama io/. */
export async function runSpike($: EngineInterface, rawArgs: string, ctx: { surface: string; isInteractive: boolean }): Promise<string> {
  const args = rawArgs.trim().split(/\s+/).filter(Boolean);
  const cmd = args[0] ?? 'ping';
  const save = async (name: string, value: unknown) => writeJson($, `${await spikeDir($)}/${name}.json`, value);
  switch (cmd) {
    case 'ping':
      return `ok ${SPIKE_OUTPUT_MARKER} superficie=${ctx.surface} interativo=${ctx.isInteractive}`;
    case 'env': { const r = await envProof($); await save('env', r); return JSON.stringify(r); }
    case 'fs': { const r = await fsProof($); await save('fs', r); return JSON.stringify(r); }
    case 'usage': { const r = await usageProof($); await save('usage', r); return JSON.stringify(r); }
    case 'policy': { const r = await policyProof($); await save('policy', r); return JSON.stringify(r); }
    case 'read': return await readBench($, args.slice(1));
    case 'open': { const r = await openProof($); await save('open', r); return JSON.stringify(r); }
    case 'pane': return await openPane($);
    case 'model': {
      if (!args.includes('--d19')) return 'recusado: a prova do modelo só roda com --d19 (decisão D19)';
      const r = await modelProof($);
      return `chamadas=${r['callsMade']} (detalhe em ~/.claudin/spike/model-proof.json)`;
    }
    default:
      return `desconhecido: ${cmd}. Use ping | env | fs | usage | policy | read [text|reset] | open | pane | model --d19`;
  }
}
