import type { EngineInterface } from 'claude-code';
import { shapeOf } from '../pure/shape';

/** Q24: forma de $.session.usage(), com os percentuais de limite (números, não conteúdo). */
export async function usageProof($: EngineInterface): Promise<Record<string, unknown>> {
  try {
    const u = await $.session.usage();
    const limits = (u.rateLimits ?? []).map((r) => ({ kind: r.kind, percentUsed: r.percentUsed, hasResetsAt: typeof r.resetsAt === 'string' }));
    return { shape: shapeOf(u), rateLimits: limits, costShape: shapeOf(u.cost ?? null) };
  } catch (err) {
    return { error: String(err).slice(0, 160) };
  }
}

/** Q25: só nomes de chave da configuração. */
export async function policyProof($: EngineInterface): Promise<Record<string, unknown>> {
  const keys = async (source: 'policy' | 'user' | null) => {
    try {
      const v = source === null ? await $.settings.read() : await $.settings.read({ source });
      return v && typeof v === 'object' ? Object.keys(v as object).sort() : String(v);
    } catch (err) {
      return { error: String(err).slice(0, 160) };
    }
  };
  return { policyKeys: await keys('policy'), userKeys: await keys('user'), mergedKeys: await keys(null) };
}
