// Caso de uso de /claudin (docs/02, seção 8). Marco 1: sincroniza, mede o gasto básico e grava a página provisória.
// A trava da licença entra no Marco 11, antes de qualquer leitura.
import type { Host } from '../host/types';
import type { Diagnostics, FileRecords } from '../model/types';
import type { Period, TimeWindow } from '../model/window';
import { dayRangeWindow, lastDays, localDayOf } from '../model/window';
import { assemble, sessionsIn } from '../parse/assemble';
import { spendMetrics } from '../metrics/spend';
import { baseContextOf, spendDetails } from '../metrics/spend-details';
import { periodCounters, spendInsights } from '../metrics/insights';
import { performanceOf } from '../metrics/performance';
import { callCost, PRICES_VERIFIED_AT } from '../pricing/cost';
import { periodReport, isoOf } from '../report/bundle';
import type { Scope } from '../model/scope';
import { GLOBAL, inScope, projectScope, scopeInfo } from '../model/scope';
import { resolveProject } from '../io/project-root';
import type { ReportBundle } from '../report/bundle';
import { debugHtml } from '../report/debug-html';
import { reportSummary } from '../report/summary';
import { MESSAGES } from '../report/messages/pt-BR';
import { fill } from '../util/format';
import { parseInstant } from '../util/time';
import { parseArgs } from './args';
import { collectRecords, isSyncDone, progressPct, startSync, syncStep } from './sync';
import type { SyncJob } from './sync';
import { dataFile, displayPath, projectsDir, resolvePaths } from '../io/paths';
import type { ProductPaths } from '../io/paths';
import { detectPlatform } from '../io/platform';
import type { Platform } from '../io/platform';
import { listHistory } from '../io/history-files';
import { appendErrorLog, writeJson, writeText } from '../io/data-dir';
import { openReport } from '../io/open-report';
import { VERSION } from '../version';

/** Opções do substituto em Node e dos testes. O mod de verdade não passa nenhuma. */
export interface DevOptions {
  /** Lê tudo de uma vez, sem passos (substituto em Node). */
  runAll?: boolean;
  utcOffsetMinutes?: number;
  now?: number;
  /** Período personalizado em instantes (o aceite usa). */
  customFrom?: number;
  customTo?: number;
  excludeSession?: string;
  open?: boolean;
  /** Raízes do projeto, no lugar de perguntar ao git (testes e aceite). A primeira é a principal. */
  projectRoots?: string[];
  chunkSize?: number;
}

export interface GenerateInput {
  args: string;
  surface: string;
  isInteractive: boolean;
  dev?: DevOptions;
}

export interface GenerateResult {
  text: string;
  bundle: ReportBundle | null;
}

/** Acima disto pendente, a sessão interativa responde na hora e lê em passos agendados. */
const INLINE_MAX_BYTES = 20 * 1024 * 1024;
const STEP_MS = 2000;
const NON_INTERACTIVE_MS = 6000;

interface RunState {
  job: SyncJob;
  periods: Period[];
  offsetAt: (at: number) => number;
  now: number;
  platform: Platform;
  dev: DevOptions;
  scope: Scope;
}

/** Leitura em andamento neste carregamento do mod. Volta a null quando o mod recarrega. */
let running: RunState | null = null;

export async function generate($: Host, input: GenerateInput): Promise<string> {
  return (await generateFull($, input)).text;
}

export async function generateFull($: Host, input: GenerateInput): Promise<GenerateResult> {
  const cmd = parseArgs(input.args);
  if (cmd.kind === 'help') return { text: MESSAGES['help.text'], bundle: null };
  if (cmd.kind === 'not-yet') return { text: MESSAGES['summary.notYet'], bundle: null };
  if (cmd.kind === 'bad-period') return { text: MESSAGES['summary.badPeriod'], bundle: null };
  if (running) return { text: fill(MESSAGES['summary.reading'], { pct: progressPct(running.job) }), bundle: null };

  const dev = input.dev ?? {};
  let paths: ProductPaths | null = null;
  try {
    paths = await resolvePaths($);
    const now = dev.now ?? (await $.clock.now());
    const fixed = dev.utcOffsetMinutes;
    const offsetAt = fixed !== undefined ? () => fixed : (at: number) => -new Date(at).getTimezoneOffset();
    const periods: Period[] = [
      { id: '7d', window: lastDays(now, 7, offsetAt) },
      { id: '30d', window: lastDays(now, 30, offsetAt) },
    ];
    if (cmd.kind === 'period') {
      const w = dayRangeWindow(cmd.from, cmd.to, offsetAt);
      if (!w) return { text: MESSAGES['summary.badPeriod'], bundle: null };
      periods.push({ id: 'custom', window: w });
    } else if (dev.customFrom !== undefined && dev.customTo !== undefined) {
      periods.push({ id: 'custom', window: { from: dev.customFrom, to: dev.customTo } });
    }
    let scope: Scope = GLOBAL;
    if (!cmd.global) {
      const roots = dev.projectRoots;
      const found = roots && roots.length > 0 ? projectScope(roots[0] as string, roots.slice(1)) : await resolveProject($, paths.home);
      if (!found) return { text: MESSAGES['summary.notProject'], bundle: null };
      scope = found;
    }
    const minMtime = Math.min(...periods.map((p) => p.window.from));
    const files = await listHistory($, projectsDir(paths));
    if (files.length === 0) return { text: MESSAGES['summary.empty'], bundle: null };
    const platform = await detectPlatform($);
    const job = await startSync($, paths, files, minMtime, dev.chunkSize);
    const state: RunState = { job, periods, offsetAt, now, platform, dev, scope };

    if (dev.runAll) {
      await syncStep($, job, Number.POSITIVE_INFINITY);
      return await finishReport($, state);
    }
    if (!input.isInteractive) {
      // claude -p: sem temporizador depois do comando. Lê o que couber e avisa se faltar.
      const done = await syncStep($, job, NON_INTERACTIVE_MS);
      if (!done) return { text: fill(MESSAGES['summary.partial'], { pct: progressPct(job) }), bundle: null };
      return await finishReport($, state);
    }
    if (job.plan.pendingBytes <= INLINE_MAX_BYTES) {
      await syncStep($, job, Number.POSITIVE_INFINITY);
      return await finishReport($, state);
    }
    running = state;
    await $.ui.status(fill(MESSAGES['status.reading'], { pct: 0 }));
    $.clock.after(0, () => backgroundStep($));
    const text = job.isFirstRun ? MESSAGES['summary.firstRead'] : fill(MESSAGES['summary.reading'], { pct: progressPct(job) });
    return { text, bundle: null };
  } catch (err) {
    running = null;
    return { text: await reportError($, paths, err, 100), bundle: null };
  }
}

/** Um passo da leitura agendada. Ao terminar, grava o relatório, abre e avisa. */
export async function backgroundStep($: Host): Promise<void> {
  const state = running;
  if (!state) return;
  const paths = state.job.paths;
  try {
    const done = await syncStep($, state.job, STEP_MS);
    if (!done) {
      await $.ui.status(fill(MESSAGES['status.reading'], { pct: progressPct(state.job) }));
      $.clock.after(0, () => backgroundStep($));
      return;
    }
    const result = await finishReport($, state);
    running = null;
    await $.ui.status('');
    if (!result.bundle) {
      await $.ui.toast(result.text);
      return;
    }
    await $.ui.toast(MESSAGES['toast.done']);
    await $.ui.log(fill(MESSAGES['log.done'], { path: displayPath(reportFile(state.job.paths, state.scope, 'report.html'), state.job.paths.home) }));
  } catch (err) {
    running = null;
    const text = await reportError($, paths, err, 101);
    await $.ui.status('');
    await $.ui.toast(text);
  }
}

function mergeCounts(into: Record<string, number>, from: Record<string, number>): void {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
}

/** Arquivo do relatório: o global em ~/.claudin/, o de um projeto em ~/.claudin/projects/<id>/ (docs/13, seção 3.4). */
export function reportFile(paths: ProductPaths, scope: Scope, name: string): string {
  return scope.kind === 'project' ? dataFile(paths, 'projects', scope.id, name) : dataFile(paths, name);
}

export function buildBundle(records: FileRecords[], periods: Period[], offsetAt: (at: number) => number, now: number, extra: { filesRead: number; filesFromCache: number; filesSkipped: number; syncIncomplete: boolean; excludeSession: string | null }, scope: Scope = GLOBAL): ReportBundle {
  const all = assemble(records);
  const scoped = (w: TimeWindow, dayOf?: (at: number) => string) => sessionsIn(all, w, extra.excludeSession, dayOf).filter((s) => inScope(s.projectPath, scope));
  const diagnostics: Diagnostics = {
    filesRead: extra.filesRead,
    filesSkipped: extra.filesSkipped,
    filesFromCache: extra.filesFromCache,
    invalidLines: 0,
    unknownLineTypes: {},
    unknownTools: {},
    unpairedToolUses: 0,
    unpricedCalls: 0,
    syncIncomplete: extra.syncIncomplete,
    notes: [],
  };
  let splitUnknown = false;
  for (const r of records) {
    diagnostics.invalidLines += r.counters.invalidLines;
    mergeCounts(diagnostics.unknownLineTypes, r.counters.unknownLineTypes);
    mergeCounts(diagnostics.unknownTools, r.counters.unknownTools);
    if (r.cacheSplitUnknown) splitUnknown = true;
  }
  if (splitUnknown) diagnostics.notes.push('cache-validity-unknown');
  const dayOf = (at: number) => localDayOf(at, offsetAt);
  const reports = periods.map((p) => {
    const sessions = scoped(p.window, dayOf);
    const calls = sessions.flatMap((s) => s.calls).sort((a, b) => a.at - b.at);
    const base = spendMetrics(calls, p.window, offsetAt);
    const priced = base.costUsd.total !== null;
    const details = spendDetails(sessions, priced);
    const span = p.window.to - p.window.from;
    const previous = scoped({ from: p.window.from - span, to: p.window.from }, dayOf);
    const perf = performanceOf(sessions, p.window, offsetAt, priced);
    const insights = spendInsights(sessions, p.window, offsetAt, priced, baseContextOf(previous).summary.medianTokens, (id) => perf.activeMinutesBySession.get(id) ?? null);
    return periodReport(p.id, p.window, sessions.length, { ...base, ...details, costPerDelivery: null }, perf.metrics, { ...insights, ...perf.insights }, periodCounters(sessions, offsetAt));
  });
  const widest = periods.reduce<TimeWindow>((w, p) => ({ from: Math.min(w.from, p.window.from), to: Math.max(w.to, p.window.to) }), { from: now, to: now });
  const inWidest = scoped(widest).flatMap((s) => s.calls);
  let fast = false;
  let long = false;
  for (const c of inWidest) {
    const cost = callCost(c);
    if (!cost) diagnostics.unpricedCalls += 1;
    else if (cost.rule === 'fast') fast = true;
    else if (cost.rule === 'long-context') long = true;
    for (const t of c.toolUses) if (t.endedAt === null && !t.background) diagnostics.unpairedToolUses += 1;
  }
  if (fast) diagnostics.notes.push('fast-mode-pricing');
  if (long) diagnostics.notes.push('long-context-pricing');
  return {
    schemaVersion: 1,
    tool: { name: 'claudin', version: VERSION },
    generatedAt: isoOf(now),
    locale: 'pt-BR',
    anonymous: false,
    scope: scopeInfo(scope),
    utcOffsetMinutes: offsetAt(now),
    periods: reports,
    prices: { verifiedAt: PRICES_VERIFIED_AT },
    notVerified: [],
    diagnostics,
  };
}

async function finishReport($: Host, state: RunState): Promise<GenerateResult> {
  const { job } = state;
  const { records, fromCache } = await collectRecords($, job);
  const bundle = buildBundle(records, state.periods, state.offsetAt, state.now, {
    filesRead: job.fresh.size,
    filesFromCache: fromCache,
    filesSkipped: 0,
    syncIncomplete: !isSyncDone(job),
    excludeSession: state.dev.excludeSession ?? null,
  }, state.scope);
  if (state.scope.kind === 'project' && bundle.periods.every((p) => p.calls === 0)) return { text: MESSAGES['summary.projectEmpty'], bundle: null };
  const reportPath = reportFile(job.paths, state.scope, 'report.html');
  await writeText($, reportPath, debugHtml(bundle));
  await writeJson($, reportFile(job.paths, state.scope, 'last.json'), bundle);
  const shouldOpen = state.dev.open ?? true;
  const opened = shouldOpen ? await openReport($, state.platform, reportPath) : false;
  return { text: reportSummary(bundle, opened, displayPath(reportPath, job.paths.home)), bundle };
}

/** Frase de erro para a pessoa; detalhe técnico (só código, etapa e nome do erro) em errors.log. */
async function reportError($: Host, paths: ProductPaths | null, err: unknown, code: number): Promise<string> {
  const name = err instanceof Error ? err.name : typeof err;
  try {
    if (paths) {
      const at = isoOf(await $.clock.now());
      await appendErrorLog($, dataFile(paths, 'errors.log'), `${at} CL-${code} ${name}`);
    }
  } catch {
    // sem como gravar: a frase ainda vale
  }
  return fill(MESSAGES['summary.error'], { n: code });
}

/** Instante ISO do substituto em Node ou do aceite. */
export function instantOrNull(text: string | undefined): number | null {
  return text ? parseInstant(text) : null;
}
