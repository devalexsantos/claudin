// Painéis do ClaudIn (docs/14, seções 3.3 e 3.4): o idioma na primeira vez e o /claudin config.
// Lista com setas e Enter (`Select` com `autoFocus`), o desenho conferido pelo dono no Marco 0.
// Nada do que se escolhe aqui vai para a conversa.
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

export const PANEL_ID = 'claudin-panel';

type ConfigView = 'list' | 'language' | 'openReport' | 'defaultScope' | 'defaultPeriod';

interface PanelState {
  mode: 'setup' | 'config';
  view: ConfigView;
  paths: ProductPaths;
  settings: Settings;
  suggested: Locale;
  /** Setup: o comando que a pessoa pediu, para gerar o relatório depois da escolha. */
  pending: GenerateInput | null;
}

let panel: PanelState | null = null;

export function isClaudinPanel(requestId: unknown): boolean {
  return requestId === PANEL_ID && panel !== null;
}

async function openPanel($: Host, title: string, rows: number): Promise<boolean> {
  try {
    const r = await $.ui.open({ id: PANEL_ID, title, focus: true, closeOnEscape: true, holdToasts: true, rows });
    return r.isPlaced;
  } catch {
    return false;
  }
}

/** Primeira execução interativa: pergunta o idioma, com a sugestão marcada. */
export async function openSetup($: Host, paths: ProductPaths, settings: Settings, suggested: Locale, pending: GenerateInput): Promise<boolean> {
  panel = { mode: 'setup', view: 'language', paths, settings, suggested, pending };
  const ok = await openPanel($, messagesFor(suggested)['setup.title'], 8);
  if (!ok) panel = null;
  return ok;
}

export async function openConfig($: Host, paths: ProductPaths, settings: Settings, suggested: Locale): Promise<boolean> {
  panel = { mode: 'config', view: 'list', paths, settings, suggested, pending: null };
  const ok = await openPanel($, messagesFor(effectiveLocale(settings, suggested))['config.title'], 10);
  if (!ok) panel = null;
  return ok;
}

/** Os valores atuais, em uma linha, no idioma da pessoa (resposta de /claudin config sem painel). */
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

/** Configuração inicial: grava o idioma, fecha o painel e gera o relatório que a pessoa pediu. */
async function chooseLanguage($: Host, p: PanelState, v: Locale): Promise<void> {
  const pending = p.pending;
  await store($, p, { ...p.settings, language: v });
  await close($);
  if (pending) $.clock.after(0, () => afterSetup($, pending));
}

/** /claudin config: grava o ajuste, volta à lista e avisa no idioma (talvez novo). */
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
  const p = panel;
  if (!p) return h(Box, null) as RenderElement;
  const locale = p.mode === 'setup' ? p.suggested : effectiveLocale(p.settings, p.suggested);
  const M = messagesFor(locale);
  const pick = (key: string, options: { value: string; label: string }[], value: string, onSelect: (v: string) => void) =>
    h(Select, { key, options, value, autoFocus: true, onSelect });

  if (p.mode === 'setup') {
    const langs = LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }));
    return (h(Box, { flexDirection: 'column' },
      h(Text, null, M['setup.question']),
      pick('language', langs, p.suggested, (v: string) => {
        if (!isLocale(v)) return;
        void chooseLanguage($, p, v);
      }),
      h(Text, { dimColor: true }, M['setup.hint']),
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
      { value: 'close', label: M['config.close'] },
    ];
    body = pick('setting', items, 'language', (v: string) => {
      if (v === 'close') { void close($); return; }
      if (v === 'language' || v === 'openReport' || v === 'defaultScope' || v === 'defaultPeriod') { p.view = v; $.ui.invalidate('ui.render'); }
    });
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
    h(Text, null, M['config.intro']),
    body,
  )) as RenderElement;
}
