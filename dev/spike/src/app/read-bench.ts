import type { EngineInterface } from 'claude-code';
import { listHistory, type HistoryFile } from '../io/history';
import { readJson, spikeDir, writeJson } from '../io/json-file';
import { afterLastNewline, countLine, emptyStats, splitChunk, type LineStats } from '../pure/lines';

const CHUNK = 4 * 1024 * 1024;
/** Início da janela do Teste 2: 07/12/2026 00:00 em Brasília (-03:00). */
const WINDOW_START = Date.UTC(2026, 11, 7, 3, 0, 0);
const WALL_BUDGET_MS = 25_000;

interface BenchState {
  schemaVersion: 1;
  mode: 'bytes' | 'text';
  files: HistoryFile[];
  fileIdx: number;
  offset: number;
  done: boolean;
  totals: { bytes: number; ownMs: number; awaitMs: number; wallMs: number; runs: number; chunks: number; maxOwnMsInRun: number };
  stats: LineStats;
  decoder: string;
}

function decodeBase64(b64: string): Uint8Array {
  const U = Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array };
  if (typeof U.fromBase64 === 'function') return U.fromBase64(b64);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Lê o histórico da janela do Teste 2 em trechos de 4 MiB e conta linhas.
 * Retomável entre execuções (modo bytes). Só contagens saem.
 */
export async function readBench($: EngineInterface, args: string[]): Promise<string> {
  const mode: 'bytes' | 'text' = args.includes('text') ? 'text' : 'bytes';
  const dir = await spikeDir($);
  const statePath = `${dir}/read-state-${mode}.json`;
  const home = await $.env.get('HOME');
  let state = (args.includes('reset') || mode === 'text' ? null : ((await readJson($, statePath)) as BenchState | null));
  if (state === null || state.done && args.includes('reset')) {
    const files = await listHistory($, `${home}/.claude/projects`, WINDOW_START);
    state = {
      schemaVersion: 1, mode, files, fileIdx: 0, offset: 0, done: false,
      totals: { bytes: 0, ownMs: 0, awaitMs: 0, wallMs: 0, runs: 0, chunks: 0, maxOwnMsInRun: 0 },
      stats: emptyStats(),
      decoder: typeof (Uint8Array as unknown as { fromBase64?: unknown }).fromBase64 === 'function' ? 'Uint8Array.fromBase64' : 'atob',
    };
  }
  if (state.done) return summary(state);

  const start = Date.now();
  let own = 0;
  let awaited = 0;
  let pending: Uint8Array = new Uint8Array(0);
  let carry = '';
  const td = new TextDecoder('utf-8');
  state.totals.runs += 1;

  while (Date.now() - start < WALL_BUDGET_MS && state.fileIdx < state.files.length) {
    const f = state.files[state.fileIdx]!;
    const length = Math.min(CHUNK, f.size - state.offset);
    if (length <= 0) {
      const t = Date.now();
      if (mode === 'bytes' && pending.length > 0) countLine(state.stats, td.decode(pending));
      if (mode === 'text' && carry.length > 0) countLine(state.stats, carry);
      pending = new Uint8Array(0);
      carry = '';
      state.fileIdx += 1;
      state.offset = 0;
      own += Date.now() - t;
      continue;
    }
    const t0 = Date.now();
    if (mode === 'bytes') {
      const r = (await $.fs.read(f.path, { offset: state.offset, length, as: 'bytes' })) as unknown as { base64: string };
      const t1 = Date.now();
      awaited += t1 - t0;
      const chunk = decodeBase64(r.base64);
      const buf = new Uint8Array(pending.length + chunk.length);
      buf.set(pending, 0);
      buf.set(chunk, pending.length);
      const cut = afterLastNewline(buf);
      const complete = cut < 0 ? new Uint8Array(0) : buf.subarray(0, cut);
      pending = cut < 0 ? buf : buf.slice(cut);
      for (const line of td.decode(complete).split('\n')) countLine(state.stats, line);
      own += Date.now() - t1;
    } else {
      const text = await $.fs.read(f.path, { offset: state.offset, length });
      const t1 = Date.now();
      awaited += t1 - t0;
      const res = splitChunk(carry, text);
      carry = res.carry;
      for (const line of res.lines) countLine(state.stats, line);
      own += Date.now() - t1;
    }
    state.offset += length;
    state.totals.bytes += length;
    state.totals.chunks += 1;
  }
  // Retomada exata: volta ao começo da linha que ficou pela metade.
  if (mode === 'bytes') {
    state.offset -= pending.length;
    state.totals.bytes -= pending.length;
  }
  state.totals.ownMs += own;
  state.totals.awaitMs += awaited;
  state.totals.wallMs += Date.now() - start;
  if (own > state.totals.maxOwnMsInRun) state.totals.maxOwnMsInRun = own;
  state.done = state.fileIdx >= state.files.length;
  if (mode === 'bytes') await writeJson($, statePath, state);
  else await writeJson($, `${dir}/read-text-bench.json`, { ...state, files: state.files.length });
  return summary(state);
}

function summary(s: BenchState): string {
  const mb = s.totals.bytes / 1e6;
  const total = s.files.reduce((a, f) => a + f.size, 0) / 1e6;
  const rate = (ms: number) => (ms > 0 ? (mb / (ms / 1000)).toFixed(1) : '-');
  return [
    `modo=${s.mode} decod=${s.decoder} arquivos=${s.fileIdx}/${s.files.length} MB=${mb.toFixed(1)}/${total.toFixed(1)}`,
    `execucoes=${s.totals.runs} parede_s=${(s.totals.wallMs / 1000).toFixed(1)} proprio_s=${(s.totals.ownMs / 1000).toFixed(1)} espera_s=${(s.totals.awaitMs / 1000).toFixed(1)} maior_proprio_numa_execucao_s=${(s.totals.maxOwnMsInRun / 1000).toFixed(1)}`,
    `MB/s parede=${rate(s.totals.wallMs)} proprio=${rate(s.totals.ownMs)}`,
    `linhas=${s.stats.lines} invalidas=${s.stats.invalid} chamadas_com_usage=${s.stats.assistantWithUsage} maior_linha_chars=${s.stats.maxLineChars} pronto=${s.done}`,
  ].join('\n');
}
