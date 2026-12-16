// Fabricated record of calls made outside the conversation (D35; docs/observed-format/mod.md, Q33).
// Same format as the probe: request and response per call, linked by parentUuid. No real history.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const iso = (ms: number) => new Date(ms).toISOString();
const usage = (input: number, out: number, read = 0, w5 = 0) => ({ input_tokens: input, output_tokens: out, cache_read_input_tokens: read, cache_creation_input_tokens: w5, cache_creation: { ephemeral_5m_input_tokens: w5, ephemeral_1h_input_tokens: 0 } });

/** Fabricated record, in the format seen by the probe (field names only): request and response per call. */
export function modelCallsRecord(at: number): string {
  const lines: unknown[] = [];
  const pair = (n: number, source: string, plugin: string | null, model: string, u: unknown, t: number) => {
    const sent = `s${n}`;
    lines.push({ type: 'attachment', uuid: sent, parentUuid: null, timestamp: iso(t), cwd: '/work/app', attachment: { type: 'model_call', source, ...(plugin ? { plugin } : {}), sent: { model, max_tokens: 1000, headerOnly: 'x' } } });
    lines.push({ type: 'attachment', uuid: `c${n}`, parentUuid: sent, timestamp: iso(t + 2000), cwd: '/work/app', attachment: { type: 'model_call', source, ...(plugin ? { plugin } : {}), came: { isAnswered: true, requestId: `req_${n}`, stop_reason: 'end_turn', usage: u } } });
  };
  pair(1, 'complete', 'claudin', 'claude-haiku-5-5', usage(8_000, 1_000), at);
  pair(2, 'complete', 'claudin', 'claude-haiku-5-5', usage(6_000, 500), at + 60_000);
  pair(3, 'compact', null, 'claude-opus-5-5', usage(2_000, 4_000, 178_000), at + 120_000);
  pair(4, 'complete', 'outro-plugin', 'claude-haiku-5-5', usage(1_000, 100), at + 180_000);
  // Response with no count (not answered) and internal lines without tokens: they do not count.
  lines.push({ type: 'attachment', uuid: 'c5', parentUuid: 's1', timestamp: iso(at + 200_000), attachment: { type: 'model_call', source: 'complete', plugin: 'claudin', came: { isAborted: true, reason: 'x' } } });
  lines.push({ type: 'user', isMeta: true, uuid: 'u1', timestamp: iso(at), message: { role: 'user', content: 'TEXTO-QUE-NAO-PODE-SAIR' } });
  lines.push({ type: 'assistant', uuid: 'a1', timestamp: iso(at), message: { id: 'msg_x', model: 'claude-haiku-5-5', role: 'assistant', content: [], usage: usage(0, 0) } });
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
}


/** Writes the record into the first conversation of the fabricated history in `home`. */
export function addModelCalls(home: string, at: number): void {
  const projects = join(home, '.claude', 'projects');
  const proj = readdirSync(projects).sort()[0]!;
  const main = readdirSync(join(projects, proj)).filter((f) => f.endsWith('.jsonl')).sort()[0]!;
  const dir = join(projects, proj, main.slice(0, -'.jsonl'.length), 'subagents', 'model-calls');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'calls.jsonl.record'), modelCallsRecord(at));
}
