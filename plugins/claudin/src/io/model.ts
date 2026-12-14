// O ÚNICO arquivo com $.model.complete (docs/12, seção 2). Faixa rápida ou equilibrada, nunca a mais forte.
// O pedido é escrito em literal dentro da chamada (a validação do mod lista $.model.fork se não for).
// Falha da API, tempo esgotado e recusa viram ModelAnswer; nada sai daqui como exceção.
import type { Host } from '../host/types';
import type { ModelAnswer, ModelRequest } from '../ai/types';

export async function askModel($: Host, req: ModelRequest): Promise<ModelAnswer> {
  try {
    const r = await $.model.complete({
      model: req.tier === 'balanced' ? 'sonnet' : 'haiku',
      system: req.system,
      prompt: [{ text: req.staticPrompt, cache: true }, { text: req.dynamicPrompt }],
      maxTokens: req.maxTokens,
      timeoutMs: req.timeoutMs,
    });
    const u = r.usage;
    const usage = u ? { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 } : null;
    if (r.isAnswered) {
      return { ok: true, text: r.text, usage: usage ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, modelId: typeof r.model === 'string' && r.model.length <= 80 ? r.model : (req.tier === 'balanced' ? 'sonnet' : 'haiku') };
    }
    return { ok: false, reason: r.reason === 'aborted' ? 'timeout' : 'not-answered', usage };
  } catch {
    // Rejeita quando o Claude Code se recusa a enviar (por exemplo, modelo bloqueado pela organização).
    return { ok: false, reason: 'blocked', usage: null };
  }
}
