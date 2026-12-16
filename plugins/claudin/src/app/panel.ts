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
import type { AnalysisInput } from './analyze';
import { setAwaitingConsent, startAfterConsent } from './analyze';
import { deleteAi, showHiddenAgain } from './ai-commands';
import { loadHidden, loadUsage } from '../io/ai-files';
import { monthUsage } from '../ai/usage';
import type { AiAnalysisId } from '../ai/types';
import { AI_ANALYSES, isAiAnalysisId } from '../ai/types';
import { formatInt, formatTokens, formatUsd } from '../util/format';
import { loadDays } from '../io/days-files';
import { billingOf } from '../metrics/billing';

export const PANEL_ID = 'claudin-panel';

type ConfigView = 'list' | 'language' | 'openReport' | 'defaultScope' | 'defaultPeriod' | 'ai' | 'aiTier' | 'aiTypes' | 'aiDelete';

interface PanelState {
  mode: 'setup' | 'config' | 'consent';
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
  panel = { mode: 'setup', view: 'language', paths, settings, suggested, pending, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false } };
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
  panel = { mode: 'config', view: 'list', paths, settings, suggested, pending: null, hiddenCount, month: { usd: usage.costUsd, tokens: usage.inputTokens + usage.outputTokens, calls: usage.calls, plan } };
  const ok = await openPanel($, messagesFor(effectiveLocale(settings, suggested))['config.title'], 16);
  if (!ok) panel = null;
  return ok;
}

/** After the report, the first time: may I use your Claude? (docs/12, section 3). */
export async function openConsent($: Host, paths: ProductPaths, locale: Locale, input: AnalysisInput): Promise<boolean> {
  panel = { mode: 'consent', view: 'list', paths, settings: input.settings, suggested: locale, pending: null, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false } };
  setAwaitingConsent(input);
  const ok = await openPanel($, messagesFor(locale)['consent.title'], 12);
  if (!ok) { panel = null; setAwaitingConsent(null); }
  return ok;
}

/** Answer from the consent panel. "Yes" starts the analyses; "Not now" does not ask again. */
async function answerConsent($: Host, p: PanelState, yes: boolean): Promise<void> {
  const now = await $.clock.now();
  const next: Settings = { ...p.settings, ai: { ...p.settings.ai, consent: yes ? 'granted' : 'declined', decidedAt: new Date(now).toISOString() } };
  await store($, p, next);
  const M = messagesFor(p.suggested);
  await close($);
  await $.ui.toast(yes ? M['consent.saidYes'] : M['consent.saidNo']);
  if (yes) $.clock.after(0, () => startAfterConsent($, next));
  else setAwaitingConsent(null);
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
  const hint = (id: 'consent.hint' | 'setup.hint' | 'config.intro') => M[isTerminal ? id : (`${id}.click` as const)];

  if (p.mode === 'consent') {
    return (h(Box, { flexDirection: 'column' },
      h(Text, null, M['consent.question']),
      h(Text, null, M['consent.point1']),
      h(Text, null, M['consent.point2']),
      h(Text, null, M['consent.point3']),
      pick('consent', [{ value: 'yes', label: M['consent.yes'] }, { value: 'no', label: M['consent.no'] }], 'yes', (v: string) => {
        void answerConsent($, p, v === 'yes');
      }),
      h(Text, { dimColor: true }, hint('consent.hint')),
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
      { value: 'ai', label: fill(M['config.ai'], { value: s.ai.consent === 'granted' ? M['config.aiOn'] : M['config.aiOff'] }) },
      { value: 'aiTier', label: fill(M['config.aiTier'], { value: s.ai.tier === 'balanced' ? M['config.tierBalanced'] : M['config.tierFast'] }) },
      { value: 'aiTypes', label: M['config.aiTypes'] },
      { value: 'aiShowHidden', label: fill(M['config.aiShowHidden'], { count: p.hiddenCount }) },
      { value: 'aiDelete', label: M['config.aiDelete'] },
      { value: 'close', label: M['config.close'] },
    ];
    body = pick('setting', items, 'language', (v: string) => {
      if (v === 'close') { void close($); return; }
      if (v === 'aiShowHidden') { void showHiddenAgain($, p.paths).then(() => { p.hiddenCount = 0; void $.ui.toast(M['config.saved']); $.ui.invalidate('ui.render'); }); return; }
      if (v === 'language' || v === 'openReport' || v === 'defaultScope' || v === 'defaultPeriod' || v === 'ai' || v === 'aiTier' || v === 'aiTypes' || v === 'aiDelete') { p.view = v; $.ui.invalidate('ui.render'); }
    });
    // D36: the month's usage in tokens for everyone.
    const month = fill(M['config.aiMonth'], { tokens: formatTokens(p.month.tokens, locale), calls: formatInt(p.month.calls, locale) });
    body = h(Box, { flexDirection: 'column' }, body, h(Text, { dimColor: true }, month));
  } else if (p.view === 'ai') {
    body = pick('ai', [{ value: 'on', label: M['config.aiOn'] }, { value: 'off', label: M['config.aiOff'] }, back], s.ai.consent === 'granted' ? 'on' : 'off', (v: string) => {
      if (v === 'on' || v === 'off') save({ ...s, ai: { ...s.ai, consent: v === 'on' ? 'granted' : 'declined', decidedAt: new Date().toISOString() } }); else goBack();
    });
  } else if (p.view === 'aiTier') {
    body = pick('aiTier', [{ value: 'fast', label: M['config.tierFast'] }, { value: 'balanced', label: M['config.tierBalanced'] }, back], s.ai.tier, (v: string) => {
      if (v === 'fast' || v === 'balanced') save({ ...s, ai: { ...s.ai, tier: v } }); else goBack();
    });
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
          p.settings = { ...s, ai: { ...s.ai, consent: 'declined' } };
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
