// Linhas de um arquivo de conversa → FileRecords (docs/03, seção 1.4, com o que a sondagem do Marco 0 mostrou).
// A linha é interpretada, os sinais são extraídos e a linha é descartada. Nenhum texto fica guardado.
import { findSecrets } from '../project/secrets';
import type { CallAttribution, FileRecords, ModelCall, SecretSeen, SideCallSource, TimelineEvent, ToolUse } from '../model/types';
import { mergeCall } from './merge';
import { contextOf, normalizeUsage } from './session-line';
import { classifyTool, diagnosticToolName } from '../classify/activity';

/** Sobe quando o leitor passa a extrair algo novo: cache de outra versão é relido. */
export const PARSER_VERSION = 6;

/** Tipos de linha vistos na sondagem de 14/12/2026 (docs/formato-observado/claude-code.md, seção 2). */
const KNOWN_LINE_TYPES = new Set([
  'assistant', 'user', 'system', 'attachment', 'api-request', 'api-request-blob', 'api-request-route',
  'api-request-shape', 'data-flow-records', 'data-flow-incomplete', 'last-prompt', 'mode', 'permission-mode',
  'atis-latch', 'ai-title', 'session-owner', 'agent-name', 'queue-operation', 'pr-link', 'file-history-snapshot',
  'file-history-delta', 'frame-link', 'artifact-autoreact-ledger', 'tools-used', 'artifact-comment-monitor',
  'cost-state', 'derived-from', 'fork-context-ref', 'summary', 'custom-title', 'tag',
]);

const PERMISSION_MODES = new Set(['default', 'plan', 'acceptEdits', 'auto', 'dontAsk', 'bypassPermissions']);

export interface FileMeta {
  sessionId: string;
  isSubagentFile: boolean;
  /** `subagents/model-calls/*.jsonl.record` (D35): só as linhas `attachment` do tipo `model_call` contam. */
  isModelCallsFile?: boolean;
}

interface ToolResultSeen { at: number; isError: boolean | null }

export interface FileAccumulator {
  meta: FileMeta;
  calls: Map<string, ModelCall>;
  results: Map<string, ToolResultSeen>;
  /** Instante da primeira linha de cada chamada (a chamada guarda o da última). Não vai para o cache. */
  firstLineAt: Map<string, number>;
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  cwdCounts: Record<string, number>;
  compactions: number;
  invalidLines: number;
  unknownLineTypes: Record<string, number>;
  unknownTools: Record<string, number>;
  cacheSplitUnknown: boolean;
  /** Segredos vistos (S8). O conjunto `secretKeys` evita contar o mesmo valor duas vezes e nunca sai da memória. */
  secrets: SecretSeen[];
  secretKeys: Set<string>;
  /** Envio de cada chamada de fora da conversa, pelo uuid da linha: modelo e origem. Não vai para o cache. */
  sideSent: Map<string, { model: string; source: SideCallSource }>;
}

export function newAccumulator(meta: FileMeta): FileAccumulator {
  return {
    meta,
    calls: new Map(),
    results: new Map(),
    firstLineAt: new Map(),
    timeline: [],
    permissionModes: {},
    cwdCounts: {},
    compactions: 0,
    invalidLines: 0,
    unknownLineTypes: {},
    unknownTools: {},
    cacheSplitUnknown: false,
    secrets: [],
    secretKeys: new Set(),
    sideSent: new Map(),
  };
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function inc(rec: Record<string, number>, key: string): void {
  rec[key] = (rec[key] ?? 0) + 1;
}

function timeOf(o: Obj): number | null {
  const t = o['timestamp'];
  if (typeof t !== 'string') return null;
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}

function shortName(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 120 ? v : null;
}

/** mcp__<servidor>__<ferramenta>: guarda só o servidor (A2), com forma de identificador. */
function mcpName(name: string): string {
  const server = name.split('__')[1] ?? '';
  return /^[A-Za-z0-9_.-]{1,60}$/.test(server) ? `mcp__${server}` : 'mcp__(outro)';
}

function attributionOf(o: Obj): CallAttribution | null {
  const skill = shortName(o['attributionSkill']);
  if (skill) return { kind: 'skill', name: skill };
  const mcp = shortName(o['attributionMcpServer']);
  if (mcp) return { kind: 'mcp-server', name: mcp };
  const agent = shortName(o['attributionAgent']);
  if (agent) return { kind: 'subagent-type', name: agent };
  return null;
}

function addAssistant(acc: FileAccumulator, o: Obj): void {
  const msg = o['message'];
  if (!isObj(msg)) return;
  const usage = msg['usage'];
  if (!isObj(usage)) return; // sem usage: não é chamada (regra 2)
  if (o['isApiErrorMessage'] === true || msg['model'] === '<synthetic>') return;
  const callId = msg['id'];
  if (typeof callId !== 'string' || callId.length === 0) return;
  const at = timeOf(o);
  if (at === null) return;
  const { tokens, splitKnown } = normalizeUsage(usage);
  if (!splitKnown) acc.cacheSplitUnknown = true;
  const toolUses: ToolUse[] = [];
  const content = msg['content'];
  if (Array.isArray(content)) {
    for (const b of content) {
      if (!isObj(b) || b['type'] !== 'tool_use') continue;
      const id = b['id'];
      const name = b['name'];
      if (typeof id !== 'string' || typeof name !== 'string') continue;
      const input = b['input'];
      const background = isObj(input) && input['run_in_background'] === true;
      const cls = classifyTool(name, input);
      if (cls.isUnknown) inc(acc.unknownTools, diagnosticToolName(name));
      const storedName = name.startsWith('mcp__') ? mcpName(name) : cls.isUnknown ? diagnosticToolName(name) : name;
      toolUses.push({ id, name: storedName, activity: cls.activity, startedAt: at, endedAt: null, background, failed: null, shell: cls.shell, sensitiveFile: cls.sensitiveFile });
    }
  }
  const speedRaw = usage['speed'];
  const call: ModelCall = {
    sessionId: acc.meta.sessionId,
    callId,
    at,
    requestedAt: null,
    trigger: 'unknown',
    model: typeof msg['model'] === 'string' ? msg['model'] : 'unknown',
    effort: typeof o['effort'] === 'string' ? o['effort'] : null,
    tokens,
    contextTokens: contextOf(tokens),
    isSubagent: acc.meta.isSubagentFile || o['isSidechain'] === true,
    attributedTo: attributionOf(o),
    speed: speedRaw === 'fast' ? 'fast' : speedRaw === 'standard' ? 'standard' : 'unknown',
    toolUses,
  };
  const prev = acc.calls.get(callId);
  if (prev) acc.calls.set(callId, mergeCall(prev, call));
  else {
    acc.calls.set(callId, call);
    acc.firstLineAt.set(callId, at);
    acc.timeline.push({ at, kind: 'assistant' });
  }
}

function textStartsWith(content: unknown, prefix: string): boolean {
  if (typeof content === 'string') return content.startsWith(prefix);
  if (Array.isArray(content)) {
    for (const b of content) if (isObj(b) && b['type'] === 'text' && typeof b['text'] === 'string') return b['text'].startsWith(prefix);
  }
  return false;
}

/** Pedido digitado pela pessoa, só para saber o instante (o texto não é guardado). */
function isUserPrompt(o: Obj, content: unknown): boolean {
  if (o['isMeta'] === true || o['isCompactSummary'] === true) return false;
  const origin = o['origin'];
  if (isObj(origin)) return origin['kind'] === 'human';
  // Versões sem `origin`: texto que não começa com marca de comando nem de sistema.
  if (typeof content === 'string') return content.length > 0 && !content.startsWith('<') && !content.startsWith('[Request interrupted');
  if (Array.isArray(content)) {
    let hasText = false;
    for (const b of content) {
      if (!isObj(b)) continue;
      if (b['type'] === 'tool_result') return false;
      if (b['type'] === 'text' && typeof b['text'] === 'string' && !b['text'].startsWith('<')) hasText = true;
    }
    return hasText;
  }
  return false;
}

function addUser(acc: FileAccumulator, o: Obj): void {
  const at = timeOf(o);
  if (at === null) return;
  const msg = o['message'];
  const content = isObj(msg) ? msg['content'] : undefined;
  const mode = o['permissionMode'];
  if (typeof mode === 'string') inc(acc.permissionModes, PERMISSION_MODES.has(mode) ? mode : 'other');
  let sawResult = false;
  if (Array.isArray(content)) {
    for (const b of content) {
      if (!isObj(b) || b['type'] !== 'tool_result') continue;
      const id = b['tool_use_id'];
      if (typeof id !== 'string') continue;
      sawResult = true;
      const err = b['is_error'];
      acc.results.set(id, { at, isError: typeof err === 'boolean' ? err : null });
    }
  }
  if (sawResult) {
    acc.timeline.push({ at, kind: 'tool-result' });
    return;
  }
  if (textStartsWith(content, '[Request interrupted by user')) {
    acc.timeline.push({ at, kind: 'interruption' });
    return;
  }
  if (!acc.meta.isSubagentFile && isUserPrompt(o, content)) acc.timeline.push({ at, kind: 'user-prompt' });
}

/**
 * Interpreta uma linha. `isLast` marca a sobra do fim do arquivo: se estiver pela metade,
 * é ignorada sem contar como inválida (regra 9).
 */
export function addLine(acc: FileAccumulator, line: string, isLast = false): void {
  if (line.length === 0 || line.trim().length === 0) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    if (!isLast) acc.invalidLines += 1;
    return;
  }
  if (!isObj(parsed)) {
    acc.invalidLines += 1;
    return;
  }
  const o = parsed;
  if (acc.meta.isModelCallsFile) {
    addModelCallLine(acc, o);
    return;
  }
  const type = o['type'];
  if (typeof type !== 'string') {
    inc(acc.unknownLineTypes, '(sem tipo)');
    return;
  }
  if (!KNOWN_LINE_TYPES.has(type)) inc(acc.unknownLineTypes, type.length <= 40 ? type : '(nome longo)');
  const cwd = o['cwd'];
  if (typeof cwd === 'string' && cwd.length > 0 && (type === 'user' || type === 'assistant')) inc(acc.cwdCounts, cwd);
  if (type === 'user' || type === 'assistant') {
    // S8: a linha inteira (pedido, resposta, resultado de ferramenta) é procurada aqui e descartada; fica só tipo e instante.
    const at = timeOf(o);
    if (at !== null) for (const f of findSecrets(line, null, acc.secretKeys)) acc.secrets.push({ type: f.type, at, likely: f.likely });
  }
  switch (type) {
    case 'assistant':
      addAssistant(acc, o);
      return;
    case 'user':
      addUser(acc, o);
      return;
    case 'permission-mode': {
      const m = o['permissionMode'];
      if (typeof m === 'string') inc(acc.permissionModes, PERMISSION_MODES.has(m) ? m : 'other');
      return;
    }
    case 'system': {
      if (o['subtype'] === 'compact_boundary') {
        acc.compactions += 1;
        const at = timeOf(o);
        if (at !== null) acc.timeline.push({ at, kind: 'compaction' });
      }
      return;
    }
    default:
      return;
  }
}

function sideSourceOf(a: Obj): SideCallSource {
  if (a['source'] === 'compact') return 'compaction';
  return a['plugin'] === 'claudin' ? 'claudin' : 'plugin';
}

/**
 * Registro de `model-calls` (Q33; D35): duas linhas `attachment` do tipo `model_call` por chamada, o envio
 * (`sent.model`) e a resposta (`came.usage`, `came.requestId`), ligadas por `parentUuid`. Não há texto do
 * pedido; o resto da linha é ignorado. As outras linhas do arquivo são marcas internas, sem tokens.
 */
function addModelCallLine(acc: FileAccumulator, o: Obj): void {
  if (o['type'] !== 'attachment') return;
  const a = o['attachment'];
  if (!isObj(a) || a['type'] !== 'model_call') return;
  const uuid = o['uuid'];
  const sent = a['sent'];
  if (isObj(sent) && typeof uuid === 'string') {
    const model = typeof sent['model'] === 'string' ? sent['model'] : 'unknown';
    acc.sideSent.set(uuid, { model, source: sideSourceOf(a) });
    return;
  }
  const came = a['came'];
  if (!isObj(came)) return;
  const usage = came['usage'];
  const requestId = came['requestId'];
  const at = timeOf(o);
  if (!isObj(usage) || typeof requestId !== 'string' || requestId.length === 0 || at === null) return;
  const cwd = o['cwd'];
  if (typeof cwd === 'string' && cwd.length > 0) inc(acc.cwdCounts, cwd);
  const parent = o['parentUuid'];
  const s = typeof parent === 'string' ? acc.sideSent.get(parent) : undefined;
  const { tokens, splitKnown } = normalizeUsage(usage);
  if (!splitKnown) acc.cacheSplitUnknown = true;
  const speedRaw = usage['speed'];
  acc.calls.set(`model-call:${requestId}`, {
    sessionId: acc.meta.sessionId,
    callId: `model-call:${requestId}`,
    at,
    requestedAt: null,
    trigger: 'background',
    model: s?.model ?? 'unknown',
    effort: null,
    tokens,
    contextTokens: contextOf(tokens),
    isSubagent: false,
    attributedTo: null,
    speed: speedRaw === 'fast' ? 'fast' : speedRaw === 'standard' ? 'standard' : 'unknown',
    toolUses: [],
    side: s?.source ?? sideSourceOf(a),
  });
}

/** Fecha o arquivo: pareia ferramentas com os resultados vistos nele. */
export function finish(acc: FileAccumulator): FileRecords {
  let unpaired = 0;
  const calls: ModelCall[] = [];
  for (const call of acc.calls.values()) {
    for (const t of call.toolUses) {
      const r = acc.results.get(t.id);
      if (r) {
        t.failed = r.isError;
        if (!t.background) t.endedAt = r.at;
      } else if (!t.background) {
        unpaired += 1;
      }
    }
    calls.push(call);
  }
  calls.sort((a, b) => a.at - b.at);
  acc.timeline.sort((a, b) => a.at - b.at);
  linkRequests(calls.filter((c) => c.side === undefined), acc.timeline, acc.firstLineAt);
  return {
    schemaVersion: 1,
    parserVersion: PARSER_VERSION,
    sessionId: acc.meta.sessionId,
    isSubagentFile: acc.meta.isSubagentFile,
    calls,
    timeline: acc.timeline,
    permissionModes: acc.permissionModes,
    cwdCounts: acc.cwdCounts,
    compactions: acc.compactions,
    secretsSeen: acc.secrets,
    counters: { invalidLines: acc.invalidLines, unknownLineTypes: acc.unknownLineTypes, unknownTools: acc.unknownTools, unpairedToolUses: unpaired },
    cacheSplitUnknown: acc.cacheSplitUnknown,
  };
}

/**
 * P2 (docs/04, seção 2): o pedido de cada chamada é o evento imediatamente anterior no arquivo,
 * se for pedido da pessoa ou resultado de ferramenta. Outro evento antes (chamada, interrupção,
 * compactação) deixa `requestedAt` nulo. A resposta é gravada em várias linhas e a chamada guarda o
 * instante da última (fim da resposta); o evento anterior é procurado antes da primeira linha.
 */
export function linkRequests(calls: ModelCall[], timeline: readonly TimelineEvent[], firstLineAt: ReadonlyMap<string, number> = new Map()): void {
  const ordered = [...calls].sort((a, b) => (firstLineAt.get(a.callId) ?? a.at) - (firstLineAt.get(b.callId) ?? b.at));
  let i = 0;
  let prev: TimelineEvent | null = null;
  for (const c of ordered) {
    const start = firstLineAt.get(c.callId) ?? c.at;
    while (i < timeline.length && (timeline[i] as TimelineEvent).at < start) prev = timeline[i++] as TimelineEvent;
    if (prev && (prev.kind === 'user-prompt' || prev.kind === 'tool-result')) {
      c.requestedAt = prev.at;
      c.trigger = prev.kind === 'user-prompt' ? 'user' : 'tool';
    } else {
      c.requestedAt = null;
      c.trigger = 'unknown';
    }
  }
}

/** Lê um arquivo inteiro já em memória (testes e casos pequenos). */
export function recordsFromText(meta: FileMeta, text: string): FileRecords {
  const acc = newAccumulator(meta);
  const lines = text.split('\n');
  const last = lines.pop() ?? '';
  for (const l of lines) addLine(acc, l);
  addLine(acc, last, true);
  return finish(acc);
}
