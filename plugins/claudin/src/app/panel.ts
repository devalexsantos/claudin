// ClaudIn panels (docs/14, sections 3.3 and 3.4; docs/12, sections 3 and 8.2): the language the first time,
// the question about AI analyses and /claudin config. No text written by the AI shows up here.
// List with arrows and Enter (`Select` with `autoFocus`), the design checked by the owner in M0.
// Nothing chosen here goes into the conversation.
import type { EngineInterface, RenderElement } from 'claude-code';
import type { Host } from '../host/types';
import type { Locale } from '../model/locale';
import { LOCALES, LOCALE_NAMES, isLocale } from '../model/locale';
import type { Settings } from '../model/settings';
import { effectiveLocale } from '../model/settings';
import { saveSettings } from '../io/settings-file';
import type { ProductPaths } from '../io/paths';
import { messagesFor } from '../report/messages/index';
import { fill } from '../util/format';
import { afterSetup } from './generate';
import type { GenerateInput } from './generate';
import type { AnalysisInput, Opener, Question } from './analyze';
import { answerQuestion, setPendingQuestion } from './analyze';
import type { AiChoice } from '../model/settings';
import { formatShortDay } from '../util/format';
import { deleteAi, showHiddenAgain } from './ai-commands';
import { loadHidden, loadUsage } from '../io/ai-files';
import { monthUsage } from '../ai/usage';
import type { AiAnalysisId } from '../ai/types';
import type { PerConversation } from '../ai/types';
import { AI_ANALYSES, DEFAULT_PER_CONVERSATION, PER_CONVERSATION_OPTIONS, isAiAnalysisId, isPerConversation } from '../ai/types';
import { formatInt, formatTokens, formatUsd } from '../util/format';
import { loadDays } from '../io/days-files';
import { billingOf } from '../metrics/billing';

export const PANEL_ID = 'claudin-panel';

/** "up to 5 repeated requests and 5 rules", with "(default)" on 3 (D39). */
function detailLabel(M: ReturnType<typeof messagesFor>, n: PerConversation): string {
  const text = fill(M['config.aiDetailValue'], { n });
  return n === DEFAULT_PER_CONVERSATION ? `${text} ${M['config.default']}` : text;
}

/** How each stored choice reads in the settings (D38). */
const CHOICE_LABEL = { ask: 'config.aiAsk', always: 'config.aiAlways', never: 'config.aiNever' } as const;

type ConfigView = 'list' | 'language' | 'openReport' | 'defaultScope' | 'defaultPeriod' | 'ai' | 'aiTier' | 'aiDetail' | 'aiTypes' | 'aiDelete';

interface PanelState {
  mode: 'setup' | 'config' | 'question';
  /** Question mode: what the panel shows (D38). */
  question: Question | null;
  view: ConfigView;
  paths: ProductPaths;
  settings: Settings;
  suggested: Locale;
  /** Setup: the command the person asked for, to build the report after the choice. */
  pending: GenerateInput | null;
  /** Config: hidden findings and the month's usage, read on open. */
  hiddenCount: number;
  /** `plan`: the person has a plan (D34) and the month's usage shows in tokens. */
  month: { usd: number | null; tokens: number; calls: number; plan: boolean };
}

let panel: PanelState | null = null;

/**
 * Someone is watching (the command came from a person). So "no surface connected" in `ui.open` means "not yet":
 * the app connects right after and draws the panel that stayed open. With nobody watching (`-p`), the panel is closed.
 */
let screenExpected = false;
export function expectScreen(value: boolean): void {
  screenExpected = value;
}

export function isClaudinPanel(requestId: unknown): boolean {
  return requestId === PANEL_ID && panel !== null;
}

async function openPanel($: Host, title: string, rows: number): Promise<boolean> {
  try {
    const r = await $.ui.open({ id: PANEL_ID, title, focus: true, closeOnEscape: true, holdToasts: true, rows });
    if (!r.isPlaced && screenExpected && String(r.reason ?? '').startsWith('no-surface')) return true;
    if (!r.isPlaced) {
      // No surface to draw: the panel would stay open waiting for one. Close it, and the caller uses the text.
      try { await $.ui.close({ id: PANEL_ID }); } catch { /* already closed */ }
    }
    return r.isPlaced;
  } catch {
    return false;
  }
}

/** First interactive run: asks for the language, with the suggestion selected. */
export async function openSetup($: Host, paths: ProductPaths, settings: Settings, suggested: Locale, pending: GenerateInput): Promise<boolean> {
  panel = { mode: 'setup', view: 'language', paths, settings, suggested, pending, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false }, question: null };
  const ok = await openPanel($, messagesFor(suggested)['setup.title'], 8);
  if (!ok) panel = null;
  else if (panel.pending) panel.pending = { ...panel.pending, isInteractive: true, mayAsk: false };
  return ok;
}

export async function openConfig($: Host, paths: ProductPaths, settings: Settings, suggested: Locale): Promise<boolean> {
  const hiddenCount = (await loadHidden($, paths)).hidden.length;
  const now = await $.clock.now();
  const usage = monthUsage(await loadUsage($, paths), new Date(now).toISOString().slice(0, 7));
  // D34: without reading the limit here, the way of paying comes from the last limit stored in the daily record.
  const plan = billingOf(null, await loadDays($, paths), new Date(now).toISOString().slice(0, 10)).kind === 'plan';
  panel = { mode: 'config', view: 'list', paths, settings, suggested, pending: null, hiddenCount, month: { usd: usage.costUsd, tokens: usage.inputTokens + usage.outputTokens, calls: usage.calls, plan }, question: null };
  const ok = await openPanel($, messagesFor(effectiveLocale(settings, suggested))['config.title'], 17);
  if (!ok) panel = null;
  return ok;
}

/** Before the AI analyses (D38; docs/12, section 3.1): the question with the estimate. */
export async function openQuestion($: Host, paths: ProductPaths, locale: Locale, p: { input: AnalysisInput; opener: Opener; question: Question }): Promise<boolean> {
  // A question left unanswered (panel closed with Esc) gives way to this one, with the new numbers.
  if (panel?.mode === 'question') await close($);
  panel = { mode: 'question', view: 'list', paths, settings: p.input.settings, suggested: locale, pending: null, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false }, question: p.question };
  setPendingQuestion(p);
  const ok = await openPanel($, messagesFor(locale)['question.title'], 14);
  if (!ok) { panel = null; setPendingQuestion(null); }
  return ok;
}

/** The answer: "Always yes" and "Never" are stored; "this time" changes nothing stored. */
async function answer($: Host, p: PanelState, v: string): Promise<void> {
  const M = messagesFor(p.suggested);
  const stored: AiChoice | null = v === 'always' ? 'always' : v === 'never' ? 'never' : null;
  if (stored) {
    const now = await $.clock.now();
    await store($, p, { ...p.settings, ai: { ...p.settings.ai, choice: stored, decidedAt: new Date(now).toISOString() } });
  }
  await close($);
  if (stored) await $.ui.toast(stored === 'always' ? M['question.savedAlways'] : M['question.savedNever']);
  const yes = v === 'yes' || v === 'always';
  $.clock.after(0, () => answerQuestion($, yes, v === 'never' ? 'off' : 'skipped'));
}

/** The lines of the question, in the person's language: only numbers and dates from the program. */
export function questionLines(M: ReturnType<typeof messagesFor>, locale: Locale, q: Question): string[] {
  const count = formatInt(q.estimate.conversations, locale);
  const from = formatShortDay(q.window.from, locale);
  const to = formatShortDay(q.window.to, locale);
  const period = q.cut ? fill(M['question.periodCut'], { from, to, days: q.days, count })
    : !q.custom ? fill(M['question.period30'], { count })
      : fill(M['question.periodCustom'], { from, to, count });
  // "about 80K to 120K tokens": the unit only once, after the second number.
  const tokens = { low: formatTokens(q.estimate.tokens.low, locale).replace(/(?: de)? tokens(?![\s\S])/, ''), high: formatTokens(q.estimate.tokens.high, locale) };
  const lines = [M['question.ask'], M['question.what'], period, fill(q.estimate.conversations === 0 ? M['question.estimateNothingNew'] : M['question.estimate'], tokens)];
  if (q.share) lines.push(q.share.high <= 1 ? M['question.shareSmall'] : fill(M['question.share'], { low: q.share.low, high: q.share.high }));
  if (q.estimate.conversations > 0) lines.push(M['question.firstLong']);
  return lines;
}

/** The current values, on one line, in the person's language (answer to /claudin config without a panel). */
export function currentSettingsLine(s: Settings, locale: Locale): string {
  const M = messagesFor(locale);
  return fill(M['config.current'], {
    language: LOCALE_NAMES[locale],
    open: s.openReport ? M['config.yes'] : M['config.no'],
    scope: s.defaultScope === 'project' ? M['config.scopeProject'] : M['config.scopeGlobal'],
    period: s.defaultPeriod === '7d' ? M['config.period7'] : M['config.period30'],
  });
}

async function store($: Host, p: PanelState, next: Settings): Promise<void> {
  p.settings = next;
  await saveSettings($, p.paths, next);
}

/** Initial setup: saves the language, closes the panel and builds the report the person asked for. */
async function chooseLanguage($: Host, p: PanelState, v: Locale): Promise<void> {
  const pending = p.pending;
  await store($, p, { ...p.settings, language: v });
  await close($);
  if (pending) $.clock.after(0, () => afterSetup($, pending));
}

/** /claudin config: saves the setting, returns to the list and notifies in the (maybe new) language. */
async function saveSetting($: Host, p: PanelState, next: Settings): Promise<void> {
  await store($, p, next);
  p.view = 'list';
  await $.ui.toast(messagesFor(effectiveLocale(next, p.suggested))['config.saved']);
  $.ui.invalidate('ui.render');
}

async function close($: Host): Promise<void> {
  panel = null;
  await $.ui.close({ id: PANEL_ID });
}

export function renderPanel($: EngineInterface, e: { surface?: unknown; viewport?: unknown }): RenderElement {
  const els = $.ui.resolve(e as never) as unknown as Record<string, unknown>;
  const Box = els['Box'] as never;
  const Text = els['Text'] as never;
  const Select = els['Select'] as never;
  const Button = els['Button'] as never;
  // The terminal draws the list with arrows; the app and the extension draw `Select` as a closed menu, which hides the
  // options (seen in the app on 15/12/2026). There, each option becomes a button, and the hints talk about clicking.
  const isTerminal = (e.surface ?? 'terminal') === 'terminal';
  const p = panel;
  if (!p) return h(Box, null) as RenderElement;
  const locale = p.mode === 'setup' ? p.suggested : effectiveLocale(p.settings, p.suggested);
  const M = messagesFor(locale);
  const pick = (key: string, options: { value: string; label: string }[], value: string, onSelect: (v: string) => void) =>
    isTerminal
      ? h(Select, { key, options, value, autoFocus: true, onSelect })
      : h(Box, { flexDirection: 'column', key },
          ...options.map((o) => h(Button, { key: `${key}-${o.value}`, label: o.value === value ? `✓ ${o.label}` : o.label, onPress: () => onSelect(o.value) })));
  const hint = (id: 'question.hint' | 'setup.hint' | 'config.intro') => M[isTerminal ? id : (`${id}.click` as const)];

  if (p.mode === 'question' && p.question) {
    const options = [
      { value: 'yes', label: M['question.yes'] },
      { value: 'no', label: M['question.no'] },
      { value: 'always', label: M['question.always'] },
      { value: 'never', label: M['question.never'] },
    ];
    return (h(Box, { flexDirection: 'column' },
      ...questionLines(M, locale, p.question).map((line, i) => h(Text, { key: `q${i}` }, line)),
      pick('question', options, 'yes', (v: string) => { void answer($, p, v); }),
      h(Text, { dimColor: true }, hint('question.hint')),
    )) as RenderElement;
  }

  if (p.mode === 'setup') {
    const langs = LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }));
    return (h(Box, { flexDirection: 'column' },
      h(Text, null, M['setup.question']),
      pick('language', langs, p.suggested, (v: string) => {
        if (!isLocale(v)) return;
        void chooseLanguage($, p, v);
      }),
      h(Text, { dimColor: true }, hint('setup.hint')),
    )) as RenderElement;
  }

  const s = p.settings;
  const back = { value: 'back', label: M['config.back'] };
  const save = (next: Settings) => { void saveSetting($, p, next); };
  const goBack = () => { p.view = 'list'; $.ui.invalidate('ui.render'); };
  let body: unknown;
  if (p.view === 'list') {
    const items = [
      { value: 'language', label: fill(M['config.language'], { value: LOCALE_NAMES[locale] }) },
      { value: 'openReport', label: fill(M['config.openReport'], { value: s.openReport ? M['config.yes'] : M['config.no'] }) },
      { value: 'defaultScope', label: fill(M['config.defaultScope'], { value: s.defaultScope === 'project' ? M['config.scopeProject'] : M['config.scopeGlobal'] }) },
      { value: 'defaultPeriod', label: fill(M['config.defaultPeriod'], { value: s.defaultPeriod === '7d' ? M['config.period7'] : M['config.period30'] }) },
      { value: 'ai', label: fill(M['config.ai'], { value: M[CHOICE_LABEL[s.ai.choice]] }) },
      { value: 'aiTier', label: fill(M['config.aiTier'], { value: s.ai.tier === 'balanced' ? M['config.tierBalanced'] : M['config.tierFast'] }) },
      { value: 'aiDetail', label: fill(M['config.aiDetail'], { value: detailLabel(M, s.ai.perConversation) }) },
      { value: 'aiTypes', label: M['config.aiTypes'] },
      { value: 'aiShowHidden', label: fill(M['config.aiShowHidden'], { count: p.hiddenCount }) },
      { value: 'aiDelete', label: M['config.aiDelete'] },
      { value: 'close', label: M['config.close'] },
    ];
    body = pick('setting', items, 'language', (v: string) => {
      if (v === 'close') { void close($); return; }
      if (v === 'aiShowHidden') { void showHiddenAgain($, p.paths).then(() => { p.hiddenCount = 0; void $.ui.toast(M['config.saved']); $.ui.invalidate('ui.render'); }); return; }
      if (v === 'language' || v === 'openReport' || v === 'defaultScope' || v === 'defaultPeriod' || v === 'ai' || v === 'aiTier' || v === 'aiDetail' || v === 'aiTypes' || v === 'aiDelete') { p.view = v; $.ui.invalidate('ui.render'); }
    });
    // D36: the month's usage in tokens for everyone.
    const month = fill(M['config.aiMonth'], { tokens: formatTokens(p.month.tokens, locale), calls: formatInt(p.month.calls, locale) });
    body = h(Box, { flexDirection: 'column' }, body, h(Text, { dimColor: true }, month));
  } else if (p.view === 'ai') {
    const choices = (['ask', 'always', 'never'] as const).map((c) => ({ value: c, label: M[CHOICE_LABEL[c]] }));
    body = pick('ai', [...choices, back], s.ai.choice, (v: string) => {
      if (v === 'ask' || v === 'always' || v === 'never') save({ ...s, ai: { ...s.ai, choice: v, decidedAt: new Date().toISOString() } }); else goBack();
    });
  } else if (p.view === 'aiTier') {
    body = pick('aiTier', [{ value: 'fast', label: M['config.tierFast'] }, { value: 'balanced', label: M['config.tierBalanced'] }, back], s.ai.tier, (v: string) => {
      if (v === 'fast' || v === 'balanced') save({ ...s, ai: { ...s.ai, tier: v } }); else goBack();
    });
  } else if (p.view === 'aiDetail') {
    const options = PER_CONVERSATION_OPTIONS.map((n) => ({ value: String(n), label: detailLabel(M, n) }));
    body = h(Box, { flexDirection: 'column' },
      h(Text, { dimColor: true }, M['config.aiDetailNote']),
      pick('aiDetail', [...options, back], String(s.ai.perConversation), (v: string) => {
        const n = Number(v);
        if (isPerConversation(n)) save({ ...s, ai: { ...s.ai, perConversation: n } }); else goBack();
      }));
  } else if (p.view === 'aiTypes') {
    const off = new Set<AiAnalysisId>(s.ai.disabled);
    const items = [...AI_ANALYSES.map((id) => ({ value: id, label: fill(M['config.aiType'], { name: `${id.toUpperCase()} · ${M[`ai.name.${id}`]}`, value: off.has(id) ? M['config.typeOff'] : M['config.typeOn'] }) })), back];
    body = pick('aiTypes', items, 'i1', (v: string) => {
      if (!isAiAnalysisId(v)) { goBack(); return; }
      if (off.has(v)) off.delete(v); else off.add(v);
      void store($, p, { ...s, ai: { ...s.ai, disabled: [...off].sort() } }).then(() => $.ui.invalidate('ui.render'));
    });
  } else if (p.view === 'aiDelete') {
    body = h(Box, { flexDirection: 'column' },
      h(Text, null, M['config.aiDeleteConfirm']),
      pick('aiDelete', [{ value: 'yes', label: M['config.aiDeleteYes'] }, back], 'back', (v: string) => {
        if (v !== 'yes') { goBack(); return; }
        void $.clock.now().then((now) => deleteAi($, p.paths, s, M, now)).then(async (text) => {
          p.settings = { ...s, ai: { ...s.ai, choice: 'never' } };
          p.view = 'list';
          await $.ui.toast(text);
          $.ui.invalidate('ui.render');
        });
      }));
  } else if (p.view === 'language') {
    body = pick('language', [...LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] })), back], locale, (v: string) => {
      if (isLocale(v)) save({ ...s, language: v }); else goBack();
    });
  } else if (p.view === 'openReport') {
    body = pick('openReport', [{ value: 'yes', label: M['config.yes'] }, { value: 'no', label: M['config.no'] }, back], s.openReport ? 'yes' : 'no', (v: string) => {
      if (v === 'yes' || v === 'no') save({ ...s, openReport: v === 'yes' }); else goBack();
    });
  } else if (p.view === 'defaultScope') {
    body = pick('defaultScope', [{ value: 'project', label: M['config.scopeProject'] }, { value: 'global', label: M['config.scopeGlobal'] }, back], s.defaultScope, (v: string) => {
      if (v === 'project' || v === 'global') save({ ...s, defaultScope: v }); else goBack();
    });
  } else {
    body = pick('defaultPeriod', [{ value: '7d', label: M['config.period7'] }, { value: '30d', label: M['config.period30'] }, back], s.defaultPeriod, (v: string) => {
      if (v === '7d' || v === '30d') save({ ...s, defaultPeriod: v }); else goBack();
    });
  }
  return (h(Box, { flexDirection: 'column' },
    h(Text, null, hint('config.intro')),
    body,
  )) as RenderElement;
}
