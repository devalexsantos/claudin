// Análises com IA (docs/12, seção 7): rodam DEPOIS que o relatório com os números foi gravado. Em conversa,
// em passos agendados, um pedido ao modelo por passo; em `claude -p`, dentro do próprio comando.
// O progresso mora em arquivo (rótulos, resultados, medidor): se o mod recarregar no meio, a próxima
// execução continua. Nenhum texto da IA sai daqui para o resumo, aviso, painel ou registro.
import type { Host } from '../host/types';
import type { Locale } from '../model/locale';
import type { Settings } from '../model/settings';
import type { Scope } from '../model/scope';
import type { ReportBundle } from '../report/bundle';
import type { Messages } from '../report/messages/index';
import { messagesFor } from '../report/messages/index';
import { actionTitle, headlineText } from '../report/text';
import { reportHtml } from '../report/html';
import { checkOutput, guardAiBundle } from '../privacy/output-guard';
import { fill, formatShortDay, formatTokens, formatUsd, formatWhen } from '../util/format';
import { localHourStamp, weekWindow } from '../metrics/billing';
import { shortHash } from '../util/hash';
import type { ProductPaths } from '../io/paths';
import { appendErrorLog, writeAtomic, writeJsonAtomic } from '../io/data-dir';
import { dataFile } from '../io/paths';
import { askModel } from '../io/model';
import { readTypedPrompts } from '../io/typed-prompts';
import { readInsightsTexts } from '../io/insights-texts';
import {
  loadHidden, loadLabels, loadResult, loadTopicDays, loadTopics, loadTranslations, loadUsage,
  saveLabels, saveResult, saveTopicDays, saveTopics, saveTranslations, saveUsage,
} from '../io/ai-files';
import type { AiBundle, AiState, AiUsage, ConversationLabel, ModelAnswer, ModelRequest } from '../ai/types';
import { emptyAiBundle, emptyUsage } from '../ai/types';
import type { SessionFacts } from '../ai/labels';
import { labelQueue, needsLabel } from '../ai/labels';
import { projectLetters } from '../ai/facts';
import type { Excerpt } from '../ai/excerpts';
import { EXCERPT_LIMITS, excerptChars, excerptOf, projectLetter } from '../ai/excerpts';
import type { RedactLabels } from '../ai/redact';
import { redact } from '../ai/redact';
import type { TopicsFile } from '../ai/topics';
import { topicsOf, useTopic } from '../ai/topics';
import type { HiddenFile } from '../ai/findings';
import type { UsageFile } from '../ai/usage';
import { addCall, monthUsage } from '../ai/usage';
import type { TopicDays } from '../ai/topic-days';
import { topicTrend, updateTopicDays } from '../ai/topic-days';
import type { Budget } from '../ai/budget';
import { canCall, newBudget, planTooHigh } from '../ai/budget';
import type { CatalogPeriod, RuleGroup, Translation, WeekResult } from '../ai/catalog';
import { assignCodes, buildAnalyses } from '../ai/catalog';
import type { WeekInput } from '../ai/week-input';
import { allowedNumbers, mentionsMoney } from '../ai/week-input';
import { checkLabels, checkRuleGroups, checkTranslations, checkWeek, onlyKnownNumbers } from '../ai/validate';
import { LABEL_VERSION } from '../ai/prompts/version';
import { LABELS_SYSTEM, LABELS_TIMEOUT_MS, LABELS_TOKENS_PER_CONVERSATION, RETRY_SUFFIX, labelsDynamic, labelsStatic } from '../ai/prompts/labels';
import { WEEK_MAX_TOKENS, WEEK_RETRY_SUFFIX, WEEK_SYSTEM, WEEK_TIMEOUT_MS, weekStatic } from '../ai/prompts/week';
import { RULES_MAX_TOKENS, RULES_SYSTEM, RULES_TIMEOUT_MS, rulesDynamic, rulesStatic } from '../ai/prompts/rules';
import { TRANSLATE_BATCH, TRANSLATE_MAX_TOKENS, TRANSLATE_STATIC, TRANSLATE_SYSTEM, TRANSLATE_TIMEOUT_MS, translateDynamic } from '../ai/prompts/translate';

/** O que o relatório já calculou e que as análises usam. Montado por `generate.ts`. */
export interface AnalysisInput {
  paths: ProductPaths;
  scope: Scope;
  locale: Locale;
  settings: Settings;
  now: number;
  dayOf: (at: number) => string;
  facts: SessionFacts[];
  /** Arquivo principal de cada conversa, para reler o que a pessoa digitou. */
  files: Map<string, { path: string; size: number }>;
  periods: CatalogPeriod[];
  firstHistoryDay: string | null;
  /** Conversas do escopo, para ler só os textos do /insights delas (null no global: todas). */
  insightsSessions: Set<string> | null;
  bundle: ReportBundle;
  reportPath: string;
  lastPath: string;
}

type Task = 'labels-first' | 'week' | 'rules' | 'translate' | 'labels-rest';

interface Stores {
  labels: Map<string, ConversationLabel>;
  topics: TopicsFile;
  hidden: HiddenFile;
  usage: UsageFile;
  translations: Record<string, string>;
  topicDays: TopicDays;
}

interface AnalysisJob extends AnalysisInput {
  stores: Stores;
  queue: { first: SessionFacts[]; rest: SessionFacts[] };
  tasks: Task[];
  budget: Budget;
  run: AiUsage;
  ok: number;
  failed: number;
  blocked: boolean;
  /** O teto acabou com trabalho por fazer. */
  skipped: boolean;
  week: WeekResult | null;
  weekDropped: boolean;
  ruleGroups: RuleGroup[] | null;
  insightsTexts: string[] | null | undefined;
  invalidValues: number;
  /** Conversas que não deram trecho nesta execução (sem pedido digitado reconhecível). */
  unlabelable: Set<string>;
}

/** Análise em passos neste carregamento do mod. Some se o mod recarregar; o progresso já está em arquivo. */
let analysis: AnalysisJob | null = null;

export function isAnalysisRunning(): boolean {
  return analysis !== null;
}

function consentOf(s: Settings): AiBundle['consent'] {
  return s.ai.consent === 'granted' ? 'granted' : s.ai.consent === 'declined' ? 'declined' : 'not-asked';
}

function redactLabels(M: Messages): RedactLabels {
  return { secret: M['ai.redact.secret'], email: M['ai.redact.email'], number: M['ai.redact.number'] };
}

function monthOf(day: string): string {
  return day.slice(0, 7);
}

export async function loadStores($: Host, paths: ProductPaths): Promise<Stores> {
  return {
    labels: await loadLabels($, paths),
    topics: await loadTopics($, paths),
    hidden: await loadHidden($, paths),
    usage: await loadUsage($, paths),
    translations: await loadTranslations($, paths),
    topicDays: await loadTopicDays($, paths),
  };
}

/**
 * Prepara as análises. Sem consentimento: pacote vazio e nada mais. Limite do plano alto: o que já estava
 * guardado, sem chamada. Senão devolve o trabalho a fazer (ou nenhum, quando tudo já estava guardado).
 */
export async function prepareAnalyses($: Host, input: AnalysisInput): Promise<{ ai: AiBundle; job: AnalysisJob | null }> {
  const s = input.settings.ai;
  if (s.consent !== 'granted') return { ai: emptyAiBundle(consentOf(input.settings), s.tier), job: null };
  const stores = await loadStores($, input.paths);
  const job: AnalysisJob = {
    ...input,
    stores,
    queue: labelQueue(input.facts, stores.labels, input.now),
    tasks: [],
    budget: newBudget(s.maxCallsPerRun, input.now),
    run: emptyUsage(),
    ok: 0,
    failed: 0,
    blocked: false,
    skipped: false,
    week: null,
    weekDropped: false,
    ruleGroups: null,
    insightsTexts: undefined,
    invalidValues: 0,
    unlabelable: new Set(),
  };
  const limits = (input.bundle.claudeOwn?.planLimits?.windows ?? []).map((w) => ({ kind: w.id, percentUsed: w.usedPct }));
  if (planTooHigh(limits, s.skipAbovePlanUsagePct)) {
    await fromStoredOnly($, job);
    return { ai: buildAiBundle(job, 'limit'), job: null };
  }
  const off = new Set(s.disabled);
  const wantsLabels = ['i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8', 'i9', 'i1'].some((id) => !off.has(id as never));
  if (wantsLabels) job.tasks.push('labels-first');
  if (!off.has('i1')) job.tasks.push('week');
  if (!off.has('i8')) job.tasks.push('rules');
  if (!off.has('i10') && input.locale === 'pt-BR') job.tasks.push('translate');
  if (wantsLabels) job.tasks.push('labels-rest');
  // O que já está guardado aparece logo, marcado como "analisando".
  await fromStoredOnly($, job);
  return { ai: buildAiBundle(job, 'running'), job };
}

/** Preenche leitura, regras e traduções só com o que já está guardado (nenhuma chamada). */
export async function fromStoredOnly($: Host, job: AnalysisJob): Promise<void> {
  const off = new Set(job.settings.ai.disabled);
  if (!off.has('i1')) {
    const w = await loadResult($, job.paths, weekKey(job, weekInputOf(job)));
    job.week = isWeek(w) ? w : null;
  }
  if (!off.has('i8')) {
    const rules = rulesOf(job);
    const g = rules.length < 2 ? [] : await loadResult($, job.paths, rulesKey(job, rules));
    job.ruleGroups = Array.isArray(g) ? groupsToSessions(g as { ids: number[]; text: string }[], rules) : null;
  }
}

/** Esperando a resposta do painel de consentimento (some se o mod recarregar: a pergunta volta depois). */
let awaitingConsent: AnalysisInput | null = null;

export function setAwaitingConsent(input: AnalysisInput | null): void {
  awaitingConsent = input;
}

/** "Sim" no painel: lê os ajustes de novo (com o consentimento gravado) e começa em passos. */
export async function startAfterConsent($: Host, settings: Settings): Promise<void> {
  const input = awaitingConsent;
  awaitingConsent = null;
  if (!input || analysis) return;
  const prepared = await prepareAnalyses($, { ...input, settings });
  if (!prepared.job) return;
  await $.ui.status(messagesFor(input.locale)['ai.running']);
  startAnalysesInSteps($, prepared.job);
}

/** `claude -p` e o substituto em Node: tudo dentro do comando. */
export async function runAnalysesInline($: Host, job: AnalysisJob): Promise<AiBundle> {
  while (job.tasks.length > 0 && !job.blocked) await runTask($, job);
  return finishAnalyses($, job);
}

/** Em conversa: agenda os passos e devolve na hora. */
export function startAnalysesInSteps($: Host, job: AnalysisJob): void {
  analysis = job;
  $.clock.after(0, () => analysisStep($));
}

export async function analysisStep($: Host): Promise<void> {
  const job = analysis;
  if (!job) return;
  const M = messagesFor(job.locale);
  try {
    if (job.tasks.length > 0 && !job.blocked) {
      await runTask($, job);
      $.clock.after(0, () => analysisStep($));
      return;
    }
    analysis = null;
    const ai = await finishAnalyses($, job);
    await $.ui.status('');
    await $.ui.toast(aiToast(M, job.locale, ai, job.settings.ai.monthlyWarnUsd, job.bundle.billing?.kind === 'plan'));
  } catch (err) {
    analysis = null;
    await logAi($, job, `step ${err instanceof Error ? err.name : typeof err}`);
    await writeFailed($, job);
    await $.ui.status('');
    await $.ui.toast(M['ai.toast.failed']);
  }
}

/** Linha no errors.log: só etapa, código e motivo, nunca texto (docs/08). */
async function logAi($: Host, job: AnalysisJob, detail: string): Promise<void> {
  try {
    const at = new Date(await $.clock.now()).toISOString();
    await appendErrorLog($, dataFile(job.paths, 'errors.log'), `${at} CL-AI ${detail}`);
  } catch {
    // sem como gravar: segue
  }
}

/** Falha no meio: o relatório sai do "analisando" e passa a dizer que não deu, sem nada escrito pela IA. */
async function writeFailed($: Host, job: AnalysisJob): Promise<void> {
  try {
    const ai: AiBundle = { ...emptyAiBundle('granted', job.settings.ai.tier, 'failed'), usage: { thisRun: { ...job.run }, thisMonth: monthUsage(job.stores.usage, monthOf(job.dayOf(job.now))) } };
    const bundle: ReportBundle = { ...job.bundle, ai };
    checkOutput(bundle);
    await writeAtomic($, job.paths.dataDir, job.reportPath, reportHtml(bundle));
    await writeJsonAtomic($, job.paths.dataDir, job.lastPath, bundle);
  } catch {
    await logAi($, job, 'write-failed');
  }
}

/** Aviso do fim: só textos do catálogo e números. */
export function aiToast(M: Messages, locale: Locale, ai: AiBundle, monthlyWarnUsd: number, plan = false): string {
  const key = ai.state === 'ready' ? 'ai.toast.ready' : ai.state === 'partial' ? 'ai.toast.partial' : ai.state === 'blocked' ? 'ai.blocked' : ai.state === 'limit' ? 'ai.limit' : 'ai.failed';
  const month = ai.usage.thisMonth.costUsd;
  // O limite do aviso continua em custo equivalente; para quem tem plano, o texto fala em tokens (D34).
  const tokens = ai.usage.thisMonth.inputTokens + ai.usage.thisMonth.outputTokens;
  const warn = month !== null && month >= monthlyWarnUsd
    ? ' ' + (plan ? fill(M['ai.toast.monthWarn.plan'], { tokens: formatTokens(tokens, locale) }) : fill(M['ai.toast.monthWarn'], { usd: formatUsd(month, locale) }))
    : '';
  return M[key] + warn;
}

export async function runTask($: Host, job: AnalysisJob): Promise<void> {
  const task = job.tasks[0];
  if (task === undefined) return;
  let again = false;
  if (task === 'labels-first') again = await labelStep($, job, job.queue.first);
  else if (task === 'labels-rest') again = await labelStep($, job, job.queue.rest);
  else if (task === 'week') await weekStep($, job);
  else if (task === 'rules') await rulesStep($, job);
  else again = await translateStep($, job);
  if (!again) job.tasks.shift();
}

/** Uma chamada ao modelo, com teto, medidor e o bloqueio da organização. */
export async function callModel($: Host, job: AnalysisJob, req: ModelRequest): Promise<ModelAnswer | null> {
  const now = await $.clock.now();
  if (!canCall(job.budget, now)) {
    job.skipped = true;
    job.tasks = [];
    return null;
  }
  job.budget.calls += 1;
  const r = await askModel($, req);
  if (r.usage) {
    addCall(job.run, job.stores.usage, job.dayOf(now), r.ok ? r.modelId : 'unknown', r.usage);
    await saveUsage($, job.paths, job.stores.usage);
  } else {
    job.run.calls += 1;
  }
  if (r.ok) job.ok += 1;
  else {
    job.failed += 1;
    if (r.reason === 'blocked') {
      job.blocked = true;
      job.tasks = [];
    }
  }
  return r;
}

/** Rotula um lote da fila. Devolve true se a fila ainda tem conversas. */
export async function labelStep($: Host, job: AnalysisJob, queue: SessionFacts[]): Promise<boolean> {
  const M = messagesFor(job.locale);
  const letters = projectLetters(job.facts);
  const batch: Excerpt[] = [];
  const facts: SessionFacts[] = [];
  let chars = 0;
  while (queue.length > 0 && batch.length < EXCERPT_LIMITS.batchConversations) {
    const f = queue[0] as SessionFacts;
    const file = job.files.get(f.sessionId);
    const prompts = file ? await readTypedPrompts($, file.path, file.size) : [];
    if (prompts.length < 2) { queue.shift(); job.unlabelable.add(f.sessionId); continue; }
    const e = excerptOf(f.sessionId, projectLetter(letters.get(f.projectId) ?? 0), prompts, redactLabels(M));
    const c = excerptChars(e);
    if (batch.length > 0 && chars + c > EXCERPT_LIMITS.batchChars) break;
    queue.shift();
    batch.push(e);
    facts.push(f);
    chars += c;
  }
  if (batch.length === 0) return false;
  const topicsByLetter = new Map<string, string[]>();
  for (const f of facts) topicsByLetter.set(projectLetter(letters.get(f.projectId) ?? 0), topicsOf(job.stores.topics, f.projectId, job.now));
  const req: ModelRequest = {
    tier: job.settings.ai.tier,
    system: LABELS_SYSTEM,
    staticPrompt: labelsStatic(job.locale),
    dynamicPrompt: labelsDynamic(batch, topicsByLetter),
    maxTokens: LABELS_TOKENS_PER_CONVERSATION * batch.length,
    timeoutMs: LABELS_TIMEOUT_MS,
  };
  const shown = batch.map((e) => e.items.length);
  let r = await callModel($, job, req);
  let check = r && r.ok ? checkLabels(r.text, shown) : null;
  if (r && r.ok && check && !check.usable) {
    r = await callModel($, job, { ...req, dynamicPrompt: req.dynamicPrompt + RETRY_SUFFIX });
    check = r && r.ok ? checkLabels(r.text, shown) : null;
  }
  if (!r || !r.ok || !check || !check.usable) return queue.length > 0 && !job.blocked && job.tasks.length > 0;
  job.invalidValues += check.invalidValues;
  const now = await $.clock.now();
  for (const [n, l] of check.labels) {
    const f = facts[n - 1];
    const e = batch[n - 1];
    if (!f || !e) continue;
    const topic = useTopic(job.stores.topics, f.projectId, l.topic, f.lastAt, job.now);
    const original = l.example ? (e.items[l.example.index] ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) : '';
    job.stores.labels.set(f.sessionId, {
      sessionId: f.sessionId, projectId: f.projectId, startedAt: f.startedAt, labelVersion: LABEL_VERSION, modelId: r.modelId, labeledAt: now,
      promptsSeen: f.prompts, topic, workType: l.workType, repeated: l.repeated, corrections: l.corrections, vague: l.vague,
      standingRules: l.standingRules, unfinished: l.unfinished, riskyAsks: l.riskyAsks,
      example: l.example && original !== '' ? { original, better: l.example.better, why: l.example.why } : null,
    });
  }
  await saveLabels($, job.paths, job.stores.labels, job.now);
  await saveTopics($, job.paths, job.stores.topics);
  return queue.length > 0;
}

function isWeek(v: unknown): v is WeekResult {
  const o = v as Record<string, unknown> | null;
  return typeof o === 'object' && o !== null && typeof o['reading'] === 'string' && typeof o['highlight'] === 'string' && typeof o['generatedAt'] === 'string';
}

/** Entrada da I1: só números e frases do catálogo; assuntos com a parcela do gasto. Sem dólar para quem tem plano (D34). */
export function weekInputOf(job: AnalysisJob): WeekInput {
  const M = messagesFor(job.locale);
  const L = job.locale;
  const p = job.bundle.periods.find((x) => x.id === '7d');
  const w7 = job.periods.find((x) => x.id === '7d');
  const off = job.bundle.utcOffsetMinutes;
  const plan = job.bundle.billing?.kind === 'plan';
  const day = (iso: string) => new Date(Date.parse(iso) + off * 60_000).toISOString().slice(0, 10);
  const topics = new Map<string, number>();
  let repeated = 0;
  let corrections = 0;
  for (const f of job.facts) {
    const l = job.stores.labels.get(f.sessionId);
    const cost = f.costByPeriod['7d'] ?? 0;
    if (!l || cost === 0) continue;
    topics.set(l.topic, (topics.get(l.topic) ?? 0) + cost);
    repeated += l.repeated.length;
    corrections += l.corrections;
  }
  let previous: number | null = null;
  let previousTokens: number | null = null;
  if (w7) {
    const span = w7.to - w7.from;
    const from = job.dayOf(w7.from - span);
    const to = job.dayOf(w7.from);
    previous = 0;
    for (const f of job.facts) for (const [d, c] of Object.entries(f.costByDay)) if (d >= from && d < to) previous += c;
    previous = Math.round(previous * 100) / 100;
    const days = job.bundle.days.filter((d) => d.origin === 'measured' && d.day >= from && d.day < to);
    previousTokens = days.length === 0 ? null : days.reduce((a, d) => a + d.byProject.reduce((b, x) => b + x.tokens.input + x.tokens.cacheWrite5m + x.tokens.cacheWrite1h + x.tokens.cacheRead + x.tokens.output, 0), 0);
  }
  const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
  const total = p?.spend.costUsd.total ?? null;
  const share = (c: number) => (total !== null && total > 0 ? Math.round((1000 * c) / total) / 10 : 0);
  const ranked = [...topics.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
  const common = {
    periodo: p ? `${formatShortDay(day(p.window.from), L)} - ${formatShortDay(day(new Date(Date.parse(p.window.to) - 1).toISOString()), L)}` : '',
    dias_de_trabalho: p?.window.activeDays ?? 0,
    notas: {
      gasto: p ? M[`rating.${p.ratings.spend.rating}`] : '',
      ritmo: p ? M[`rating.${p.ratings.performance.rating}`] : '',
      seguranca: p ? M[`rating.${p.ratings.safety.rating}`] : '',
    },
    achados: p ? [...p.ratings.spend.headlines, ...p.ratings.performance.headlines, ...p.ratings.safety.headlines].map((h) => headlineText(M, L, h)) : [],
  };
  const tail = {
    pedidos_repetidos: repeated,
    nao_era_isso: corrections,
  };
  const acoes = p ? p.actions.filter((a) => !a.following).slice(0, 3).map((a) => actionTitle(M, a.id)) : [];
  if (plan) {
    const week = job.bundle.scope.kind === 'global' ? weekWindow(job.bundle.claudeOwn?.planLimits ?? null) : null;
    const tokens = p?.spend.tokens.total ?? 0;
    const active = p?.window.activeDays ?? 0;
    return {
      forma_de_pagar: 'plano',
      ...(week ? { limite_semana: { usado_pct: Math.round(week.usedPct), projecao_pct: week.projectedPct, volta_a_zero: week.resetsAt ? formatWhen(localHourStamp(week.resetsAt, off), L) : null } } : {}),
      tokens: formatTokens(tokens, L),
      tokens_por_dia: active > 0 ? formatTokens(tokens / active, L) : null,
      ...common,
      assuntos: ranked.map(([assunto, c]) => ({ assunto, parte_do_gasto_pct: share(c) })),
      ...tail,
      periodo_anterior_tokens: previousTokens === null ? null : formatTokens(previousTokens, L),
      acoes,
    };
  }
  return {
    forma_de_pagar: 'uso',
    custo_usd: r2(total),
    custo_por_dia_usd: r2(p?.spend.costUsd.perActiveDay ?? null),
    ...common,
    assuntos: ranked.map(([assunto, c]) => ({ assunto, custo_usd: Math.round(c * 100) / 100, parte_do_gasto_pct: share(c) })),
    ...tail,
    periodo_anterior_custo_usd: previous,
    acoes,
  };
}

function weekKey(job: AnalysisJob, input: WeekInput): string {
  return shortHash(`i1|${LABEL_VERSION}|${job.settings.ai.tier}|${job.locale}|${JSON.stringify(input)}`);
}

export async function weekStep($: Host, job: AnalysisJob): Promise<void> {
  const p7 = job.periods.find((p) => p.id === '7d');
  if (!p7 || p7.calls < 20) return;
  const input = weekInputOf(job);
  const key = weekKey(job, input);
  const cached = await loadResult($, job.paths, key);
  if (isWeek(cached)) { job.week = cached; return; }
  const req: ModelRequest = { tier: job.settings.ai.tier, system: WEEK_SYSTEM, staticPrompt: weekStatic(job.locale), dynamicPrompt: JSON.stringify(input, null, 1), maxTokens: WEEK_MAX_TOKENS, timeoutMs: WEEK_TIMEOUT_MS };
  const allowed = allowedNumbers(input);
  const good = (r: ModelAnswer | null) => {
    if (!r || !r.ok) return null;
    const w = checkWeek(r.text);
    if (w && input.forma_de_pagar === 'plano' && mentionsMoney(`${w.reading} ${w.highlight}`)) return null;
    return w && onlyKnownNumbers(`${w.reading} ${w.highlight}`, allowed) ? w : null;
  };
  let r = await callModel($, job, req);
  let w = good(r);
  if (!w && r && r.ok) {
    r = await callModel($, job, { ...req, dynamicPrompt: req.dynamicPrompt + WEEK_RETRY_SUFFIX });
    w = good(r);
  }
  if (!w) {
    // Número inventado duas vezes, ou resposta fora do formato: a análise não é mostrada.
    if (r && r.ok) job.weekDropped = true;
    job.week = null;
    return;
  }
  job.week = { reading: w.reading, highlight: w.highlight, generatedAt: new Date(await $.clock.now()).toISOString() };
  await saveResult($, job.paths, key, job.week, job.now);
}

interface RuleRef { id: number; text: string; sessionId: string; startedAt: number }

/** Regras das conversas dos últimos 30 dias, numeradas em ordem fixa. */
function rulesOf(job: AnalysisJob): RuleRef[] {
  const since = job.now - 30 * 86_400_000;
  const out: RuleRef[] = [];
  for (const f of job.facts) {
    if (f.lastAt < since) continue;
    const l = job.stores.labels.get(f.sessionId);
    if (!l) continue;
    for (const t of l.standingRules) out.push({ id: out.length + 1, text: t, sessionId: f.sessionId, startedAt: f.startedAt });
  }
  return out;
}

function rulesKey(job: AnalysisJob, rules: readonly RuleRef[]): string {
  return shortHash(`i8|${LABEL_VERSION}|${job.settings.ai.tier}|${job.locale}|${rules.map((r) => `${r.id}:${r.text}`).join('\n')}`);
}

function groupsToSessions(groups: readonly { ids: number[]; text: string }[], rules: readonly RuleRef[]): RuleGroup[] {
  const byId = new Map(rules.map((r) => [r.id, r]));
  return groups.map((g) => {
    const refs = g.ids.map((i) => byId.get(i)).filter((r): r is RuleRef => r !== undefined);
    return { text: g.text, sessionIds: refs.map((r) => r.sessionId), lastStartedAt: Math.max(0, ...refs.map((r) => r.startedAt)) };
  });
}

export async function rulesStep($: Host, job: AnalysisJob): Promise<void> {
  const rules = rulesOf(job);
  if (rules.length < 2) { job.ruleGroups = []; return; }
  const key = rulesKey(job, rules);
  const cached = await loadResult($, job.paths, key);
  if (Array.isArray(cached)) { job.ruleGroups = groupsToSessions(cached as { ids: number[]; text: string }[], rules); return; }
  const req: ModelRequest = { tier: job.settings.ai.tier, system: RULES_SYSTEM, staticPrompt: rulesStatic(job.locale), dynamicPrompt: rulesDynamic(rules), maxTokens: RULES_MAX_TOKENS, timeoutMs: RULES_TIMEOUT_MS };
  const ids = rules.map((r) => r.id);
  let r = await callModel($, job, req);
  let groups = r && r.ok ? checkRuleGroups(r.text, ids) : null;
  if (!groups && r && r.ok) {
    r = await callModel($, job, { ...req, dynamicPrompt: req.dynamicPrompt + RETRY_SUFFIX });
    groups = r && r.ok ? checkRuleGroups(r.text, ids) : null;
  }
  if (!groups) return;
  await saveResult($, job.paths, key, groups, job.now);
  job.ruleGroups = groupsToSessions(groups, rules);
}

/** Traduz até 10 textos novos do /insights por chamada. Devolve true se ainda faltam. */
export async function translateStep($: Host, job: AnalysisJob): Promise<boolean> {
  if (job.insightsTexts === undefined) job.insightsTexts = await readInsightsTexts($, job.paths, job.insightsSessions);
  const texts = job.insightsTexts;
  if (!texts) return false;
  const M = messagesFor(job.locale);
  const missing: { hash: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const t of texts) {
    const clean = redact(t, redactLabels(M));
    const hash = shortHash(clean);
    if (seen.has(hash) || job.stores.translations[hash] !== undefined) continue;
    seen.add(hash);
    missing.push({ hash, text: clean });
  }
  if (missing.length === 0) return false;
  const batch = missing.slice(0, TRANSLATE_BATCH);
  const req: ModelRequest = { tier: job.settings.ai.tier, system: TRANSLATE_SYSTEM, staticPrompt: TRANSLATE_STATIC, dynamicPrompt: translateDynamic(batch.map((b) => b.text)), maxTokens: TRANSLATE_MAX_TOKENS, timeoutMs: TRANSLATE_TIMEOUT_MS };
  const r = await callModel($, job, req);
  const got = r && r.ok ? checkTranslations(r.text, batch.length) : null;
  if (!got || got.size === 0) return false;
  for (const [n, t] of got) job.stores.translations[(batch[n - 1] as { hash: string }).hash] = t;
  await saveTranslations($, job.paths, job.stores.translations);
  return missing.length > batch.length;
}

function translationsShown(job: AnalysisJob): Translation[] | null {
  if (job.insightsTexts === undefined || job.insightsTexts === null) return job.insightsTexts === null ? null : [];
  const M = messagesFor(job.locale);
  const out: Translation[] = [];
  const seen = new Set<string>();
  for (const t of job.insightsTexts) {
    const hash = shortHash(redact(t, redactLabels(M)));
    const tr = job.stores.translations[hash];
    if (tr === undefined || seen.has(hash)) continue;
    seen.add(hash);
    out.push({ text: tr });
  }
  return out;
}

function coverageOf(job: AnalysisJob): { labeled: number; pending: number } {
  const since = job.now - 30 * 86_400_000;
  let labeled = 0;
  let pending = 0;
  for (const f of job.facts) {
    if (f.lastAt < since || f.prompts < 2 || job.unlabelable.has(f.sessionId)) continue;
    if (needsLabel(f, job.stores.labels.get(f.sessionId), job.now)) pending += 1;
    else labeled += 1;
  }
  return { labeled, pending };
}

export function buildAiBundle(job: AnalysisJob, state: AiState): AiBundle {
  const M = messagesFor(job.locale);
  const coverage = coverageOf(job);
  const off = new Set(job.settings.ai.disabled);
  const analyses = buildAnalyses({
    now: job.now,
    periods: job.periods,
    sessions: job.facts,
    labels: job.stores.labels,
    pendingLabels: coverage.pending,
    disabled: off,
    hidden: job.stores.hidden.hidden,
    week: job.week,
    ruleGroups: job.ruleGroups,
    translations: job.locale === 'pt-BR' ? translationsShown(job) : null,
    translateOn: job.locale === 'pt-BR',
    text: {
      work: { new: M['ai.work.new'], fix: M['ai.work.fix'], visual: M['ai.work.visual'], question: M['ai.work.question'], setup: M['ai.work.setup'], data: M['ai.work.data'], publish: M['ai.work.publish'], other: M['ai.work.other'] },
      risky: { 'publish-unchecked': M['ai.risky.publish-unchecked'], delete: M['ai.risky.delete'], 'paste-secret': M['ai.risky.paste-secret'], 'skip-confirmation': M['ai.risky.skip-confirmation'] },
      rulesCopy: M['ai.i8.copy'],
    },
  });
  if (job.weekDropped) for (const a of analyses) if (a.id === 'i1' && a.state === 'pending') a.state = 'no-finding';
  const codes = assignCodes(analyses);
  const scopeProject = job.scope.kind === 'project' ? job.scope.id : null;
  return {
    consent: 'granted',
    state,
    tier: job.settings.ai.tier,
    coverage,
    analyses,
    topicTrend: off.has('i2') ? [] : topicTrend(job.stores.topicDays, scopeProject),
    codes,
    usage: { thisRun: { ...job.run }, thisMonth: monthUsage(job.stores.usage, monthOf(job.dayOf(job.now))) },
  };
}

/** Fecha a execução: estado, Evolução por assunto, e o relatório regravado com o que a IA escreveu. */
export async function finishAnalyses($: Host, job: AnalysisJob): Promise<AiBundle> {
  if (!job.settings.ai.disabled.includes('i2')) {
    job.stores.topicDays = updateTopicDays(job.stores.topicDays, job.facts, job.stores.labels, job.firstHistoryDay);
    await saveTopicDays($, job.paths, job.stores.topicDays);
  }
  if (job.insightsTexts === undefined && job.locale === 'pt-BR' && !job.settings.ai.disabled.includes('i10')) job.insightsTexts = await readInsightsTexts($, job.paths, job.insightsSessions);
  const coverage = coverageOf(job);
  const state: AiState = job.blocked ? 'blocked'
    : job.ok === 0 && job.failed > 0 ? 'failed'
      : job.skipped || coverage.pending > 0 ? 'partial' : 'ready';
  const guarded = guardAiBundle(buildAiBundle(job, state));
  for (const d of guarded.dropped) await logAi($, job, `guard ${d}`);
  const ai = guarded.ai;
  const bundle: ReportBundle = { ...job.bundle, ai };
  checkOutput(bundle);
  await writeAtomic($, job.paths.dataDir, job.reportPath, reportHtml(bundle));
  await writeJsonAtomic($, job.paths.dataDir, job.lastPath, bundle);
  return ai;
}
