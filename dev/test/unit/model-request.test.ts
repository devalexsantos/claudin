// The request io/model.ts sends (docs/12, section 2): low effort and room for thinking on top of the reply's cap.
import { describe, expect, test } from 'vitest';
import { askModel } from '../../../plugins/claudin/src/io/model';
import { THINKING_ROOM_TOKENS } from '../../../plugins/claudin/src/ai/types';
import type { Host } from '../../../plugins/claudin/src/host/types';

describe('model request', () => {
  test('asks for low effort and sends the cap plus the room for thinking', async () => {
    const sent: Record<string, unknown>[] = [];
    const $ = { model: { complete: async (r: Record<string, unknown>) => { sent.push(r); return { isAnswered: true, text: '[]', usage: { input_tokens: 1, output_tokens: 1 }, model: 'claude-haiku-5-5' }; } } } as unknown as Host;
    const r = await askModel($, { tier: 'fast', system: 's', staticPrompt: 'a', dynamicPrompt: 'b', maxTokens: 1050, timeoutMs: 1000 });
    expect(r.ok).toBe(true);
    expect(sent[0]).toMatchObject({ model: 'haiku', effort: 'low', maxTokens: 1050 + THINKING_ROOM_TOKENS });
  });
  test('an empty reply keeps the output count, so the log can tell thinking from an early stop', async () => {
    const $ = { model: { complete: async () => ({ isAnswered: false, reason: 'empty-reply', usage: { input_tokens: 10, output_tokens: 3098 } }) } } as unknown as Host;
    const r = await askModel($, { tier: 'fast', system: 's', staticPrompt: 'a', dynamicPrompt: 'b', maxTokens: 1050, timeoutMs: 1000 });
    expect(r).toMatchObject({ ok: false, reason: 'empty-reply', usage: { output: 3098 } });
  });
});
