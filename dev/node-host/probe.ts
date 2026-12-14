// Sondagem do formato real do histórico do Claude Code (Marco 0, docs/03 seção 5).
//
// REGRAS: só nomes de campo, tipos, faixas de tamanho e contagens. Valores só de
// campos de lista fechada (CLOSED). Nenhum caminho de projeto, nenhum texto.
// Saída: um markdown que é lido linha a linha antes de entrar no repositório.
import { readdirSync, readFileSync, statSync, existsSync, createReadStream } from 'node:fs';
import { join, basename } from 'node:path';
import { createInterface } from 'node:readline';

type Counter = Map<string, number>;
const inc = (c: Counter, k: string, n = 1) => c.set(k, (c.get(k) ?? 0) + n);
const top = (c: Counter, n = 60) => [...c.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);

/** Campos cujos valores podem ser listados. Tudo o mais: só tipo e tamanho. */
const CLOSED = new Set([
  'type', 'subtype', 'permissionMode', 'message.model', 'version', 'message.stop_reason', 'stop_reason',
  'message.usage.service_tier', 'message.usage.speed', 'userType', 'isSidechain', 'entrypoint', 'level',
  'message.role', 'message.type', 'rowSource', 'provider', 'credential', 'attachment.type', 'attachment.source',
  'operation', 'isMeta', 'isCompactSummary', 'isApiErrorMessage', 'isDisplayOnly', 'compactMetadata.trigger',
  'dataFlowOn', 'isVisibleInTranscriptOnly', 'origin.kind',
]);

function sizeBand(n: number): string {
  if (n === 0) return '0';
  if (n <= 10) return '1-10';
  if (n <= 100) return '11-100';
  if (n <= 1000) return '101-1k';
  if (n <= 100_000) return '1k-100k';
  return '>100k';
}

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

const WIN_START = Date.UTC(2026, 11, 7, 3, 0, 0);

interface FileInfo { path: string; size: number; mtimeMs: number; kind: 'main' | 'subagent' }

function listHistory(projectsDir: string): { files: FileInfo[]; other: Counter; projectDirs: number } {
  const files: FileInfo[] = [];
  const other: Counter = new Map();
  let projectDirs = 0;
  const walkSub = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) { walkSub(full, `${rel}/${e.name.startsWith('agent-') ? '<agente>' : e.name}`); continue; }
      if (e.name.endsWith('.jsonl')) {
        const st = statSync(full);
        files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs, kind: 'subagent' });
        inc(other, `subagente ${rel}/${e.name.startsWith('agent-') ? 'agent-*' : '*'}.jsonl`);
      } else {
        inc(other, `subagente ${rel}/*${extOf(e.name)}`);
      }
    }
  };
  for (const p of readdirSync(projectsDir, { withFileTypes: true })) {
    if (!p.isDirectory()) { inc(other, `raiz *${extOf(p.name)}`); continue; }
    projectDirs++;
    const pdir = join(projectsDir, p.name);
    for (const e of readdirSync(pdir, { withFileTypes: true })) {
      const full = join(pdir, e.name);
      if (e.isFile()) {
        if (e.name.endsWith('.jsonl') && !e.name.includes('.orphaned-') && !e.name.includes('.superseded-')) {
          const st = statSync(full);
          files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs, kind: 'main' });
        } else inc(other, `projeto *${e.name.includes('.orphaned-') ? '.orphaned-*' : e.name.includes('.superseded-') ? '.superseded-*' : extOf(e.name)}`);
      } else if (e.isDirectory()) {
        for (const s of readdirSync(full, { withFileTypes: true })) {
          if (s.isDirectory() && s.name === 'subagents') walkSub(join(full, s.name), '<sessao>/subagents');
          else inc(other, `<sessao>/${s.isDirectory() ? (SAFE_KEY.test(s.name) ? s.name : '<outra pasta>') + '/' : '*' + extOf(s.name)}`);
        }
      }
    }
  }
  return { files, other, projectDirs };
}

function extOf(name: string): string {
  const m = /(\.[a-z]+(?:\.[a-z]+)?)$/i.exec(name);
  return m ? m[1]!.toLowerCase() : '(sem extensão)';
}

const KEYS_BY_TYPE = new Map<string, Counter>();
const NESTED = new Map<string, Counter>();
const CLOSED_VALUES = new Map<string, Counter>();
const FIELD_TYPES = new Map<string, Counter>();
const TOOL_NAMES: Counter = new Map();
const BLOCK_TYPES: Counter = new Map();
const BASH_INPUT_KEYS: Counter = new Map();
const RESULT_KEYS_BY_TOOL = new Map<string, Counter>();
const PERMISSION_WHERE: Counter = new Map();
const EFFORT_PATHS: Counter = new Map();
const LOOP_HINTS: Counter = new Map();
const Q30: Counter = new Map();
const Q30X: Counter = new Map();
const ID_VALUE = /^[A-Za-z_][A-Za-z0-9_-]{0,30}$/;
const idv = (x: unknown) => (typeof x === 'string' && ID_VALUE.test(x) ? x : x === undefined ? '-' : '(outro)');
const Q9: Counter = new Map();
const COMPACT: Counter = new Map();
const MSG = new Map<string, { lines: number; files: Set<number>; usages: string[]; stamps: Set<string> }>();
const PER_LINE_BLOCKS: Counter = new Map();
const TOOL_USE_NAME_BY_ID = new Map<string, string>();
const RESULTS = { total: 0, withIsError: 0, isErrorTrue: 0 };
const INTERRUPT: Counter = new Map();
const FILE_STATS = { filesWithTurnDuration: 0, turnDuration: 0, nameEqualsSession: 0, nameDiffersSession: 0, mainSidechainTrue: 0, subSidechainTrue: 0, subLines: 0, mainLines: 0 };
const SUB_RANGES = new Map<string, { start: number; end: number }[]>();
const MAIN_FILE_SESSIONS = new Map<string, string>();

function noteClosed(path: string, v: unknown) {
  if (!CLOSED.has(path)) return;
  if (typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') inc(CLOSED_VALUES.get(path) ?? CLOSED_VALUES.set(path, new Map()).get(path)!, String(v));
}

function noteKeys(map: Map<string, Counter>, name: string, obj: Record<string, unknown>, prefix = '') {
  const c = map.get(name) ?? map.set(name, new Map()).get(name)!;
  for (const [k, v] of Object.entries(obj)) {
    if (!SAFE_KEY.test(k)) { inc(c, '(chave fora do padrão, não mostrada)'); continue; }
    inc(c, k);
    const path = prefix + k;
    const tc = FIELD_TYPES.get(`${name} · ${path}`) ?? FIELD_TYPES.set(`${name} · ${path}`, new Map()).get(`${name} · ${path}`)!;
    inc(tc, typeof v === 'string' ? `string(${sizeBand(v.length)})` : typeOf(v));
    noteClosed(path, v);
  }
}

/** Chave com cara de nome de campo: letras, dígitos e _, até 40. */
const SAFE_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

function scanPaths(v: unknown, path: string, depth: number) {
  if (depth > 5 || v === null || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v.slice(0, 50)) scanPaths(x, path + '[]', depth + 1); return; }
  const entries = Object.entries(v as Record<string, unknown>);
  // Objeto com chaves que não são identificadores (caminhos, textos, ids): é conteúdo. Não desce.
  if (entries.length > 40 || entries.some(([k]) => !SAFE_KEY.test(k))) return;
  for (const [k, x] of entries) {
    const p = path ? `${path}.${k}` : k;
    if (/effort|thinking|reasoning/i.test(k)) inc(EFFORT_PATHS, p);
    if (/loop|cron|schedul|wakeup|routine|recurr/i.test(k)) inc(LOOP_HINTS, `chave ${p}`);
    if (k === 'permissionMode') inc(PERMISSION_WHERE, p);
    scanPaths(x, p, depth + 1);
  }
}

function asText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content) && content.every((b) => b && typeof b === 'object' && (b as { type?: string }).type === 'text')) {
    return content.map((b) => String((b as { text?: unknown }).text ?? '')).join('\n');
  }
  return null;
}

function classifyUser(o: Record<string, unknown>, fileKind: 'main' | 'subagent') {
  const msg = (o['message'] ?? {}) as Record<string, unknown>;
  const content = msg['content'];
  const blocks = Array.isArray(content) ? (content as Record<string, unknown>[]) : [];
  const hasToolResult = blocks.some((b) => b && b['type'] === 'tool_result');
  const text = asText(content);
  inc(Q30, 'total de linhas user');

  if (fileKind === 'subagent') { inc(Q30, 'em arquivo de subagente'); return; }
  if (o['isSidechain'] === true) { inc(Q30, 'isSidechain verdadeiro (arquivo principal)'); return; }
  if (hasToolResult) { inc(Q30, 'com bloco tool_result'); return; }
  if (o['isCompactSummary'] === true) { inc(Q30, 'isCompactSummary'); return; }
  if (o['isMeta'] === true) { inc(Q30, 'isMeta verdadeiro'); return; }
  if ('toolUseResult' in o) { inc(Q30, 'tem toolUseResult sem bloco tool_result'); return; }
  if (text === null) {
    const kinds = [...new Set(blocks.map((b) => String(b?.['type'])))].sort().join('+');
    inc(Q30, `conteúdo em blocos não só de texto: ${kinds || '(vazio)'}`);
    return;
  }
  const t = text.trimStart();
  if (/^<(command-name|command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|bash-input|bash-stdout|bash-stderr)>/.test(t)) {
    inc(Q30, `texto começa com marca de comando <${/^<([a-z-]+)>/.exec(t)![1]}>`);
    return;
  }
  if (/^<system-reminder>/.test(t)) { inc(Q30, 'texto começa com <system-reminder>'); return; }
  if (/^<[a-z][a-z-]*>/.test(t)) { inc(Q30, 'texto começa com outra marca <…> (nome não mostrado)'); return; }
  if (/^\[Request interrupted by user/.test(t)) { inc(Q30, 'aviso de interrupção [Request interrupted…]'); inc(INTERRUPT, 'linha user com [Request interrupted by user…]'); return; }
  if (/^Caveat: /.test(t)) { inc(Q30, 'começa com "Caveat: "'); return; }
  inc(Q30, 'CANDIDATO: texto digitado pela pessoa');
  if (text.includes('<system-reminder>')) inc(Q30, '  (candidato que contém <system-reminder> no meio)');
  inc(Q30, `  candidato com tamanho ${sizeBand(text.length)}`);
  if (typeof o['promptId'] === 'string') inc(Q30, '  candidato com promptId');
  if (o['origin'] !== undefined) inc(Q30, `  candidato com origin`);
}

function classifyUserX(o: Record<string, unknown>, fileKind: 'main' | 'subagent') {
  const snap = new Map(Q30);
  classifyUser(o, fileKind);
  let label = '?';
  for (const [k, v] of Q30) if (!k.startsWith(' ') && k !== 'total de linhas user' && (snap.get(k) ?? 0) !== v) label = k;
  const og = o['origin'] as Record<string, unknown> | undefined;
  inc(Q30X, `${idv(og && typeof og === 'object' ? og['kind'] : undefined)} · ${idv(o['promptSource'])} · ${label}`);
}

async function scanFile(f: FileInfo, idx: number) {
  const rl = createInterface({ input: createReadStream(f.path, { encoding: 'utf8' }), crlfDelay: Infinity });
  let hasTurnDuration = false;
  let first = Infinity;
  let last = 0;
  let sessionIdSeen: string | null = null;
  for await (const line of rl) {
    if (!line) continue;
    let o: Record<string, unknown>;
    try { o = JSON.parse(line); } catch { inc(Q9, 'linha inválida'); continue; }
    if (f.kind === 'main') FILE_STATS.mainLines++; else FILE_STATS.subLines++;
    const type = typeof o['type'] === 'string' ? (o['type'] as string) : '(sem tipo)';
    const sub = typeof o['subtype'] === 'string' ? `/${o['subtype']}` : '';
    noteKeys(KEYS_BY_TYPE, `${type}${sub}`, o);
    scanPaths(o, '', 0);
    if (typeof o['sessionId'] === 'string' && sessionIdSeen === null) sessionIdSeen = o['sessionId'];
    if (o['isSidechain'] === true) { if (f.kind === 'main') FILE_STATS.mainSidechainTrue++; else FILE_STATS.subSidechainTrue++; }
    const ts = typeof o['timestamp'] === 'string' ? Date.parse(o['timestamp']) : NaN;
    if (!Number.isNaN(ts)) { first = Math.min(first, ts); last = Math.max(last, ts); }
    if (type === 'system' && o['subtype'] === 'turn_duration') { hasTurnDuration = true; FILE_STATS.turnDuration++; }
    if (type === 'system' && o['subtype'] === 'compact_boundary') {
      inc(COMPACT, 'linhas system/compact_boundary');
      const cm = o['compactMetadata'];
      if (cm && typeof cm === 'object') { noteKeys(NESTED, 'compactMetadata', cm as Record<string, unknown>, 'compactMetadata.'); }
    }
    if (o['isCompactSummary'] === true) inc(COMPACT, 'linhas com isCompactSummary');
    if (type === 'permission-mode') inc(PERMISSION_WHERE, '(linha de controle permission-mode)');
    if (type === 'attachment' && o['attachment'] && typeof o['attachment'] === 'object') {
      noteKeys(NESTED, 'attachment', o['attachment'] as Record<string, unknown>, 'attachment.');
    }
    if (type === 'cost-state') {
      const mu = o['modelUsage'];
      if (mu && typeof mu === 'object') for (const v of Object.values(mu as object)) if (v && typeof v === 'object') noteKeys(NESTED, 'cost-state.modelUsage[modelo]', v as Record<string, unknown>);
    }
    const msg = o['message'];
    if (msg && typeof msg === 'object') {
      const m = msg as Record<string, unknown>;
      noteKeys(NESTED, `${type}.message`, m, 'message.');
      const usage = m['usage'];
      if (usage && typeof usage === 'object') {
        noteKeys(NESTED, `${type}.message.usage`, usage as Record<string, unknown>, 'message.usage.');
        const cc = (usage as Record<string, unknown>)['cache_creation'];
        if (cc && typeof cc === 'object') noteKeys(NESTED, 'message.usage.cache_creation', cc as Record<string, unknown>, 'message.usage.cache_creation.');
      }
      const content = m['content'];
      if (Array.isArray(content)) {
        inc(PER_LINE_BLOCKS, `${type}: ${content.length > 3 ? '>3' : content.length} blocos`);
        for (const b of content as Record<string, unknown>[]) {
          if (!b || typeof b !== 'object') continue;
          inc(BLOCK_TYPES, `${type}: ${String(b['type'])}`);
          if (b['type'] === 'tool_use') {
            const name = String(b['name']);
            inc(TOOL_NAMES, name.startsWith('mcp__') ? `mcp__<servidor>__<ferramenta>` : name);
            if (typeof b['id'] === 'string') TOOL_USE_NAME_BY_ID.set(b['id'], name.startsWith('mcp__') ? 'mcp' : name);
            if (name === 'Bash' && b['input'] && typeof b['input'] === 'object') for (const k of Object.keys(b['input'] as object)) inc(BASH_INPUT_KEYS, SAFE_KEY.test(k) ? k : '(fora do padrão)');
          }
          if (b['type'] === 'tool_result') {
            RESULTS.total++;
            if ('is_error' in b) { RESULTS.withIsError++; if (b['is_error'] === true) RESULTS.isErrorTrue++; }
            const tool = TOOL_USE_NAME_BY_ID.get(String(b['tool_use_id'])) ?? '(sem par)';
            const tur = o['toolUseResult'];
            if (tur && typeof tur === 'object' && !Array.isArray(tur)) {
              const c = RESULT_KEYS_BY_TOOL.get(tool) ?? RESULT_KEYS_BY_TOOL.set(tool, new Map()).get(tool)!;
              for (const k of Object.keys(tur as object)) inc(c, SAFE_KEY.test(k) ? k : '(fora do padrão)');
              if ((tur as Record<string, unknown>)['interrupted'] === true) inc(INTERRUPT, `toolUseResult.interrupted verdadeiro (${tool})`);
            } else if (typeof tur === 'string') {
              const c = RESULT_KEYS_BY_TOOL.get(tool) ?? RESULT_KEYS_BY_TOOL.set(tool, new Map()).get(tool)!;
              inc(c, '(toolUseResult é texto)');
            }
          }
        }
      }
      if (type === 'assistant') {
        const id = typeof m['id'] === 'string' ? m['id'] : null;
        if (!usage) inc(Q9, 'assistant sem message.usage');
        if (m['model'] === '<synthetic>') inc(Q9, 'assistant com modelo <synthetic>');
        if (o['isApiErrorMessage'] === true) inc(Q9, 'assistant com isApiErrorMessage');
        if (o['requestId'] === null || o['requestId'] === undefined) inc(Q9, 'assistant sem requestId');
        if (id) {
          const rec = MSG.get(id) ?? MSG.set(id, { lines: 0, files: new Set(), usages: [], stamps: new Set() }).get(id)!;
          rec.lines++;
          rec.files.add(idx);
          if (usage) rec.usages.push(JSON.stringify(usage, Object.keys(usage as object).sort()));
          if (typeof o['timestamp'] === 'string') rec.stamps.add(o['timestamp']);
        }
      }
    }
    if (type === 'user') classifyUserX(o, f.kind);
  }
  if (hasTurnDuration) FILE_STATS.filesWithTurnDuration++;
  if (f.kind === 'main') {
    const stem = basename(f.path, '.jsonl');
    if (sessionIdSeen !== null) { if (stem === sessionIdSeen) FILE_STATS.nameEqualsSession++; else FILE_STATS.nameDiffersSession++; }
    MAIN_FILE_SESSIONS.set(f.path, stem);
  } else if (Number.isFinite(first)) {
    const parent = f.path.split('/subagents/')[0]!;
    const arr = SUB_RANGES.get(parent) ?? SUB_RANGES.set(parent, []).get(parent)!;
    arr.push({ start: first, end: last });
  }
}

function shapeOf(v: unknown, d = 0): unknown {
  if (Array.isArray(v)) return v.length ? [`array(${v.length})`, shapeOf(v[0], d + 1)] : 'array(0)';
  if (v && typeof v === 'object') {
    if (d >= 4) return 'object';
    const ks = Object.keys(v);
    if (ks.length > 25 || ks.some((k) => /[\\/.:@\s]/.test(k) || k.length > 40)) return shapeKeyed(v);
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) o[k] = shapeOf((v as Record<string, unknown>)[k], d + 1);
    return o;
  }
  return typeof v === 'string' ? `string(${sizeBand(v.length)})` : typeOf(v);
}

/** Forma de um objeto cujas chaves são identificadores (datas, caminhos): conta as chaves e mostra a forma de um valor. */
function shapeKeyed(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return shapeOf(v);
  const vals = Object.values(v);
  return { '(chaves)': `${vals.length} chaves (não listadas)`, '(forma de um valor)': vals.length ? shapeOf(vals[0], 1) : null };
}

const lines: string[] = [];
const w = (s = '') => lines.push(s);
const table = (head: string[], rows: (string | number)[][]) => {
  w(`| ${head.join(' | ')} |`);
  w(`| ${head.map(() => ':-').join(' | ')} |`);
  for (const r of rows) w(`| ${r.map((x) => String(x).replace(/\|/g, '\\|')).join(' | ')} |`);
  w();
};
const code = (obj: unknown) => { w('```json'); w(JSON.stringify(obj, null, 2)); w('```'); w(); };

export async function probe(home: string, toolVersion: string): Promise<string> {
  const claudeDir = process.env['CLAUDE_CONFIG_DIR'] ?? join(home, '.claude');
  const projectsDir = join(claudeDir, 'projects');
  const { files, other, projectDirs } = listHistory(projectsDir);
  const mains = files.filter((f) => f.kind === 'main');
  const recent = [...mains].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 20);
  const sample = new Set<string>([...recent.map((f) => f.path), ...files.filter((f) => f.mtimeMs >= WIN_START).map((f) => f.path)]);
  // subagentes das conversas da amostra entram junto
  for (const f of files) if (f.kind === 'subagent' && [...sample].some((p) => f.path.startsWith(p.replace(/\.jsonl$/, '/')))) sample.add(f.path);
  const chosen = files.filter((f) => sample.has(f.path));
  let i = 0;
  for (const f of chosen) await scanFile(f, i++);

  w('# Formato observado: histórico do Claude Code');
  w();
  w(`Gerado por \`npm run probe\` (dev/node-host/probe.ts) em ${new Date().toISOString().slice(0, 10)}, Claude Code ${toolVersion}. Só nomes de campo, tipos, faixas de tamanho e contagens; valores só de campos de lista fechada. Caminhos de projeto não aparecem.`);
  w();
  w('## 1. Inventário');
  w();
  const mb = (n: number) => (n / 1e6).toFixed(1);
  table(['Item', 'Valor'], [
    ['pastas de projeto', projectDirs],
    ['arquivos de conversa (principais)', mains.length],
    ['arquivos de subagente (.jsonl)', files.length - mains.length],
    ['tamanho total (MB)', mb(files.reduce((a, f) => a + f.size, 0))],
    ['maior arquivo (MB)', mb(Math.max(...files.map((f) => f.size)))],
    ['arquivos acima de 4 MiB', files.filter((f) => f.size > 4 * 1024 * 1024).length],
    ['amostra lida: arquivos', chosen.length],
    ['amostra lida: MB', mb(chosen.reduce((a, f) => a + f.size, 0))],
    ['amostra: linhas em arquivo principal', FILE_STATS.mainLines],
    ['amostra: linhas em arquivo de subagente', FILE_STATS.subLines],
  ]);
  w('Outros arquivos encontrados em `projects/` (padrão de nome → quantidade):');
  w();
  table(['Padrão', 'Qtd'], top(other));

  w('## 2. Tipos de linha e chaves de primeiro nível');
  w();
  for (const [t, c] of [...KEYS_BY_TYPE.entries()].sort((a, b) => (b[1].get('type') ?? 0) - (a[1].get('type') ?? 0))) {
    const n = Math.max(...c.values());
    w(`**${t}** (${n} linhas): ${top(c, 80).map(([k, v]) => (v === n ? k : `${k} (${v})`)).join(', ')}`);
    w();
  }
  w('## 3. Chaves aninhadas');
  w();
  for (const [t, c] of NESTED) {
    w(`**${t}**: ${top(c, 80).map(([k, v]) => `${k} (${v})`).join(', ')}`);
    w();
  }
  w('## 4. Valores de campos de lista fechada');
  w();
  for (const [k, c] of [...CLOSED_VALUES.entries()].sort()) {
    w(`**${k}**: ${top(c, 40).map(([v, n]) => `\`${v}\` (${n})`).join(', ')}`);
    w();
  }
  w('## 5. Ferramentas e blocos');
  w();
  table(['Ferramenta', 'Pedidos'], top(TOOL_NAMES, 60));
  table(['Tipo de bloco', 'Qtd'], top(BLOCK_TYPES));
  table(['Blocos por linha', 'Linhas'], top(PER_LINE_BLOCKS));
  w(`Chaves de \`input\` da ferramenta Bash: ${top(BASH_INPUT_KEYS).map(([k, v]) => `${k} (${v})`).join(', ')}`);
  w();
  w('Chaves de `toolUseResult` por ferramenta:');
  w();
  for (const [tool, c] of [...RESULT_KEYS_BY_TOOL.entries()].sort((a, b) => [...b[1].values()].reduce((x, y) => x + y, 0) - [...a[1].values()].reduce((x, y) => x + y, 0)).slice(0, 25)) {
    w(`- **${tool}**: ${top(c, 30).map(([k, v]) => `${k} (${v})`).join(', ')}`);
  }
  w();

  // Q1, Q8, Q10
  let dupGroups = 0, usageDiffers = 0, crossFile = 0, multiStamp = 0;
  const lineDist: Counter = new Map();
  for (const r of MSG.values()) {
    inc(lineDist, r.lines > 5 ? '>5' : String(r.lines));
    if (r.lines > 1) dupGroups++;
    if (new Set(r.usages).size > 1) usageDiffers++;
    if (r.files.size > 1) crossFile++;
    if (r.stamps.size > 1) multiStamp++;
  }
  // Q29
  let maxParallel = 0, sessionsWithOverlap = 0;
  for (const ranges of SUB_RANGES.values()) {
    const ev = ranges.flatMap((r) => [[r.start, 1], [r.end, -1]] as [number, number][]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let cur = 0, mx = 0;
    for (const [, d] of ev) { cur += d; mx = Math.max(mx, cur); }
    maxParallel = Math.max(maxParallel, mx);
    if (mx > 1) sessionsWithOverlap++;
  }

  // Configuração: só nomes de chave
  const keysOf = (p: string) => { try { const v = JSON.parse(readFileSync(p, 'utf8')); return v && typeof v === 'object' ? Object.keys(v).sort() : typeOf(v); } catch { return '(ausente ou ilegível)'; } };
  const claudeJsonPath = join(home, '.claude.json');
  let claudeJson: Record<string, unknown> = {};
  try { claudeJson = JSON.parse(readFileSync(claudeJsonPath, 'utf8')); } catch { /* ausente */ }
  const projEntries = claudeJson['projects'] && typeof claudeJson['projects'] === 'object' ? Object.values(claudeJson['projects'] as object) : [];
  const projKeyUnion: Counter = new Map();
  let projWithMcp = 0;
  for (const pe of projEntries) if (pe && typeof pe === 'object') { for (const k of Object.keys(pe)) inc(projKeyUnion, k); const m = (pe as Record<string, unknown>)['mcpServers']; if (m && typeof m === 'object' && Object.keys(m).length) projWithMcp++; }
  const topMcp = claudeJson['mcpServers'] && typeof claudeJson['mcpServers'] === 'object' ? Object.keys(claudeJson['mcpServers'] as object).length : 0;
  let installed: unknown = null;
  try { installed = JSON.parse(readFileSync(join(claudeDir, 'plugins', 'installed_plugins.json'), 'utf8')); } catch { /* ausente */ }
  let userSettings: Record<string, unknown> = {};
  try { userSettings = JSON.parse(readFileSync(join(claudeDir, 'settings.json'), 'utf8')); } catch { /* ausente */ }
  const hooks = userSettings['hooks'];
  const hookShape = hooks && typeof hooks === 'object' ? Object.fromEntries(Object.entries(hooks as object).map(([ev, arr]) => [ev, Array.isArray(arr) ? shapeOf(arr[0]) : typeOf(arr)])) : null;

  w('## 6. Configuração (só nomes de chave)');
  w();
  w(`- \`~/.claude.json\`, chaves de primeiro nível: ${Array.isArray(keysOf(claudeJsonPath)) ? (keysOf(claudeJsonPath) as string[]).join(', ') : keysOf(claudeJsonPath)}`);
  w(`- \`~/.claude.json\` → \`mcpServers\` no topo: ${topMcp} servidores (nomes não listados aqui)`);
  w(`- \`~/.claude.json\` → \`projects\`: ${projEntries.length} entradas (chaves são caminhos; não listadas). Chaves de cada entrada: ${top(projKeyUnion, 60).map(([k, v]) => `${k} (${v})`).join(', ')}. Entradas com \`mcpServers\` não vazio: ${projWithMcp}`);
  w(`- \`plugins/installed_plugins.json\`:`);
  w();
  code(installed && typeof installed === 'object' ? Object.fromEntries(Object.entries(installed as object).map(([k, v]) => [k, k === 'plugins' ? shapeKeyed(v) : shapeOf(v)])) : '(ausente)');
  w(`- \`settings.json\` do usuário, chaves: ${Object.keys(userSettings).sort().join(', ')}`);
  w(`- forma de \`hooks\` em \`settings.json\` do usuário (evento → forma do primeiro item):`);
  w();
  code(hookShape);

  // usage-data
  const ud = join(claudeDir, 'usage-data');
  const udInfo: (string | number)[][] = [];
  const metaShapes: Counter = new Map();
  const facetKeyTypes = new Map<string, Counter>();
  let metaNameMatches = 0, metaCount = 0, facetCount = 0;
  if (existsSync(ud)) {
    for (const e of readdirSync(ud, { withFileTypes: true })) {
      if (e.isDirectory()) {
        const items = readdirSync(join(ud, e.name));
        const mt = items.map((n) => statSync(join(ud, e.name, n)).mtimeMs);
        udInfo.push([`${e.name}/`, items.length, mt.length ? new Date(Math.min(...mt)).toISOString().slice(0, 10) : '-', mt.length ? new Date(Math.max(...mt)).toISOString().slice(0, 10) : '-']);
      } else {
        udInfo.push([`*${extOf(e.name)}${/\d{4}/.test(e.name) ? ' (datado)' : ''}`, 1, new Date(statSync(join(ud, e.name)).mtimeMs).toISOString().slice(0, 10), '']);
      }
    }
    const sm = join(ud, 'session-meta');
    if (existsSync(sm)) for (const n of readdirSync(sm).sort().slice(-20)) {
      try { const v = JSON.parse(readFileSync(join(sm, n), 'utf8')); metaCount++; inc(metaShapes, JSON.stringify(shapeOf(v))); if (v && typeof v === 'object' && basename(n, '.json') === (v as Record<string, unknown>)['session_id']) metaNameMatches++; } catch { inc(metaShapes, '(ilegível)'); }
    }
    const fc = join(ud, 'facets');
    if (existsSync(fc)) for (const n of readdirSync(fc).sort().slice(-20)) {
      try {
        const v = JSON.parse(readFileSync(join(fc, n), 'utf8')) as Record<string, unknown>;
        facetCount++;
        for (const [k, x] of Object.entries(v)) {
          const c = facetKeyTypes.get(k) ?? facetKeyTypes.set(k, new Map()).get(k)!;
          inc(c, typeof x === 'string' ? `string(${sizeBand(x.length)})` : Array.isArray(x) ? `array(${x.length ? typeOf(x[0]) : 'vazia'})` : x && typeof x === 'object' ? `object{${Object.keys(x).length} chaves}` : typeOf(x));
        }
      } catch { /* ilegível */ }
    }
  }
  w('## 7. `usage-data/` (Q17 a Q19)');
  w();
  table(['Item', 'Qtd', 'Mais antigo', 'Mais novo'], udInfo);
  w(`session-meta lidos: ${metaCount}; nome do arquivo igual a \`session_id\`: ${metaNameMatches}. Formas distintas:`);
  w();
  for (const [s, n] of top(metaShapes, 5)) { w(`(${n} arquivos)`); code(JSON.parse(s.startsWith('(') ? '"' + s + '"' : s)); }
  w(`facets lidos: ${facetCount}. Chave → tipos (os valores dos campos de lista fechada vêm na seção 7.1, depois da conferência):`);
  w();
  table(['Chave', 'Tipos'], [...facetKeyTypes.entries()].map(([k, c]) => [k, top(c).map(([t, n]) => `${t} ×${n}`).join(', ')]));

  // stats-cache
  let sc: Record<string, unknown> | null = null;
  try { sc = JSON.parse(readFileSync(join(claudeDir, 'stats-cache.json'), 'utf8')); } catch { sc = null; }
  w('## 8. `stats-cache.json` (Q26)');
  w();
  if (sc) {
    const da = Array.isArray(sc['dailyActivity']) ? (sc['dailyActivity'] as Record<string, unknown>[]) : [];
    const dates = da.map((d) => String(d['date'])).sort();
    code(Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, k === 'modelUsage' || k === 'hourCounts' ? shapeKeyed(v) : shapeOf(v)])));
    table(['Item', 'Valor'], [
      ['lastComputedDate', String(sc['lastComputedDate'] ?? '-')],
      ['version', String(sc['version'] ?? '-')],
      ['dailyActivity: dias', dates.length],
      ['dailyActivity: primeiro dia', dates[0] ?? '-'],
      ['dailyActivity: último dia', dates.at(-1) ?? '-'],
      ['firstSessionDate', String(sc['firstSessionDate'] ?? '-').slice(0, 10)],
      ['modelos em modelUsage', sc['modelUsage'] && typeof sc['modelUsage'] === 'object' ? Object.keys(sc['modelUsage'] as object).join(', ') : '-'],
    ]);
  } else w('ausente ou ilegível.');

  w('## 9. Respostas');
  w();
  const msgTotal = MSG.size;
  const pctOf = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
  table(['#', 'Resposta (só números e nomes de campo)'], [
    ['Q1', `${msgTotal} message.id distintos em linhas assistant; ${dupGroups} com mais de uma linha; usage diferente entre as linhas do mesmo id em ${usageDiffers}. Distribuição de linhas por id: ${top(lineDist).map(([k, v]) => `${k}: ${v}`).join(', ')}`],
    ['Q2', `message.usage.cache_creation presente em ${NESTED.get('message.usage.cache_creation') ? Math.max(...NESTED.get('message.usage.cache_creation')!.values()) : 0} linhas; chaves: ${NESTED.get('message.usage.cache_creation') ? top(NESTED.get('message.usage.cache_creation')!).map(([k]) => k).join(', ') : '-'}`],
    ['Q3', `permissionMode aparece em: ${top(PERMISSION_WHERE).map(([k, v]) => `${k} (${v})`).join(', ') || 'nenhum lugar'}. Por tipo de linha: ${[...KEYS_BY_TYPE.entries()].filter(([, c]) => c.has('permissionMode')).map(([t, c]) => `${t} (${c.get('permissionMode')})`).join(', ') || '-'}`],
    ['Q4', `subagentes: padrões em §1; isSidechain verdadeiro em ${FILE_STATS.subSidechainTrue} de ${FILE_STATS.subLines} linhas de subagente e em ${FILE_STATS.mainSidechainTrue} de ${FILE_STATS.mainLines} linhas de arquivo principal`],
    ['Q5', `${top(COMPACT).map(([k, v]) => `${k}: ${v}`).join('; ') || 'nenhuma compactação na amostra'}; chaves de compactMetadata em §3`],
    ['Q6', `system/turn_duration: ${FILE_STATS.turnDuration} linhas, em ${FILE_STATS.filesWithTurnDuration} de ${chosen.length} arquivos`],
    ['Q7', `Bash input: ${top(BASH_INPUT_KEYS).map(([k]) => k).join(', ')}; toolUseResult por ferramenta em §5`],
    ['Q8', `ids com mais de um timestamp: ${multiStamp} de ${dupGroups} ids repetidos; blocos por linha em §5`],
    ['Q9', top(Q9).map(([k, v]) => `${k}: ${v}`).join('; ') || 'nenhum caso'],
    ['Q10', `nome do arquivo = sessionId em ${FILE_STATS.nameEqualsSession}, diferente em ${FILE_STATS.nameDiffersSession}; message.id em mais de um arquivo: ${crossFile}`],
    ['Q11', `ver §6 (mcpServers no topo: ${topMcp}; entradas de projeto com mcpServers: ${projWithMcp})`],
    ['Q12', 'ver §6'],
    ['Q13', 'ver §6'],
    ['Q14', `chaves da linha session-owner: ${KEYS_BY_TYPE.get('session-owner') ? top(KEYS_BY_TYPE.get('session-owner')!).map(([k]) => k).join(', ') : '-'}; tipos em §2`],
    ['Q15', CLOSED_VALUES.get('message.model') ? top(CLOSED_VALUES.get('message.model')!).map(([k, v]) => `${k} (${v})`).join(', ') : '-'],
    ['Q16', 'ver §5'],
    ['Q17', 'ver §7'],
    ['Q18', `ver §7; nome do arquivo igual a session_id em ${metaNameMatches} de ${metaCount}`],
    ['Q19', 'ver §7 e §7.1'],
    ['Q20', `${RESULTS.total} resultados de ferramenta; com is_error: ${RESULTS.withIsError} (${pctOf(RESULTS.withIsError, RESULTS.total)}); is_error verdadeiro: ${RESULTS.isErrorTrue} (${pctOf(RESULTS.isErrorTrue, RESULTS.total)})`],
    ['Q21', top(INTERRUPT).map(([k, v]) => `${k}: ${v}`).join('; ') || 'nenhum sinal encontrado'],
    ['Q22', top(EFFORT_PATHS, 20).map(([k, v]) => `${k} (${v})`).join(', ') || 'nenhum campo'],
    ['Q23', 'ver §2 e §3: chaves de attachment, de linhas de subagente e dos registros model-calls'],
    ['Q26', 'ver §8'],
    ['Q28', `${top(LOOP_HINTS, 20).map(([k, v]) => `${k} (${v})`).join(', ') || 'nenhuma chave'}; ferramentas de agendamento em §5`],
    ['Q29', `conversas com subagentes sobrepostos no tempo: ${sessionsWithOverlap} de ${SUB_RANGES.size}; maior número ao mesmo tempo: ${maxParallel}`],
    ['Q30', 'ver §10'],
  ]);
  w('## 10. Linhas `user`: o que é texto digitado pela pessoa (Q30)');
  w();
  w('Classificação em ordem (a primeira regra que casa vence). Só contagens.');
  w();
  table(['Caso', 'Linhas'], [...Q30.entries()]);
  w('### 10.1 Cruzamento com `origin.kind` e `promptSource`');
  w();
  w('`origin.kind · promptSource · classificação acima` (só valores com forma de identificador; outros aparecem como `(outro)`).');
  w();
  table(['Combinação', 'Linhas'], top(Q30X, 40));
  return lines.join('\n') + '\n';
}
