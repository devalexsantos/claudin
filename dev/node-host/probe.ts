// Probe of the real format of the Claude Code history (M0, docs/03 section 5).
//
// RULES: only field names, types, size bands and counts. Values only from
// closed-list fields (CLOSED). No project path, no text.
// Output: a markdown file that is read line by line before it enters the repository.
import { readdirSync, readFileSync, statSync, existsSync, createReadStream } from 'node:fs';
import { join, basename } from 'node:path';
import { createInterface } from 'node:readline';

type Counter = Map<string, number>;
const inc = (c: Counter, k: string, n = 1) => c.set(k, (c.get(k) ?? 0) + n);
const top = (c: Counter, n = 60) => [...c.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);

/** Fields whose values may be listed. Everything else: only type and size. */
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
      if (e.isDirectory()) { walkSub(full, `${rel}/${e.name.startsWith('agent-') ? '<agent>' : e.name}`); continue; }
      if (e.name.endsWith('.jsonl')) {
        const st = statSync(full);
        files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs, kind: 'subagent' });
        inc(other, `subagent ${rel}/${e.name.startsWith('agent-') ? 'agent-*' : '*'}.jsonl`);
      } else {
        inc(other, `subagent ${rel}/*${extOf(e.name)}`);
      }
    }
  };
  for (const p of readdirSync(projectsDir, { withFileTypes: true })) {
    if (!p.isDirectory()) { inc(other, `root *${extOf(p.name)}`); continue; }
    projectDirs++;
    const pdir = join(projectsDir, p.name);
    for (const e of readdirSync(pdir, { withFileTypes: true })) {
      const full = join(pdir, e.name);
      if (e.isFile()) {
        if (e.name.endsWith('.jsonl') && !e.name.includes('.orphaned-') && !e.name.includes('.superseded-')) {
          const st = statSync(full);
          files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs, kind: 'main' });
        } else inc(other, `project *${e.name.includes('.orphaned-') ? '.orphaned-*' : e.name.includes('.superseded-') ? '.superseded-*' : extOf(e.name)}`);
      } else if (e.isDirectory()) {
        for (const s of readdirSync(full, { withFileTypes: true })) {
          if (s.isDirectory() && s.name === 'subagents') walkSub(join(full, s.name), '<session>/subagents');
          else inc(other, `<session>/${s.isDirectory() ? (SAFE_KEY.test(s.name) ? s.name : '<other folder>') + '/' : '*' + extOf(s.name)}`);
        }
      }
    }
  }
  return { files, other, projectDirs };
}

function extOf(name: string): string {
  const m = /(\.[a-z]+(?:\.[a-z]+)?)$/i.exec(name);
  return m ? m[1]!.toLowerCase() : '(no extension)';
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
const idv = (x: unknown) => (typeof x === 'string' && ID_VALUE.test(x) ? x : x === undefined ? '-' : '(other)');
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
    if (!SAFE_KEY.test(k)) { inc(c, '(non-standard key, not shown)'); continue; }
    inc(c, k);
    const path = prefix + k;
    const tc = FIELD_TYPES.get(`${name} · ${path}`) ?? FIELD_TYPES.set(`${name} · ${path}`, new Map()).get(`${name} · ${path}`)!;
    inc(tc, typeof v === 'string' ? `string(${sizeBand(v.length)})` : typeOf(v));
    noteClosed(path, v);
  }
}

/** Key that looks like a field name: letters, digits and _, up to 40. */
const SAFE_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

function scanPaths(v: unknown, path: string, depth: number) {
  if (depth > 5 || v === null || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v.slice(0, 50)) scanPaths(x, path + '[]', depth + 1); return; }
  const entries = Object.entries(v as Record<string, unknown>);
  // Object whose keys are not identifiers (paths, texts, ids): it is content. Do not descend.
  if (entries.length > 40 || entries.some(([k]) => !SAFE_KEY.test(k))) return;
  for (const [k, x] of entries) {
    const p = path ? `${path}.${k}` : k;
    if (/effort|thinking|reasoning/i.test(k)) inc(EFFORT_PATHS, p);
    if (/loop|cron|schedul|wakeup|routine|recurr/i.test(k)) inc(LOOP_HINTS, `key ${p}`);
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
  inc(Q30, 'total user lines');

  if (fileKind === 'subagent') { inc(Q30, 'in a subagent file'); return; }
  if (o['isSidechain'] === true) { inc(Q30, 'isSidechain true (main file)'); return; }
  if (hasToolResult) { inc(Q30, 'with a tool_result block'); return; }
  if (o['isCompactSummary'] === true) { inc(Q30, 'isCompactSummary'); return; }
  if (o['isMeta'] === true) { inc(Q30, 'isMeta true'); return; }
  if ('toolUseResult' in o) { inc(Q30, 'has toolUseResult without a tool_result block'); return; }
  if (text === null) {
    const kinds = [...new Set(blocks.map((b) => String(b?.['type'])))].sort().join('+');
    inc(Q30, `content in blocks that are not only text: ${kinds || '(empty)'}`);
    return;
  }
  const t = text.trimStart();
  if (/^<(command-name|command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|bash-input|bash-stdout|bash-stderr)>/.test(t)) {
    inc(Q30, `text starts with a command tag <${/^<([a-z-]+)>/.exec(t)![1]}>`);
    return;
  }
  if (/^<system-reminder>/.test(t)) { inc(Q30, 'text starts with <system-reminder>'); return; }
  if (/^<[a-z][a-z-]*>/.test(t)) { inc(Q30, 'text starts with another <…> tag (name not shown)'); return; }
  if (/^\[Request interrupted by user/.test(t)) { inc(Q30, 'interruption notice [Request interrupted…]'); inc(INTERRUPT, 'user line with [Request interrupted by user…]'); return; }
  if (/^Caveat: /.test(t)) { inc(Q30, 'starts with "Caveat: "'); return; }
  inc(Q30, 'CANDIDATE: text typed by the person');
  if (text.includes('<system-reminder>')) inc(Q30, '  (candidate containing <system-reminder> in the middle)');
  inc(Q30, `  candidate with size ${sizeBand(text.length)}`);
  if (typeof o['promptId'] === 'string') inc(Q30, '  candidate with promptId');
  if (o['origin'] !== undefined) inc(Q30, `  candidate with origin`);
}

function classifyUserX(o: Record<string, unknown>, fileKind: 'main' | 'subagent') {
  const snap = new Map(Q30);
  classifyUser(o, fileKind);
  let label = '?';
  for (const [k, v] of Q30) if (!k.startsWith(' ') && k !== 'total user lines' && (snap.get(k) ?? 0) !== v) label = k;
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
    try { o = JSON.parse(line); } catch { inc(Q9, 'invalid line'); continue; }
    if (f.kind === 'main') FILE_STATS.mainLines++; else FILE_STATS.subLines++;
    const type = typeof o['type'] === 'string' ? (o['type'] as string) : '(no type)';
    const sub = typeof o['subtype'] === 'string' ? `/${o['subtype']}` : '';
    noteKeys(KEYS_BY_TYPE, `${type}${sub}`, o);
    scanPaths(o, '', 0);
    if (typeof o['sessionId'] === 'string' && sessionIdSeen === null) sessionIdSeen = o['sessionId'];
    if (o['isSidechain'] === true) { if (f.kind === 'main') FILE_STATS.mainSidechainTrue++; else FILE_STATS.subSidechainTrue++; }
    const ts = typeof o['timestamp'] === 'string' ? Date.parse(o['timestamp']) : NaN;
    if (!Number.isNaN(ts)) { first = Math.min(first, ts); last = Math.max(last, ts); }
    if (type === 'system' && o['subtype'] === 'turn_duration') { hasTurnDuration = true; FILE_STATS.turnDuration++; }
    if (type === 'system' && o['subtype'] === 'compact_boundary') {
      inc(COMPACT, 'system/compact_boundary lines');
      const cm = o['compactMetadata'];
      if (cm && typeof cm === 'object') { noteKeys(NESTED, 'compactMetadata', cm as Record<string, unknown>, 'compactMetadata.'); }
    }
    if (o['isCompactSummary'] === true) inc(COMPACT, 'lines with isCompactSummary');
    if (type === 'permission-mode') inc(PERMISSION_WHERE, '(permission-mode control line)');
    if (type === 'attachment' && o['attachment'] && typeof o['attachment'] === 'object') {
      noteKeys(NESTED, 'attachment', o['attachment'] as Record<string, unknown>, 'attachment.');
    }
    if (type === 'cost-state') {
      const mu = o['modelUsage'];
      if (mu && typeof mu === 'object') for (const v of Object.values(mu as object)) if (v && typeof v === 'object') noteKeys(NESTED, 'cost-state.modelUsage[model]', v as Record<string, unknown>);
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
        inc(PER_LINE_BLOCKS, `${type}: ${content.length > 3 ? '>3' : content.length} blocks`);
        for (const b of content as Record<string, unknown>[]) {
          if (!b || typeof b !== 'object') continue;
          inc(BLOCK_TYPES, `${type}: ${String(b['type'])}`);
          if (b['type'] === 'tool_use') {
            const name = String(b['name']);
            inc(TOOL_NAMES, name.startsWith('mcp__') ? `mcp__<server>__<tool>` : name);
            if (typeof b['id'] === 'string') TOOL_USE_NAME_BY_ID.set(b['id'], name.startsWith('mcp__') ? 'mcp' : name);
            if (name === 'Bash' && b['input'] && typeof b['input'] === 'object') for (const k of Object.keys(b['input'] as object)) inc(BASH_INPUT_KEYS, SAFE_KEY.test(k) ? k : '(non-standard)');
          }
          if (b['type'] === 'tool_result') {
            RESULTS.total++;
            if ('is_error' in b) { RESULTS.withIsError++; if (b['is_error'] === true) RESULTS.isErrorTrue++; }
            const tool = TOOL_USE_NAME_BY_ID.get(String(b['tool_use_id'])) ?? '(no pair)';
            const tur = o['toolUseResult'];
            if (tur && typeof tur === 'object' && !Array.isArray(tur)) {
              const c = RESULT_KEYS_BY_TOOL.get(tool) ?? RESULT_KEYS_BY_TOOL.set(tool, new Map()).get(tool)!;
              for (const k of Object.keys(tur as object)) inc(c, SAFE_KEY.test(k) ? k : '(non-standard)');
              if ((tur as Record<string, unknown>)['interrupted'] === true) inc(INTERRUPT, `toolUseResult.interrupted true (${tool})`);
            } else if (typeof tur === 'string') {
              const c = RESULT_KEYS_BY_TOOL.get(tool) ?? RESULT_KEYS_BY_TOOL.set(tool, new Map()).get(tool)!;
              inc(c, '(toolUseResult is text)');
            }
          }
        }
      }
      if (type === 'assistant') {
        const id = typeof m['id'] === 'string' ? m['id'] : null;
        if (!usage) inc(Q9, 'assistant without message.usage');
        if (m['model'] === '<synthetic>') inc(Q9, 'assistant with model <synthetic>');
        if (o['isApiErrorMessage'] === true) inc(Q9, 'assistant with isApiErrorMessage');
        if (o['requestId'] === null || o['requestId'] === undefined) inc(Q9, 'assistant without requestId');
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

/** Shape of an object whose keys are identifiers (dates, paths): counts the keys and shows the shape of one value. */
function shapeKeyed(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return shapeOf(v);
  const vals = Object.values(v);
  return { '(keys)': `${vals.length} keys (not listed)`, '(shape of one value)': vals.length ? shapeOf(vals[0], 1) : null };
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
  // subagents of the sampled conversations come along
  for (const f of files) if (f.kind === 'subagent' && [...sample].some((p) => f.path.startsWith(p.replace(/\.jsonl$/, '/')))) sample.add(f.path);
  const chosen = files.filter((f) => sample.has(f.path));
  let i = 0;
  for (const f of chosen) await scanFile(f, i++);

  w('# Observed format: Claude Code history');
  w();
  w(`Generated by \`npm run probe\` (dev/node-host/probe.ts) on ${new Date().toISOString().slice(0, 10)}, Claude Code ${toolVersion}. Only field names, types, size bands and counts; values only from closed-list fields. Project paths do not appear.`);
  w();
  w('## 1. Inventory');
  w();
  const mb = (n: number) => (n / 1e6).toFixed(1);
  table(['Item', 'Value'], [
    ['project folders', projectDirs],
    ['conversation files (main)', mains.length],
    ['subagent files (.jsonl)', files.length - mains.length],
    ['total size (MB)', mb(files.reduce((a, f) => a + f.size, 0))],
    ['largest file (MB)', mb(Math.max(...files.map((f) => f.size)))],
    ['files above 4 MiB', files.filter((f) => f.size > 4 * 1024 * 1024).length],
    ['sample read: files', chosen.length],
    ['sample read: MB', mb(chosen.reduce((a, f) => a + f.size, 0))],
    ['sample: lines in main files', FILE_STATS.mainLines],
    ['sample: lines in subagent files', FILE_STATS.subLines],
  ]);
  w('Other files found in `projects/` (name pattern → count):');
  w();
  table(['Pattern', 'Count'], top(other));

  w('## 2. Line types and top-level keys');
  w();
  for (const [t, c] of [...KEYS_BY_TYPE.entries()].sort((a, b) => (b[1].get('type') ?? 0) - (a[1].get('type') ?? 0))) {
    const n = Math.max(...c.values());
    w(`**${t}** (${n} lines): ${top(c, 80).map(([k, v]) => (v === n ? k : `${k} (${v})`)).join(', ')}`);
    w();
  }
  w('## 3. Nested keys');
  w();
  for (const [t, c] of NESTED) {
    w(`**${t}**: ${top(c, 80).map(([k, v]) => `${k} (${v})`).join(', ')}`);
    w();
  }
  w('## 4. Values of closed-list fields');
  w();
  for (const [k, c] of [...CLOSED_VALUES.entries()].sort()) {
    w(`**${k}**: ${top(c, 40).map(([v, n]) => `\`${v}\` (${n})`).join(', ')}`);
    w();
  }
  w('## 5. Tools and blocks');
  w();
  table(['Tool', 'Requests'], top(TOOL_NAMES, 60));
  table(['Block type', 'Count'], top(BLOCK_TYPES));
  table(['Blocks per line', 'Lines'], top(PER_LINE_BLOCKS));
  w(`Keys of the Bash tool's \`input\`: ${top(BASH_INPUT_KEYS).map(([k, v]) => `${k} (${v})`).join(', ')}`);
  w();
  w('Keys of `toolUseResult` by tool:');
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

  // Settings: key names only
  const keysOf = (p: string) => { try { const v = JSON.parse(readFileSync(p, 'utf8')); return v && typeof v === 'object' ? Object.keys(v).sort() : typeOf(v); } catch { return '(missing or unreadable)'; } };
  const claudeJsonPath = join(home, '.claude.json');
  let claudeJson: Record<string, unknown> = {};
  try { claudeJson = JSON.parse(readFileSync(claudeJsonPath, 'utf8')); } catch { /* missing */ }
  const projEntries = claudeJson['projects'] && typeof claudeJson['projects'] === 'object' ? Object.values(claudeJson['projects'] as object) : [];
  const projKeyUnion: Counter = new Map();
  let projWithMcp = 0;
  for (const pe of projEntries) if (pe && typeof pe === 'object') { for (const k of Object.keys(pe)) inc(projKeyUnion, k); const m = (pe as Record<string, unknown>)['mcpServers']; if (m && typeof m === 'object' && Object.keys(m).length) projWithMcp++; }
  const topMcp = claudeJson['mcpServers'] && typeof claudeJson['mcpServers'] === 'object' ? Object.keys(claudeJson['mcpServers'] as object).length : 0;
  let installed: unknown = null;
  try { installed = JSON.parse(readFileSync(join(claudeDir, 'plugins', 'installed_plugins.json'), 'utf8')); } catch { /* missing */ }
  let userSettings: Record<string, unknown> = {};
  try { userSettings = JSON.parse(readFileSync(join(claudeDir, 'settings.json'), 'utf8')); } catch { /* missing */ }
  const hooks = userSettings['hooks'];
  const hookShape = hooks && typeof hooks === 'object' ? Object.fromEntries(Object.entries(hooks as object).map(([ev, arr]) => [ev, Array.isArray(arr) ? shapeOf(arr[0]) : typeOf(arr)])) : null;

  w('## 6. Settings (key names only)');
  w();
  w(`- \`~/.claude.json\`, top-level keys: ${Array.isArray(keysOf(claudeJsonPath)) ? (keysOf(claudeJsonPath) as string[]).join(', ') : keysOf(claudeJsonPath)}`);
  w(`- \`~/.claude.json\` → top-level \`mcpServers\`: ${topMcp} servers (names not listed here)`);
  w(`- \`~/.claude.json\` → \`projects\`: ${projEntries.length} entries (keys are paths; not listed). Keys of each entry: ${top(projKeyUnion, 60).map(([k, v]) => `${k} (${v})`).join(', ')}. Entries with non-empty \`mcpServers\`: ${projWithMcp}`);
  w(`- \`plugins/installed_plugins.json\`:`);
  w();
  code(installed && typeof installed === 'object' ? Object.fromEntries(Object.entries(installed as object).map(([k, v]) => [k, k === 'plugins' ? shapeKeyed(v) : shapeOf(v)])) : '(missing)');
  w(`- user \`settings.json\`, keys: ${Object.keys(userSettings).sort().join(', ')}`);
  w(`- shape of \`hooks\` in the user \`settings.json\` (event → shape of the first item):`);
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
        udInfo.push([`*${extOf(e.name)}${/\d{4}/.test(e.name) ? ' (dated)' : ''}`, 1, new Date(statSync(join(ud, e.name)).mtimeMs).toISOString().slice(0, 10), '']);
      }
    }
    const sm = join(ud, 'session-meta');
    if (existsSync(sm)) for (const n of readdirSync(sm).sort().slice(-20)) {
      try { const v = JSON.parse(readFileSync(join(sm, n), 'utf8')); metaCount++; inc(metaShapes, JSON.stringify(shapeOf(v))); if (v && typeof v === 'object' && basename(n, '.json') === (v as Record<string, unknown>)['session_id']) metaNameMatches++; } catch { inc(metaShapes, '(unreadable)'); }
    }
    const fc = join(ud, 'facets');
    if (existsSync(fc)) for (const n of readdirSync(fc).sort().slice(-20)) {
      try {
        const v = JSON.parse(readFileSync(join(fc, n), 'utf8')) as Record<string, unknown>;
        facetCount++;
        for (const [k, x] of Object.entries(v)) {
          const c = facetKeyTypes.get(k) ?? facetKeyTypes.set(k, new Map()).get(k)!;
          inc(c, typeof x === 'string' ? `string(${sizeBand(x.length)})` : Array.isArray(x) ? `array(${x.length ? typeOf(x[0]) : 'empty'})` : x && typeof x === 'object' ? `object{${Object.keys(x).length} keys}` : typeOf(x));
        }
      } catch { /* unreadable */ }
    }
  }
  w('## 7. `usage-data/` (Q17 a Q19)');
  w();
  table(['Item', 'Count', 'Oldest', 'Newest'], udInfo);
  w(`session-meta read: ${metaCount}; file name equal to \`session_id\`: ${metaNameMatches}. Distinct shapes:`);
  w();
  for (const [s, n] of top(metaShapes, 5)) { w(`(${n} files)`); code(JSON.parse(s.startsWith('(') ? '"' + s + '"' : s)); }
  w(`facets read: ${facetCount}. Key → types (the values of closed-list fields come in section 7.1, after review):`);
  w();
  table(['Key', 'Types'], [...facetKeyTypes.entries()].map(([k, c]) => [k, top(c).map(([t, n]) => `${t} ×${n}`).join(', ')]));

  // stats-cache
  let sc: Record<string, unknown> | null = null;
  try { sc = JSON.parse(readFileSync(join(claudeDir, 'stats-cache.json'), 'utf8')); } catch { sc = null; }
  w('## 8. `stats-cache.json` (Q26)');
  w();
  if (sc) {
    const da = Array.isArray(sc['dailyActivity']) ? (sc['dailyActivity'] as Record<string, unknown>[]) : [];
    const dates = da.map((d) => String(d['date'])).sort();
    code(Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, k === 'modelUsage' || k === 'hourCounts' ? shapeKeyed(v) : shapeOf(v)])));
    table(['Item', 'Value'], [
      ['lastComputedDate', String(sc['lastComputedDate'] ?? '-')],
      ['version', String(sc['version'] ?? '-')],
      ['dailyActivity: days', dates.length],
      ['dailyActivity: first day', dates[0] ?? '-'],
      ['dailyActivity: last day', dates.at(-1) ?? '-'],
      ['firstSessionDate', String(sc['firstSessionDate'] ?? '-').slice(0, 10)],
      ['models in modelUsage', sc['modelUsage'] && typeof sc['modelUsage'] === 'object' ? Object.keys(sc['modelUsage'] as object).join(', ') : '-'],
    ]);
  } else w('missing or unreadable.');

  w('## 9. Answers');
  w();
  const msgTotal = MSG.size;
  const pctOf = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
  table(['#', 'Answer (numbers and field names only)'], [
    ['Q1', `${msgTotal} distinct message.id in assistant lines; ${dupGroups} with more than one line; usage differs between lines of the same id in ${usageDiffers}. Distribution of lines per id: ${top(lineDist).map(([k, v]) => `${k}: ${v}`).join(', ')}`],
    ['Q2', `message.usage.cache_creation present in ${NESTED.get('message.usage.cache_creation') ? Math.max(...NESTED.get('message.usage.cache_creation')!.values()) : 0} lines; keys: ${NESTED.get('message.usage.cache_creation') ? top(NESTED.get('message.usage.cache_creation')!).map(([k]) => k).join(', ') : '-'}`],
    ['Q3', `permissionMode appears in: ${top(PERMISSION_WHERE).map(([k, v]) => `${k} (${v})`).join(', ') || 'nowhere'}. By line type: ${[...KEYS_BY_TYPE.entries()].filter(([, c]) => c.has('permissionMode')).map(([t, c]) => `${t} (${c.get('permissionMode')})`).join(', ') || '-'}`],
    ['Q4', `subagents: patterns in §1; isSidechain true in ${FILE_STATS.subSidechainTrue} of ${FILE_STATS.subLines} subagent lines and in ${FILE_STATS.mainSidechainTrue} of ${FILE_STATS.mainLines} main-file lines`],
    ['Q5', `${top(COMPACT).map(([k, v]) => `${k}: ${v}`).join('; ') || 'no compaction in the sample'}; compactMetadata keys in §3`],
    ['Q6', `system/turn_duration: ${FILE_STATS.turnDuration} lines, in ${FILE_STATS.filesWithTurnDuration} of ${chosen.length} files`],
    ['Q7', `Bash input: ${top(BASH_INPUT_KEYS).map(([k]) => k).join(', ')}; toolUseResult by tool in §5`],
    ['Q8', `ids with more than one timestamp: ${multiStamp} of ${dupGroups} repeated ids; blocks per line in §5`],
    ['Q9', top(Q9).map(([k, v]) => `${k}: ${v}`).join('; ') || 'no case'],
    ['Q10', `file name = sessionId in ${FILE_STATS.nameEqualsSession}, different in ${FILE_STATS.nameDiffersSession}; message.id in more than one file: ${crossFile}`],
    ['Q11', `see §6 (top-level mcpServers: ${topMcp}; project entries with mcpServers: ${projWithMcp})`],
    ['Q12', 'see §6'],
    ['Q13', 'see §6'],
    ['Q14', `keys of the session-owner line: ${KEYS_BY_TYPE.get('session-owner') ? top(KEYS_BY_TYPE.get('session-owner')!).map(([k]) => k).join(', ') : '-'}; types in §2`],
    ['Q15', CLOSED_VALUES.get('message.model') ? top(CLOSED_VALUES.get('message.model')!).map(([k, v]) => `${k} (${v})`).join(', ') : '-'],
    ['Q16', 'see §5'],
    ['Q17', 'see §7'],
    ['Q18', `see §7; file name equal to session_id in ${metaNameMatches} of ${metaCount}`],
    ['Q19', 'see §7 and §7.1'],
    ['Q20', `${RESULTS.total} tool results; with is_error: ${RESULTS.withIsError} (${pctOf(RESULTS.withIsError, RESULTS.total)}); is_error true: ${RESULTS.isErrorTrue} (${pctOf(RESULTS.isErrorTrue, RESULTS.total)})`],
    ['Q21', top(INTERRUPT).map(([k, v]) => `${k}: ${v}`).join('; ') || 'no signal found'],
    ['Q22', top(EFFORT_PATHS, 20).map(([k, v]) => `${k} (${v})`).join(', ') || 'no field'],
    ['Q23', 'see §2 and §3: keys of attachment, of subagent lines and of the model-calls records'],
    ['Q26', 'see §8'],
    ['Q28', `${top(LOOP_HINTS, 20).map(([k, v]) => `${k} (${v})`).join(', ') || 'no key'}; scheduling tools in §5`],
    ['Q29', `conversations with subagents overlapping in time: ${sessionsWithOverlap} of ${SUB_RANGES.size}; most at the same time: ${maxParallel}`],
    ['Q30', 'see §10'],
  ]);
  w('## 10. `user` lines: what is text typed by the person (Q30)');
  w();
  w('Classification in order (the first rule that matches wins). Counts only.');
  w();
  table(['Case', 'Lines'], [...Q30.entries()]);
  w('### 10.1 Cross-tab with `origin.kind` and `promptSource`');
  w();
  w('`origin.kind · promptSource · classification above` (only identifier-shaped values; others appear as `(other)`).');
  w();
  table(['Combination', 'Lines'], top(Q30X, 40));
  return lines.join('\n') + '\n';
}
