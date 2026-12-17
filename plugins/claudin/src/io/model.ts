// The ONLY file with $.model.complete (docs/12, section 2). Fast or balanced tier, never the strongest.
// The request is written as a literal inside the call (the mod validation lists $.model.fork otherwise).
// API failure, timeout and refusal become a ModelAnswer; nothing leaves here as an exception.
import type { Host } from '../host/types';
import { replyCap, type ModelAnswer, type ModelRequest } from '../ai/types';

export async function askModel($: Host, req: ModelRequest): Promise<ModelAnswer> {
  try {
    const r = await $.model.complete({
      model: req.tier === 'balanced' ? 'sonnet' : 'haiku',
      system: req.system,
      prompt: [{ text: req.staticPrompt, cache: true }, { text: req.dynamicPrompt }],
      maxTokens: replyCap(req.maxTokens),
      effort: 'low',
      timeoutMs: req.timeoutMs,
    });
    const u = r.usage;
    const usage = u ? { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 } : null;
    if (r.isAnswered) {
      return { ok: true, text: r.text, usage: usage ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, modelId: typeof r.model === 'string' && r.model.length <= 80 ? r.model : (req.tier === 'balanced' ? 'sonnet' : 'haiku') };
    }
    if (r.reason === 'api-error') return { ok: false, reason: 'api-error', usage, status: typeof r.status === 'number' ? r.status : null };
    return { ok: false, reason: r.reason === 'aborted' ? 'timeout' : 'empty-reply', usage };
  } catch {
    // Rejects when Claude Code refuses to send (for example, a model blocked by the organization).
    return { ok: false, reason: 'blocked', usage: null };
  }
}
