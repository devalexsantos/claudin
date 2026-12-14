// O que a pessoa digitou (docs/12, seção 4.1; resposta da Q30). Regra estrita: na dúvida, fica de fora.
// Vale: linha `user` de arquivo principal, com `origin.kind` = 'human' e `promptSource` 'typed' ou 'queued',
// sem `isMeta`, sem `isCompactSummary`, sem `tool_result`, só blocos de texto. Sugestão aceita fica de fora.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Texto digitado pela pessoa nesta linha de conversa, ou null. O texto nunca é guardado: vive só na chamada. */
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
