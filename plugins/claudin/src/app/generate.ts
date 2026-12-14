// Caso de uso de /claudin (docs/02, seção 8). Marco 1: sincroniza, mede o gasto básico e grava a página provisória.
// A trava da licença entra no Marco 11, antes de qualquer leitura.
import { anonymize } from '../privacy/anonymize';
import { checkOutput } from '../privacy/output-guard';
import { saveActionsLog } from '../io/actions-file';
import { markDone } from '../store/actions-log';
import { actionTitle } from '../report/text';
import { loadActionsLog } from '../io/actions-file';
import { lastDoneOn } from '../store/actions-log';
import { loadDays, saveDays } from '../io/days-files';
import type { DayRecord } from '../store/days';
import { compareAround, measureDays, mergeDays, snapshotOf, statsDayRecord } from '../store/days';
import { CATALOG } from '../scale/actions/catalog';
import type { RatingInput, RatingResult, Pillar } from '../scale/ratings';
import { PILLARS, projectSafety, ratePerformance, rateSpend, ratingsOf } from '../scale/ratings';
import { THRESHOLDS } from '../scale/thresholds';
import type { ActionContext } from '../scale/actions/catalog';
import { selectActions } from '../scale/actions/select';
import { gainInputsOf } from '../scale/gain-inputs';
import type { ProjectReport } from '../metrics/projects';
import type { Session } from '../model/types';
import type { ClaudeOwnData } from '../model/claude-own';
import { readClaudeOwn } from '../io/claude-own';
import type { Host } from '../host/types';
import type { Diagnostics, FileRecords } from '../model/types';
import type { Period, TimeWindow } from '../model/window';
import { dayRangeWindow, daysOf, lastDays, localDayOf } from '../model/window';
import { assemble, sessionsIn } from '../parse/assemble';
import { spendMetrics } from '../metrics/spend';
import { baseContextOf, spendDetails } from '../metrics/spend-details';
import { periodCounters, spendInsights } from '../metrics/insights';
import { performanceOf } from '../metrics/performance';
import { safetyOf } from '../metrics/safety';
import type { SafetyConfig } from '../model/safety';
import { emptyPart, mergeParts } from '../model/safety';
import { readSafetyConfig } from '../io/claude-config';
import { readProjects } from '../io/projects-read';
import type { ProjectsRead } from '../io/projects-read';
import { deliveryTotals, projectReports, sessionsByGroup } from '../metrics/projects';
import { callCost, PRICES_VERIFIED_AT } from '../pricing/cost';
import { periodReport, isoOf } from '../report/bundle';
import type { Scope } from '../model/scope';
import { GLOBAL, inScope, projectScope, scopeInfo } from '../model/scope';
import { resolveProject } from '../io/project-root';
import type { ReportBundle } from '../report/bundle';
import { debugHtml } from '../report/debug-html';
import { reportSummary } from '../report/summary';
import { messagesFor } from '../report/messages/index';
import type { Messages } from '../report/messages/index';
import type { Locale } from '../model/locale';
import type { Settings } from '../model/settings';
import { effectiveLocale } from '../model/settings';
import { loadSettings, suggestedLocale } from '../io/settings-file';
import { currentSettingsLine, openConfig, openSetup } from './panel';
import { fill, formatDay } from '../util/format';
import { parseInstant } from '../util/time';
import { parseArgs } from './args';
import { collectRecords, isSyncDone, progressPct, startSync, syncStep } from './sync';
import type { SyncJob } from './sync';
import { dataFile, displayPath, projectsDir, resolvePaths } from '../io/paths';
import type { ProductPaths } from '../io/paths';
import { detectPlatform } from '../io/platform';
import type { Platform } from '../io/platform';
import { listHistory } from '../io/history-files';
import { appendErrorLog, readJson, writeAtomic, writeJsonAtomic } from '../io/data-dir';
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
  /** Idioma fixo, no lugar do salvo e da sugestão (substituto em Node e testes). */
  locale?: Locale;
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
  locale: Locale;
  settings: Settings;
  /** `/claudin anon`: grava só a versão para compartilhar. */
  anon: boolean;
}

/** Leitura em andamento neste carregamento do mod. Volta a null quando o mod recarrega. */
let running: RunState | null = null;

export async function generate($: Host, input: GenerateInput): Promise<string> {
  return (await generateFull($, input)).text;
}

export async function generateFull($: Host, input: GenerateInput): Promise<GenerateResult> {
  const cmd = parseArgs(input.args);
  const dev = input.dev ?? {};
  let paths: ProductPaths | null = null;
  let M: Messages = messagesFor(dev.locale ?? 'en');
  try {
    paths = await resolvePaths($);
    const settings = await loadSettings($, paths);
    const suggested = dev.locale ?? (await suggestedLocale($));
    const locale = dev.locale ?? effectiveLocale(settings, suggested);
    M = messagesFor(locale);
    if (cmd.kind === 'help') return { text: M['help.text'], bundle: null };
    if (cmd.kind === 'not-yet') return { text: M['summary.notYet'], bundle: null };
    if (cmd.kind === 'bad-period') return { text: M['summary.badPeriod'], bundle: null };
    if (cmd.kind === 'config') {
      const line = currentSettingsLine(settings, locale);
      if (!input.isInteractive) return { text: `${line}\n${M['config.nonInteractive']}`, bundle: null };
      if (await openConfig($, paths, settings, suggested)) return { text: M['config.reply'], bundle: null };
      return { text: `${M['config.paneFailed']}\n${line}`, bundle: null };
    }
    if (cmd.kind === 'done') return { text: await markActionDone($, paths, cmd.target, dev, M, locale), bundle: null };
    if (running) return { text: fill(M['summary.reading'], { pct: progressPct(running.job) }), bundle: null };

    // Primeira execução interativa: o idioma vem antes de qualquer leitura (docs/14, seção 3.3).
    let prefix = '';
    if (settings.language === null && input.isInteractive && dev.locale === undefined) {
      const opened = await openSetup($, paths, settings, suggested, input);
      if (opened) return { text: M['setup.reply'], bundle: null };
      prefix = fill(M['setup.paneFailed'], { language: suggested === 'en' ? 'English' : 'Português (Brasil)' }) + '\n';
    }

    const now = dev.now ?? (await $.clock.now());
    const fixed = dev.utcOffsetMinutes;
    const offsetAt = fixed !== undefined ? () => fixed : (at: number) => -new Date(at).getTimezoneOffset();
    const periods: Period[] = [
      { id: '7d', window: lastDays(now, 7, offsetAt) },
      { id: '30d', window: lastDays(now, 30, offsetAt) },
    ];
    if (cmd.kind === 'period') {
      const w = dayRangeWindow(cmd.from, cmd.to, offsetAt);
      if (!w) return { text: M['summary.badPeriod'], bundle: null };
      periods.push({ id: 'custom', window: w });
    } else if (dev.customFrom !== undefined && dev.customTo !== undefined) {
      periods.push({ id: 'custom', window: { from: dev.customFrom, to: dev.customTo } });
    }
    const wantsGlobal = cmd.scope === 'global' || (cmd.scope === 'default' && settings.defaultScope === 'global');
    let scope: Scope = GLOBAL;
    if (!wantsGlobal) {
      const roots = dev.projectRoots;
      const found = roots && roots.length > 0 ? projectScope(roots[0] as string, roots.slice(1)) : await resolveProject($, paths.home);
      if (!found) return { text: prefix + M['summary.notProject'], bundle: null };
      scope = found;
    }
    const minMtime = Math.min(...periods.map((p) => p.window.from));
    const files = await listHistory($, projectsDir(paths));
    if (files.length === 0) return { text: prefix + M['summary.empty'], bundle: null };
    const platform = await detectPlatform($);
    const job = await startSync($, paths, files, minMtime, dev.chunkSize);
    const state: RunState = { job, periods, offsetAt, now, platform, dev, scope, locale, settings, anon: cmd.kind === 'report' && cmd.anon === true };

    if (dev.runAll) {
      await syncStep($, job, Number.POSITIVE_INFINITY);
      return withPrefix(prefix, await finishReport($, state));
    }
    if (!input.isInteractive) {
      // claude -p: sem temporizador depois do comando. Lê o que couber e avisa se faltar.
      const done = await syncStep($, job, NON_INTERACTIVE_MS);
      if (!done) return { text: prefix + fill(M['summary.partial'], { pct: progressPct(job) }), bundle: null };
      return withPrefix(prefix, await finishReport($, state));
    }
    if (job.plan.pendingBytes <= INLINE_MAX_BYTES) {
      await syncStep($, job, Number.POSITIVE_INFINITY);
      return withPrefix(prefix, await finishReport($, state));
    }
    running = state;
    await $.ui.status(fill(M['status.reading'], { pct: 0 }));
    $.clock.after(0, () => backgroundStep($));
    const text = job.isFirstRun ? M['summary.firstRead'] : fill(M['summary.reading'], { pct: progressPct(job) });
    return { text: prefix + text, bundle: null };
  } catch (err) {
    running = null;
    return { text: await reportError($, paths, err, 100, M), bundle: null };
  }
}

function withPrefix(prefix: string, r: GenerateResult): GenerateResult {
  return prefix ? { ...r, text: prefix + r.text } : r;
}

/** Depois da escolha do idioma: gera o relatório pedido e avisa como a leitura em segundo plano avisa. */
export async function afterSetup($: Host, input: GenerateInput): Promise<void> {
  const result = await generateFull($, input);
  const paths = await resolvePaths($);
  const M = messagesFor(effectiveLocale(await loadSettings($, paths), 'en'));
  if (!result.bundle) {
    await $.ui.toast(result.text);
    return;
  }
  await $.ui.toast(M['toast.done']);
}

/** Um passo da leitura agendada. Ao terminar, grava o relatório, abre e avisa. */
export async function backgroundStep($: Host): Promise<void> {
  const state = running;
  if (!state) return;
  const paths = state.job.paths;
  try {
    const done = await syncStep($, state.job, STEP_MS);
    if (!done) {
      await $.ui.status(fill(messagesFor(state.locale)['status.reading'], { pct: progressPct(state.job) }));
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
    await $.ui.toast(messagesFor(state.locale)['toast.done']);
    await $.ui.log(fill(messagesFor(state.locale)['log.done'], { path: displayPath(reportFile(state.job.paths, state.scope, 'report.html'), state.job.paths.home) }));
  } catch (err) {
    running = null;
    const text = await reportError($, paths, err, 101, messagesFor(state.locale));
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

/** Pastas de projeto cujas configurações importam: as das conversas do escopo e as raízes do projeto. */
export function scopeDirs(records: FileRecords[], scope: Scope, window: TimeWindow | null = null): string[] {
  const dirs = new Set<string>(scope.kind === 'project' ? scope.roots : []);
  const all = assemble(records);
  const sessions = window ? sessionsIn(all, window) : [...all.sessions.values()];
  for (const s of sessions) if (s.projectPath !== '' && inScope(s.projectPath, scope)) dirs.add(s.projectPath);
  return [...dirs].sort();
}

/** Configuração do escopo num período (docs/13, seção 3.2): no projeto, só os arquivos do repositório; no global, também os do usuário. */
function scopeConfig(cfg: SafetyConfig, scope: Scope, sessionDirs: readonly string[]) {
  const dirs = new Set(sessionDirs);
  if (scope.kind === 'project') for (const r of scope.roots) dirs.add(r);
  const projectParts = [...dirs].map((d) => cfg.projects[d]).filter((p): p is NonNullable<typeof p> => p !== undefined);
  const personal = Object.entries(cfg.personalMcp).filter(([dir]) => [...dirs].some((d) => d === dir || d.startsWith(dir + '/'))).flatMap(([, e]) => e);
  const part = scope.kind === 'project' ? mergeParts(projectParts) : mergeParts([cfg.user, { ...emptyPart(), extensions: personal }, ...projectParts]);
  const askRules = scope.kind === 'project' ? [...cfg.user.rules, ...part.rules] : part.rules;
  return { part, askRules };
}

/** Escopo das leituras do próprio Claude: as conversas do escopo (todas as datas) e o primeiro dia do histórico. */
export function ownScope(records: FileRecords[], scope: Scope, offsetAt: (at: number) => number): { sessionIds: Set<string> | null; firstHistoryDay: string | null } {
  const all = assemble(records);
  let first = Infinity;
  const ids = new Set<string>();
  for (const s of all.sessions.values()) {
    if (s.startedAt > 0) first = Math.min(first, s.startedAt);
    if (scope.kind === 'project' && s.projectPath !== '' && inScope(s.projectPath, scope)) ids.add(s.id);
  }
  return { sessionIds: scope.kind === 'project' ? ids : null, firstHistoryDay: Number.isFinite(first) ? localDayOf(first, offsetAt) : null };
}

/** Itens que o relatório não conseguiu conferir (docs/03, seções 2.3 e 2.4). */
function notVerifiedOf(own: ClaudeOwnData | null): string[] {
  const out: string[] = [];
  if (own?.planLimits == null) out.push('plan-limits');
  if (own?.managedSettings == null) out.push('managed-settings');
  return out;
}

export interface BundleExtras {
  claudeOwn?: ClaudeOwnData | null;
  /** Ações marcadas como feitas: id → último dia marcado. */
  doneOn?: ReadonlyMap<string, string>;
}

/** N7: notas de um projeto com 20 chamadas ou mais (docs/05, seção 2.4). */
function projectRatings(pr: ProjectReport, sessions: Session[], w: TimeWindow, offsetAt: (at: number) => number, cfg: SafetyConfig, read: ProjectsRead, general: RatingInput): Record<Pillar, RatingResult> {
  const calls = sessions.flatMap((s) => s.calls).sort((a, b) => a.at - b.at);
  const base = spendMetrics(calls, w, offsetAt);
  const priced = base.costUsd.total !== null;
  const perf = performanceOf(sessions, w, offsetAt, priced);
  const group = read.groups.find((g) => g.id === pr.id);
  const part = mergeParts((group?.dirs ?? []).map((d) => cfg.projects[d]).filter((x): x is NonNullable<typeof x> => x !== undefined));
  const safety = safetyOf(sessions, part, [...cfg.user.rules, ...part.rules]);
  const performance = { ...perf.metrics, deliveries: pr.git.deliveries, reworkPct: pr.git.reworkPct };
  const input: RatingInput = { calls: calls.length, spend: { ...base, ...spendDetails(sessions, priced) }, performance, perfInsights: perf.insights, safety: safety.metrics, safetyInsights: safety.insights, projects: [pr] };
  return { spend: rateSpend(input), performance: ratePerformance(input), safety: projectSafety(input, general) };
}

const NO_CONFIG: SafetyConfig = { user: emptyPart(), projects: {}, personalMcp: {} };
const NO_PROJECTS: ProjectsRead = { groups: [], scans: new Map() };

export function buildBundle(records: FileRecords[], periods: Period[], offsetAt: (at: number) => number, now: number, extra: { filesRead: number; filesFromCache: number; filesSkipped: number; syncIncomplete: boolean; excludeSession: string | null }, scope: Scope = GLOBAL, view: { locale: Locale; defaultPeriod: '7d' | '30d' } = { locale: 'pt-BR', defaultPeriod: '7d' }, safetyConfig: SafetyConfig = NO_CONFIG, projectsRead: ProjectsRead = NO_PROJECTS, more: BundleExtras = {}): ReportBundle {
  const claudeOwn = more.claudeOwn ?? null;
  const today = localDayOf(now, offsetAt);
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
    const cfg = scopeConfig(safetyConfig, scope, [...new Set(sessions.map((x) => x.projectPath).filter((d) => d !== ''))]);
    const safety = safetyOf(sessions, cfg.part, cfg.askRules);
    const projects = projectReports(sessions, projectsRead.groups, projectsRead.scans, p.window);
    // P7 e G8: com git, as entregas vêm dos commits; sem projeto lido (substituto sem git), ficam as publicações de P6.
    const totals = projects.length > 0 ? deliveryTotals(projects, base.costUsd.total) : null;
    const performance = totals ? { ...perf.metrics, deliveries: totals.deliveries, reworkPct: totals.reworkPct } : perf.metrics;
    const spend = { ...base, ...details, costPerDelivery: totals?.costPerDelivery ?? null };
    // Régua (Marco 7): notas, frases e ações. Nenhum número vem da IA.
    const input: RatingInput = { calls: calls.length, spend, performance, perfInsights: perf.insights, safety: safety.metrics, safetyInsights: safety.insights, projects };
    const ratings = ratingsOf(input);
    const byGroup = sessionsByGroup(sessions, projectsRead.groups);
    const rated = projects.map((pr) => ({ ...pr, ratings: pr.calls >= THRESHOLDS.minCalls ? projectRatings(pr, byGroup.get(pr.id) ?? [], p.window, offsetAt, safetyConfig, projectsRead, input) : null }));
    const actx: ActionContext = {
      spend, performance, perfInsights: perf.insights, safety: safety.metrics, safetyInsights: safety.insights, insights, projects,
      findings: new Set(PILLARS.flatMap((x) => ratings[x].findings)),
      ratings: { spend: ratings.spend.rating, performance: ratings.performance.rating, safety: ratings.safety.rating },
      gains: gainInputsOf(sessions, base, cfg.askRules),
    };
    const actions = selectActions(actx, more.doneOn ?? new Map(), today);
    return periodReport(p.id, p.window, sessions.length, spend, performance, safety.metrics, { ...insights, ...perf.insights, ...safety.insights }, periodCounters(sessions, offsetAt), rated, ratings, actions);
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
    locale: view.locale,
    defaultPeriod: view.defaultPeriod,
    anonymous: false,
    scope: scopeInfo(scope),
    utcOffsetMinutes: offsetAt(now),
    periods: reports,
    prices: { verifiedAt: PRICES_VERIFIED_AT },
    notVerified: notVerifiedOf(claudeOwn),
    claudeOwn,
    days: [],
    actionsLog: [],
    diagnostics,
  };
}

/** Mede os dias abertos, junta com os gravados e grava (docs/02, seção 11). Devolve todos os dias guardados. */
async function updateDays($: Host, state: RunState, records: FileRecords[], bundle: ReportBundle, cfg: SafetyConfig, read: ProjectsRead, own: ClaudeOwnData): Promise<DayRecord[]> {
  const stored = await loadDays($, state.job.paths);
  const closed = new Set(stored.filter((d) => d.closed).map((d) => d.day));
  const all = assemble(records);
  const first = all.calls.length > 0 ? all.calls[0]!.at : state.now;
  const today = localDayOf(state.now, state.offsetAt);
  const days = daysOf({ from: Math.min(first, state.now), to: state.now + 1 }, state.offsetAt).filter((d) => !closed.has(d));
  // Retrato da configuração: só no relatório de tudo (no de projeto, a configuração lida é só a do projeto).
  const p7 = bundle.periods.find((p) => p.id === '7d');
  const snapshot = state.scope.kind === 'global' && p7
    ? snapshotOf(p7.safety, p7.projects.reduce((a, x) => a + x.envFiles.tracked.length, 0), p7.projects.reduce((a, x) => a + (x.secrets?.likely ?? 0), 0))
    : null;
  const measured = measureDays({ all, days, offsetAt: state.offsetAt, groups: read.groups, scans: read.scans, rules: cfg.user.rules, today, syncComplete: isSyncDone(state.job) }, snapshot, own.planLimits);
  const merged = mergeDays(stored, measured, own.statsDays.map(statsDayRecord));
  await saveDays($, state.job.paths, stored, merged);
  return merged;
}

async function finishReport($: Host, state: RunState): Promise<GenerateResult> {
  const { job } = state;
  const { records, fromCache } = await collectRecords($, job);
  // Só as pastas com conversa em algum período: o global não lê todo repositório antigo da máquina.
  const widest = { from: Math.min(...state.periods.map((p) => p.window.from)), to: Math.max(...state.periods.map((p) => p.window.to)) };
  const dirs = scopeDirs(records, state.scope, widest);
  const safetyConfig = await readSafetyConfig($, job.paths, dirs);
  const since = widest.from - 2 * 86_400_000;
  const projectsRead = await readProjects($, job.paths, dirs, since);
  const claudeOwn = await readClaudeOwn($, job.paths, { ...ownScope(records, state.scope, state.offsetAt), now: state.now });
  const actionsLog = await loadActionsLog($, job.paths);
  const doneOn = lastDoneOn(actionsLog);
  const bundle = buildBundle(records, state.periods, state.offsetAt, state.now, {
    filesRead: job.fresh.size,
    filesFromCache: fromCache,
    filesSkipped: 0,
    syncIncomplete: !isSyncDone(job),
    excludeSession: state.dev.excludeSession ?? null,
  }, state.scope, { locale: state.locale, defaultPeriod: state.settings.defaultPeriod }, safetyConfig, projectsRead, { claudeOwn, doneOn });
  if (state.scope.kind === 'project' && bundle.periods.every((p) => p.calls === 0)) return { text: messagesFor(state.locale)['summary.projectEmpty'], bundle: null };
  const days = await updateDays($, state, records, bundle, safetyConfig, projectsRead, claudeOwn);
  const today = localDayOf(state.now, state.offsetAt);
  const scopeId = state.scope.kind === 'project' ? state.scope.id : null;
  bundle.days = scopeId === null ? days : days.map((d) => ({ ...d, byProject: d.byProject.filter((p) => p.projectId === scopeId) }));
  bundle.actionsLog = actionsLog.done.map((m) => {
    const def = CATALOG.find((a) => a.id === m.id);
    return { ...m, comparison: def ? compareAround(days, def.indicator, m.markedDoneOn, today) : { state: 'early' as const, daysLeft: 7 } };
  });
  if (state.anon) {
    // Versão para compartilhar: só o arquivo anônimo; o relatório e o last.json de sempre ficam como estão.
    const anon = anonymize(bundle, messagesFor(state.locale));
    checkOutput(anon);
    const anonPath = reportFile(job.paths, state.scope, 'report-anonimo.html');
    await writeAtomic($, job.paths.dataDir, anonPath, debugHtml(anon));
    const openedAnon = (state.dev.open ?? state.settings.openReport) ? await openReport($, state.platform, anonPath) : false;
    return { text: reportSummary(anon, openedAnon, displayPath(anonPath, job.paths.home)), bundle: anon };
  }
  checkOutput(bundle);
  const reportPath = reportFile(job.paths, state.scope, 'report.html');
  await writeAtomic($, job.paths.dataDir, reportPath, debugHtml(bundle));
  await writeJsonAtomic($, job.paths.dataDir, reportFile(job.paths, state.scope, 'last.json'), bundle);
  const shouldOpen = state.dev.open ?? state.settings.openReport;
  const opened = shouldOpen ? await openReport($, state.platform, reportPath) : false;
  return { text: reportSummary(bundle, opened, displayPath(reportPath, job.paths.home)), bundle };
}

/** `/claudin done <n>`: marca a ação n do último relatório (o mais recente entre o de tudo e o do projeto). */
async function markActionDone($: Host, paths: ProductPaths, target: string, dev: DevOptions, M: Messages, locale: Locale): Promise<string> {
  if (target === '') return M['done.usage'];
  const candidates = [dataFile(paths, 'last.json')];
  const found = dev.projectRoots && dev.projectRoots.length > 0 ? projectScope(dev.projectRoots[0] as string, dev.projectRoots.slice(1)) : await resolveProject($, paths.home);
  if (found) candidates.push(reportFile(paths, found, 'last.json'));
  type LastShape = { generatedAt: string; defaultPeriod: string; periods: { id: string; actions: { n: number; id: string; following: boolean }[] }[] };
  let latest: LastShape | null = null;
  for (const f of candidates) {
    const raw = await readJson($, f);
    if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as { periods?: unknown }).periods)) continue;
    const b = raw as LastShape;
    if (typeof b.generatedAt === 'string' && (latest === null || b.generatedAt > latest.generatedAt)) latest = b;
  }
  if (latest === null) return M['done.noReport'];
  const period = latest.periods.find((p) => p.id === latest?.defaultPeriod) ?? latest.periods[0];
  const actions = Array.isArray(period?.actions) ? period.actions : [];
  const action = /^[0-9]+(?![\s\S])/.test(target) ? actions.find((a) => !a.following && a.n === Number(target)) : actions.find((a) => a.id === target);
  if (!action || !CATALOG.some((c) => c.id === action.id)) return fill(M['done.unknown'], { n: target });
  const now = dev.now ?? (await $.clock.now());
  const fixed = dev.utcOffsetMinutes;
  const today = localDayOf(now, fixed !== undefined ? () => fixed : (at: number) => -new Date(at).getTimezoneOffset());
  await saveActionsLog($, paths, markDone(await loadActionsLog($, paths), action.id, today));
  return fill(M['done.reply'], { n: action.n, title: actionTitle(M, action.id), date: formatDay(today, locale) });
}

/** Frase de erro para a pessoa; detalhe técnico (só código, etapa e nome do erro) em errors.log. */
async function reportError($: Host, paths: ProductPaths | null, err: unknown, code: number, M: Messages): Promise<string> {
  const name = err instanceof Error ? err.name : typeof err;
  try {
    if (paths) {
      const at = isoOf(await $.clock.now());
      await appendErrorLog($, dataFile(paths, 'errors.log'), `${at} CL-${code} ${name}`);
    }
  } catch {
    // sem como gravar: a frase ainda vale
  }
  return fill(M['summary.error'], { n: code });
}

/** Instante ISO do substituto em Node ou do aceite. */
export function instantOrNull(text: string | undefined): number | null {
  return text ? parseInstant(text) : null;
}
