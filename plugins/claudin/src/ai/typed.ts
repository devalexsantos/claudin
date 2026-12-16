// What the person typed (docs/12, section 4.1; answer to Q30). Strict rule: when in doubt, leave it out.
// Counts: a `user` line of a main file, with `origin.kind` = 'human' and `promptSource` 'typed' or 'queued',
// no `isMeta`, no `isCompactSummary`, no `tool_result`, text blocks only. An accepted suggestion stays out.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Text typed by the person in this conversation line, or null. The text is never kept: it lives only in the call. */
export function typedPromptText(line: unknown): string | null {
  if (!isObj(line) || line['type'] !== 'user') return null;
  if (line['isSidechain'] === true || line['isMeta'] === true || line['isCompactSummary'] === true) return null;
  const origin = line['origin'];
  if (!isObj(origin) || origin['kind'] !== 'human') return null;
  const source = line['promptSource'];
  if (source !== 'typed' && source !== 'queued') return null;
  const msg = line['message'];
  const content = isObj(msg) ? msg['content'] : undefined;
  if (typeof content === 'string') return content.trim() === '' ? null : content;
  if (!Array.isArray(content)) return null;
  const parts: string[] = [];
  for (const b of content) {
    if (!isObj(b) || b['type'] !== 'text' || typeof b['text'] !== 'string') return null;
    parts.push(b['text']);
  }
  const text = parts.join('\n');
  return text.trim() === '' ? null : text;
}
