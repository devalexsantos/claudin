// Use case of /claudin (docs/02, section 8): syncs, measures and writes the report.
import { savingsOf } from '../report/savings';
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
import type { Billing } from '../metrics/billing';
import { billingOf, weekWindow } from '../metrics/billing';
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
import { assemble, sessionsIn, sideCallsIn } from '../parse/assemble';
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
import type { DayRange } from '../report/compare';
import type { Scope } from '../model/scope';
import { GLOBAL, inScope, projectScope, scopeInfo } from '../model/scope';
import { resolveProject } from '../io/project-root';
import type { ReportBundle } from '../report/bundle';
import { reportHtml } from '../report/html';
import { reportSummary } from '../report/summary';
import { messagesFor } from '../report/messages/index';
import type { Messages } from '../report/messages/index';
import type { Locale } from '../model/locale';
import type { Settings } from '../model/settings';
import { effectiveLocale } from '../model/settings';
import { loadSettings, suggestedLocale } from '../io/settings-file';
import { currentSettingsLine, expectScreen, openConfig, openSetup } from './panel';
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
import { OldClaudeCodeError } from '../io/read-lines';
import { VERSION } from '../version';
import { emptyAiBundle } from '../ai/types';
import { sessionFacts } from '../ai/facts';
import type { AnalysisInput } from './analyze';
import type { Opener } from './analyze';
import { isAnalysisRunning, planIsHigh, prepareAnalyses, questionFor, runAnalysesInline, skipReading, startReading, writeReport } from './analyze';
import { aiWindowOf } from '../ai/labels';
import { windowUsd } from '../ai/estimate';
import { aiCommand, hideCommand } from './ai-commands';
import { openQuestion } from './panel';

/** Options for the Node substitute and the tests. The real mod passes none. */
export interface DevOptions {
  /** Reads everything at once, without steps (Node substitute). */
  runAll?: boolean;
  utcOffsetMinutes?: number;
  now?: number;
  /** Custom period in instants (acceptance uses it). */
  customFrom?: number;
  customTo?: number;
  excludeSession?: string;
  open?: boolean;
  /** Project roots, instead of asking git (tests and acceptance). The first is the main one. */
  projectRoots?: string[];
  chunkSize?: number;
  /** Fixed language, instead of the saved one and the suggestion (Node substitute and tests). */
  locale?: Locale;
}

export interface GenerateInput {
  args: string;
  surface: string;
  isInteractive: boolean;
  /**
   * No known surface, but maybe there is one: the desktop app and the extension run through the SDK and only enter the
   * surface list when something asks to draw. With this, the panel is tried; if not drawn, the text message applies.
   */
  mayAsk?: boolean;
  dev?: DevOptions;
}

export interface GenerateResult {
  text: string;
  bundle: ReportBundle | null;
}

/** Above this much pending, the interactive session answers right away and reads in scheduled steps. */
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
  /** `/claudin anon`: writes only the sharing version. */
  anon: boolean;
  /** Interactive conversation (panel and scheduled steps) or `claude -p` (everything within the command). */
  interactive: boolean;
  /** The AI analyses run within the command: `claude -p` and the Node substitute. */
  inlineAi: boolean;
  /** `/claudin period …` (or a custom period in dev): the AI question always shows (D38). */
  customPeriod: boolean;
  /** D40: `/claudin compare …`, the two periods asked for. */
  compare: { a: DayRange; b: DayRange } | null;
}

/** Read in progress in this load of the mod. Goes back to null when the mod reloads. */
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
    const clockNow = dev.now ?? (await $.clock.now());
    const canAsk = input.isInteractive || input.mayAsk === true;
    expectScreen(input.isInteractive);
    if (cmd.kind === 'ai' && cmd.action === 'delete') return { text: await aiCommand($, paths, settings, cmd.action, cmd.analysis, M, clockNow), bundle: null };
    if (cmd.kind === 'bad-period') return { text: M['summary.badPeriod'], bundle: null };
    if (cmd.kind === 'bad-compare') return { text: M['summary.badCompare'], bundle: null };
    if (cmd.kind === 'config') {
      const line = currentSettingsLine(settings, locale);
      if (!canAsk) return { text: `${line}\n${M['config.nonInteractive']}`, bundle: null };
      if (await openConfig($, paths, settings, suggested)) return { text: M['config.reply'], bundle: null };
      if (!input.isInteractive) return { text: `${line}\n${M['config.nonInteractive']}`, bundle: null };
      return { text: `${M['config.paneFailed']}\n${line}`, bundle: null };
    }
    if (cmd.kind === 'done') return { text: await markActionDone($, paths, cmd.target, dev, M, locale), bundle: null };
    if (cmd.kind === 'ai') return { text: await aiCommand($, paths, settings, cmd.action, cmd.analysis, M, dev.now ?? (await $.clock.now())), bundle: null };
    if (cmd.kind === 'hide') return { text: await hideCommand($, paths, await lastCandidates($, paths, dev), cmd.code, M, dev.now ?? (await $.clock.now())), bundle: null };
    if (isAnalysisRunning()) return { text: M['summary.aiRunning'], bundle: null };
    if (running) return { text: fill(M['summary.reading'], { pct: progressPct(running.job) }), bundle: null };

    // First interactive run: the language comes before any reading (docs/14, section 3.3).
    let prefix = '';
    if (settings.language === null && canAsk && dev.locale === undefined) {
      const opened = await openSetup($, paths, settings, suggested, input);
      if (opened) return { text: M['setup.reply'], bundle: null };
      if (input.isInteractive) prefix = fill(M['setup.paneFailed'], { language: suggested === 'en' ? 'English' : 'Português (Brasil)' }) + '\n';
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
    } else if (cmd.kind === 'compare') {
      // D40: a period that starts after today has nothing to compare.
      if (cmd.b.from > localDayOf(now, offsetAt)) return { text: M['summary.badCompare'], bundle: null };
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
    const state: RunState = { job, periods, offsetAt, now, platform, dev, scope, locale, settings, anon: cmd.kind === 'report' && cmd.anon === true, interactive: input.isInteractive, inlineAi: !input.isInteractive || dev.runAll === true, customPeriod: periods.some((p) => p.id === 'custom'), compare: cmd.kind === 'compare' ? { a: cmd.a, b: cmd.b } : null };

    if (dev.runAll) {
      await syncStep($, job, Number.POSITIVE_INFINITY);
      return withPrefix(prefix, await finishReport($, state));
    }
    if (!input.isInteractive) {
      // claude -p: no timer after the command. Reads what fits and warns if something is missing.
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

/** After the language choice: builds the requested report and notifies the way the background read does. */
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

/** One step of the scheduled read. When done, writes the report, opens it and notifies. */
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

/** Report file: the global one in ~/.claudin/, a project one in ~/.claudin/projects/<id>/ (docs/13, section 3.4). */
export function reportFile(paths: ProductPaths, scope: Scope, name: string): string {
  return scope.kind === 'project' ? dataFile(paths, 'projects', scope.id, name) : dataFile(paths, name);
}

/** Project folders whose settings matter: those of the conversations in scope and the project roots. */
export function scopeDirs(records: FileRecords[], scope: Scope, window: TimeWindow | null = null): string[] {
  const dirs = new Set<string>(scope.kind === 'project' ? scope.roots : []);
  const all = assemble(records);
  const sessions = window ? sessionsIn(all, window) : [...all.sessions.values()];
  for (const s of sessions) if (s.projectPath !== '' && inScope(s.projectPath, scope)) dirs.add(s.projectPath);
  return [...dirs].sort();
}

/** Settings of the scope in a period (docs/13, section 3.2): in a project, only the repository files; in the global scope, the user's too. */
function scopeConfig(cfg: SafetyConfig, scope: Scope, sessionDirs: readonly string[]) {
  const dirs = new Set(sessionDirs);
  if (scope.kind === 'project') for (const r of scope.roots) dirs.add(r);
  const projectParts = [...dirs].map((d) => cfg.projects[d]).filter((p): p is NonNullable<typeof p> => p !== undefined);
  const personal = Object.entries(cfg.personalMcp).filter(([dir]) => [...dirs].some((d) => d === dir || d.startsWith(dir + '/'))).flatMap(([, e]) => e);
  const part = scope.kind === 'project' ? mergeParts(projectParts) : mergeParts([cfg.user, { ...emptyPart(), extensions: personal }, ...projectParts]);
  const askRules = scope.kind === 'project' ? [...cfg.user.rules, ...part.rules] : part.rules;
  return { part, askRules };
}

/** Scope of the reads of Claude's own data: the conversations in scope (all dates) and the first day of the history. */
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

/** Items the report could not check (docs/03, sections 2.3 and 2.4). */
/** What is not verified (docs/04, section 4): the fixed list, what depends on the reading and the caveat about the way of paying (D34). */
function notVerifiedOf(own: ClaudeOwnData | null, billing: Billing): string[] {
  const out: string[] = ['usage-outside-this-machine', 'backup-and-restore', 'production-separation', 'code-vulnerabilities'];
  if (own?.planLimits == null) out.push('plan-limits');
  if (own?.managedSettings == null) out.push('managed-settings');
  out.push(billing.kind === 'plan' ? 'plan-price' : 'real-bill');
  return out;
}

export interface BundleExtras {
  claudeOwn?: ClaudeOwnData | null;
  /** Actions marked as done: id → last day marked. */
  doneOn?: ReadonlyMap<string, string>;
  /** Way of paying (D34). Absent: deduced only from the limit read now. */
  billing?: Billing;
}

/** N7: ratings of a project with 20 calls or more (docs/05, section 2.4). */
function projectRatings(pr: ProjectReport, sessions: Session[], w: TimeWindow, offsetAt: (at: number) => number, cfg: SafetyConfig, read: ProjectsRead, general: RatingInput): Record<Pillar, RatingResult> {
  const calls = sessions.flatMap((s) => s.calls).sort((a, b) => a.at - b.at);
  const base = spendMetrics(calls, w, offsetAt);
  const priced = base.costUsd.total !== null;
  const perf = performanceOf(sessions, w, offsetAt, priced);
  const group = read.groups.find((g) => g.id === pr.id);
  const part = mergeParts((group?.dirs ?? []).map((d) => cfg.projects[d]).filter((x): x is NonNullable<typeof x> => x !== undefined));
  const safety = safetyOf(sessions, part, [...cfg.user.rules, ...part.rules]);
  const performance = { ...perf.metrics, deliveries: pr.git.deliveries, reworkPct: pr.git.reworkPct };
  // Project: no limit (the limit is for the whole machine); people on a plan get a rating from the findings only.
  const input: RatingInput = { calls: calls.length, spend: { ...base, ...spendDetails(sessions, priced) }, performance, perfInsights: perf.insights, safety: safety.metrics, safetyInsights: safety.insights, projects: [pr], ...(general.billing ? { billing: general.billing } : {}), planWeek: null };
  return { spend: rateSpend(input), performance: ratePerformance(input), safety: projectSafety(input, general) };
}

const NO_CONFIG: SafetyConfig = { user: emptyPart(), projects: {}, personalMcp: {} };
const NO_PROJECTS: ProjectsRead = { groups: [], scans: new Map() };

export function buildBundle(records: FileRecords[], periods: Period[], offsetAt: (at: number) => number, now: number, extra: { filesRead: number; filesFromCache: number; filesSkipped: number; syncIncomplete: boolean; excludeSession: string | null }, scope: Scope = GLOBAL, view: { locale: Locale; defaultPeriod: '7d' | '30d' } = { locale: 'pt-BR', defaultPeriod: '7d' }, safetyConfig: SafetyConfig = NO_CONFIG, projectsRead: ProjectsRead = NO_PROJECTS, more: BundleExtras = {}): ReportBundle {
  const claudeOwn = more.claudeOwn ?? null;
  const today = localDayOf(now, offsetAt);
  const billing = more.billing ?? billingOf(claudeOwn?.planLimits ?? null, [], today);
  // The limit is for the whole machine: it only enters the scale in the all-projects report (decision 26).
  const planWeek = scope.kind === 'global' ? weekWindow(claudeOwn?.planLimits ?? null) : null;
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
    // D35: ClaudIn analyses, compaction and other plugins count in the period's usage, not in the conversations.
    const side = sideCallsIn(all, p.window, extra.excludeSession).filter((x) => inScope(x.projectPath, scope)).map((x) => x.call);
    const base = spendMetrics([...calls, ...side].sort((a, b) => a.at - b.at), p.window, offsetAt);
    const priced = base.costUsd.total !== null;
    const details = spendDetails(sessions, priced);
    const span = p.window.to - p.window.from;
    const previous = scoped({ from: p.window.from - span, to: p.window.from }, dayOf);
    const perf = performanceOf(sessions, p.window, offsetAt, priced);
    const insights = spendInsights(sessions, p.window, offsetAt, priced, baseContextOf(previous).summary.medianTokens, (id) => perf.activeMinutesBySession.get(id) ?? null);
    const cfg = scopeConfig(safetyConfig, scope, [...new Set(sessions.map((x) => x.projectPath).filter((d) => d !== ''))]);
    const safety = safetyOf(sessions, cfg.part, cfg.askRules);
    const projects = projectReports(sessions, projectsRead.groups, projectsRead.scans, p.window);
    // P7 and G8: with git, deliveries come from commits; with no project read (substitute without git), the P6 publishes remain.
    const totals = projects.length > 0 ? deliveryTotals(projects, base.costUsd.total, calls.reduce((a, c) => a + c.tokens.input + c.tokens.cacheWrite5m + c.tokens.cacheWrite1h + c.tokens.cacheRead + c.tokens.output, 0)) : null;
    const performance = totals ? { ...perf.metrics, deliveries: totals.deliveries, reworkPct: totals.reworkPct } : perf.metrics;
    const spend = { ...base, ...details, costPerDelivery: totals?.costPerDelivery ?? null, tokensPerDelivery: totals?.tokensPerDelivery ?? null };
    // Scale (M7): ratings, sentences and actions. No number comes from the AI.
    const input: RatingInput = { calls: calls.length, spend, performance, perfInsights: perf.insights, safety: safety.metrics, safetyInsights: safety.insights, projects, billing, planWeek, utcOffsetMinutes: offsetAt(now) };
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
    billing,
    periods: reports,
    prices: { verifiedAt: PRICES_VERIFIED_AT },
    notVerified: notVerifiedOf(claudeOwn, billing),
    claudeOwn,
    days: [],
    actionsLog: [],
    ai: emptyAiBundle('not-asked', 'fast'),
    diagnostics,
  };
}

/** Measures the open days, joins them with the stored ones and writes (docs/02, section 11). Returns all stored days. */
async function updateDays($: Host, state: RunState, records: FileRecords[], bundle: ReportBundle, cfg: SafetyConfig, read: ProjectsRead, own: ClaudeOwnData): Promise<DayRecord[]> {
  const stored = await loadDays($, state.job.paths);
  const closed = new Set(stored.filter((d) => d.closed).map((d) => d.day));
  const all = assemble(records);
  const first = all.calls.length > 0 ? all.calls[0]!.at : state.now;
  const today = localDayOf(state.now, state.offsetAt);
  const days = daysOf({ from: Math.min(first, state.now), to: state.now + 1 }, state.offsetAt).filter((d) => !closed.has(d));
  // Snapshot of the settings: only in the all-projects report (in a project report, the settings read are the project's only).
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
  // Only folders with a conversation in some period: the global scope does not read every old repository on the machine.
  const widest = { from: Math.min(...state.periods.map((p) => p.window.from)), to: Math.max(...state.periods.map((p) => p.window.to)) };
  const dirs = scopeDirs(records, state.scope, widest);
  const safetyConfig = await readSafetyConfig($, job.paths, dirs);
  const since = widest.from - 2 * 86_400_000;
  const projectsRead = await readProjects($, job.paths, dirs, since);
  const claudeOwn = await readClaudeOwn($, job.paths, { ...ownScope(records, state.scope, state.offsetAt), now: state.now });
  const actionsLog = await loadActionsLog($, job.paths);
  const doneOn = lastDoneOn(actionsLog);
  // D34: with the limit empty (claude -p), the way of paying comes from the last limit stored in the daily record.
  const billing = billingOf(claudeOwn.planLimits, await loadDays($, job.paths), localDayOf(state.now, state.offsetAt));
  const bundle = buildBundle(records, state.periods, state.offsetAt, state.now, {
    filesRead: job.fresh.size,
    filesFromCache: fromCache,
    filesSkipped: 0,
    syncIncomplete: !isSyncDone(job),
    excludeSession: state.dev.excludeSession ?? null,
  }, state.scope, { locale: state.locale, defaultPeriod: state.settings.defaultPeriod }, safetyConfig, projectsRead, { claudeOwn, doneOn, billing });
  if (state.scope.kind === 'project' && bundle.periods.every((p) => p.calls === 0)) return { text: messagesFor(state.locale)['summary.projectEmpty'], bundle: null };
  const days = await updateDays($, state, records, bundle, safetyConfig, projectsRead, claudeOwn);
  const today = localDayOf(state.now, state.offsetAt);
  const scopeId = state.scope.kind === 'project' ? state.scope.id : null;
  bundle.days = scopeId === null ? days : days.map((d) => ({ ...d, byProject: d.byProject.filter((p) => p.projectId === scopeId) }));
  if (state.compare) bundle.compare = { custom: state.compare };
  bundle.actionsLog = actionsLog.done.map((m) => {
    const def = CATALOG.find((a) => a.id === m.id);
    return { ...m, comparison: def ? compareAround(days, def.indicator, m.markedDoneOn, today) : { state: 'early' as const, daysLeft: 7 } };
  });
  // D36: token savings, possible (period actions) and achieved (daily record), per period.
  for (const p of bundle.periods) p.savings = savingsOf({ actions: p.actions, days: bundle.days, marks: actionsLog.done, today });
  if (state.anon) {
    // Sharing version: only the anonymous file; the usual report and last.json stay as they are.
    const anon = anonymize(bundle, messagesFor(state.locale));
    checkOutput(anon);
    const anonPath = reportFile(job.paths, state.scope, 'report-anonimo.html');
    await writeAtomic($, job.paths.dataDir, anonPath, reportHtml(anon));
    const openedAnon = (state.dev.open ?? state.settings.openReport) ? await openReport($, state.platform, anonPath) : false;
    return { text: reportSummary(anon, openedAnon, displayPath(anonPath, job.paths.home)), bundle: anon };
  }
  // AI analyses (D38): asked before, with the estimate; the page opens on the answer.
  const M = messagesFor(state.locale);
  const reportPath = reportFile(job.paths, state.scope, 'report.html');
  const lastPath = reportFile(job.paths, state.scope, 'last.json');
  const custom = state.periods.find((p) => p.id === 'custom');
  const aiWindow = aiWindowOf(state.now, custom ? custom.window : null);
  const aiInput = analysisInputOf(state, records, bundle, projectsRead, reportPath, lastPath, aiWindow ?? { from: state.now, to: state.now });
  const settings = state.settings;
  const choice = settings.ai.choice;
  const opener: Opener = { platform: state.platform, open: state.dev.open ?? settings.openReport };
  const path = displayPath(reportPath, job.paths.home);
  if (choice === 'never') {
    const opened = await skipReading($, aiInput, opener, 'off');
    const off = { ...bundle, ai: emptyAiBundle('declined', settings.ai.tier) };
    return { text: reportSummary(off, opened, path), bundle: off };
  }
  if (!aiWindow) {
    bundle.ai = emptyAiBundle('not-asked', settings.ai.tier);
    const opened = await writeReport($, aiInput, bundle, opener);
    return { text: reportSummary(bundle, opened, path, [M['summary.aiTooOld']]), bundle };
  }
  if (planIsHigh(aiInput)) {
    // Above the plan cap: no question; what was already stored, with no call (docs/12, section 3.1.6).
    bundle.ai = (await prepareAnalyses($, aiInput)).ai;
    const opened = await writeReport($, aiInput, bundle, opener);
    return { text: reportSummary(bundle, opened, path, [fill(M['summary.aiDone'], { state: M['ai.state.limit'] })]), bundle };
  }
  if (state.inlineAi || !state.interactive) {
    // No panel (claude -p, schedule): "always" reads inside the command, with the per-run limits; otherwise no AI.
    if (choice !== 'always') {
      bundle.ai = emptyAiBundle('not-asked', settings.ai.tier);
      const opened = await writeReport($, aiInput, bundle, opener);
      return { text: reportSummary(bundle, opened, path, [M['summary.aiHowTo']]), bundle };
    }
    const prepared = await prepareAnalyses($, aiInput);
    bundle.ai = prepared.ai;
    const opened = await writeReport($, aiInput, bundle, opener);
    if (!prepared.job) return { text: reportSummary(bundle, opened, path), bundle };
    const ai = await runAnalysesInline($, prepared.job);
    const final = { ...bundle, ai };
    return { text: reportSummary(final, opened, path, [fill(M['summary.aiDone'], { state: M[`ai.state.${ai.state}`] })]), bundle: final };
  }
  // The numbers are stored first (done and hide read last.json); the page opens on the answer.
  bundle.ai = emptyAiBundle('not-asked', settings.ai.tier);
  await writeReport($, aiInput, bundle, { ...opener, open: false });
  const question = await questionFor($, aiInput, planWeekUsdOf(days, bundle, state));
  if (choice === 'always' && !state.customPeriod) {
    const opened = await startReading($, aiInput, opener, question.estimate);
    return { text: reportSummary(bundle, opened, path, [M['summary.aiRunning']]), bundle };
  }
  if (await openQuestion($, job.paths, state.locale, { input: aiInput, opener, question })) {
    return { text: reportSummary(bundle, false, path, [M['summary.aiQuestion']]), bundle };
  }
  // The panel could not be drawn: "always" reads as if it had been answered; "ask" gives the report as it is.
  if (choice === 'always') {
    const opened = await startReading($, aiInput, opener, question.estimate);
    return { text: reportSummary(bundle, opened, path, [M['summary.aiRunning']]), bundle };
  }
  const opened = opener.open ? await openReport($, state.platform, reportPath) : false;
  return { text: reportSummary(bundle, opened, path, [M['summary.aiHowTo']]), bundle };
}

/** List-price equivalent spent since the week window of the plan started, from the daily record (all projects). */
function planWeekUsdOf(days: readonly DayRecord[], bundle: ReportBundle, state: RunState): number | null {
  const week = weekWindow(bundle.claudeOwn?.planLimits ?? null);
  if (!week?.resetsAt) return null;
  return windowUsd(days, localDayOf(Date.parse(week.resetsAt) - 7 * 86_400_000, state.offsetAt));
}

/** What the analyses use from what the report already read: conversations in scope, files and periods. */
function analysisInputOf(state: RunState, records: FileRecords[], bundle: ReportBundle, read: ProjectsRead, reportPath: string, lastPath: string, window: { from: number; to: number }): AnalysisInput {
  const dayOf = (at: number) => localDayOf(at, state.offsetAt);
  const widest = { from: Math.min(...state.periods.map((p) => p.window.from)), to: Math.max(...state.periods.map((p) => p.window.to)) };
  const sessions = sessionsIn(assemble(records), widest, state.dev.excludeSession ?? null, dayOf).filter((s) => inScope(s.projectPath, state.scope));
  const groupOf = new Map<string, string>();
  for (const g of read.groups) for (const d of g.dirs) groupOf.set(d, g.id);
  const scopeId = state.scope.kind === 'project' ? state.scope.id : null;
  const facts = sessionFacts(sessions, (p) => scopeId ?? groupOf.get(p) ?? null, state.periods, dayOf);
  const files = new Map<string, { path: string; size: number }>();
  for (const f of state.job.plan.inScope) if (!f.isSubagentFile) files.set(f.sessionId, { path: f.path, size: f.size });
  return {
    paths: state.job.paths,
    scope: state.scope,
    locale: state.locale,
    settings: state.settings,
    now: state.now,
    dayOf,
    facts,
    files,
    periods: state.periods.map((p) => ({ id: p.id, from: p.window.from, to: p.window.to, calls: bundle.periods.find((b) => b.id === p.id)?.calls ?? 0 })),
    firstHistoryDay: dayOf(widest.from),
    insightsSessions: scopeId === null ? null : new Set(facts.map((f) => f.sessionId)),
    bundle,
    reportPath,
    lastPath,
    window,
  };
}

/** `/claudin done <n>`: marks action n of the last report (the most recent between the all-projects one and the project one). */
/** The global last.json and the one for the session folder's project (the most recent counts for `done` and `hide`). */
async function lastCandidates($: Host, paths: ProductPaths, dev: DevOptions): Promise<string[]> {
  const candidates = [dataFile(paths, 'last.json')];
  const found = dev.projectRoots && dev.projectRoots.length > 0 ? projectScope(dev.projectRoots[0] as string, dev.projectRoots.slice(1)) : await resolveProject($, paths.home);
  if (found) candidates.push(reportFile(paths, found, 'last.json'));
  return candidates;
}

async function markActionDone($: Host, paths: ProductPaths, target: string, dev: DevOptions, M: Messages, locale: Locale): Promise<string> {
  if (target === '') return M['done.usage'];
  const candidates = await lastCandidates($, paths, dev);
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

/** Error sentence for the person; technical detail (only code, stage and error name) in errors.log. */
async function reportError($: Host, paths: ProductPaths | null, err: unknown, code: number, M: Messages): Promise<string> {
  const name = err instanceof Error ? err.name : typeof err;
  if (err instanceof OldClaudeCodeError) code = 10;
  try {
    if (paths) {
      const at = isoOf(await $.clock.now());
      await appendErrorLog($, dataFile(paths, 'errors.log'), `${at} CL-${String(code).padStart(3, '0')} ${name}`);
    }
  } catch {
    // no way to write: the sentence still applies
  }
  return code === 10 ? M['summary.oldVersion'] : fill(M['summary.error'], { n: code });
}

/** ISO instant from the Node substitute or from acceptance. */
export function instantOrNull(text: string | undefined): number | null {
  return text ? parseInstant(text) : null;
}
