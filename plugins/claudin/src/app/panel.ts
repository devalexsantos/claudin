// Painéis do ClaudIn (docs/14, seções 3.3 e 3.4; docs/12, seções 3 e 8.2; docs/10, seção 5): o idioma na primeira vez,
// a pergunta sobre as análises com IA, o /claudin config e o campo da chave da licença. Nenhum texto escrito pela IA aparece aqui.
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
import { typedSecret } from '../license/state';
import { activateKey } from './license';

export const PANEL_ID = 'claudin-panel';

type ConfigView = 'list' | 'key' | 'language' | 'openReport' | 'defaultScope' | 'defaultPeriod' | 'ai' | 'aiTier' | 'aiTypes' | 'aiDelete';

interface PanelState {
  mode: 'setup' | 'config' | 'consent' | 'activate';
  view: ConfigView;
  paths: ProductPaths;
  settings: Settings;
  suggested: Locale;
  /** Setup: o comando que a pessoa pediu, para gerar o relatório depois da escolha. */
  pending: GenerateInput | null;
  /** Config: achados escondidos e o gasto do mês, lidos ao abrir. */
  hiddenCount: number;
  /** Ativação: o que o fornecedor respondeu na última tentativa que não deu certo, mostrado acima do campo. */
  error?: string;
  /** Ativação: o idioma foi perguntado antes da chave (o texto da chave começa com "Agora"). */
  askedLanguage?: boolean;
  /** `plan`: a pessoa tem plano (D34) e o gasto do mês aparece em tokens. */
  month: { usd: number | null; tokens: number; calls: number; plan: boolean };
}

let panel: PanelState | null = null;

/**
 * Há alguém olhando (o comando veio de uma pessoa). Então "nenhuma tela ligada" no `ui.open` quer dizer "ainda não":
 * o app se liga logo depois e desenha o painel que ficou aberto. Sem ninguém olhando (`-p`), o painel é fechado.
 */
let screenExpected = false;
export function expectScreen(value: boolean): void {
  screenExpected = value;
}

/** A chave digitada no painel: só na memória, até o Enter. O campo mostra `*` (Marco 0, Q34). */
let secret = '';

export function isClaudinPanel(requestId: unknown): boolean {
  return requestId === PANEL_ID && panel !== null;
}

async function openPanel($: Host, title: string, rows: number): Promise<boolean> {
  try {
    const r = await $.ui.open({ id: PANEL_ID, title, focus: true, closeOnEscape: true, holdToasts: true, rows });
    if (!r.isPlaced && screenExpected && String(r.reason ?? '').startsWith('no-surface')) return true;
    if (!r.isPlaced) {
      // Sem tela que desenhe: o painel ficaria aberto à espera de uma. Fecha, e quem chamou usa o texto.
      try { await $.ui.close({ id: PANEL_ID }); } catch { /* já fechado */ }
    }
    return r.isPlaced;
  } catch {
    return false;
  }
}

/** Primeira execução interativa: pergunta o idioma, com a sugestão marcada. */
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
  // D34: sem ler o limite aqui, a forma de pagar vem do último limite guardado no registro diário.
  const plan = billingOf(null, await loadDays($, paths), new Date(now).toISOString().slice(0, 10)).kind === 'plan';
  panel = { mode: 'config', view: 'list', paths, settings, suggested, pending: null, hiddenCount, month: { usd: usage.costUsd, tokens: usage.inputTokens + usage.outputTokens, calls: usage.calls, plan } };
  const ok = await openPanel($, messagesFor(effectiveLocale(settings, suggested))['config.title'], 16);
  if (!ok) panel = null;
  return ok;
}

/**
 * Painel da chave (docs/10, seção 5): a chave colada no campo não passa pela conversa.
 * `askLanguage`: primeiro uso sem licença (D37), o idioma vem antes da chave. `pending`: o relatório pedido, gerado logo depois da ativação.
 */
export async function openActivate($: Host, paths: ProductPaths, settings: Settings, suggested: Locale, pending: GenerateInput | null, askLanguage: boolean): Promise<boolean> {
  secret = '';
  panel = { mode: 'activate', view: askLanguage ? 'language' : 'key', paths, settings, suggested, pending, askedLanguage: askLanguage, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false } };
  const M = messagesFor(askLanguage ? suggested : effectiveLocale(settings, suggested));
  const ok = await openPanel($, M[askLanguage ? 'welcome.title' : 'license.pane.title'], 10);
  if (!ok) panel = null;
  else if (panel.pending) panel.pending = { ...panel.pending, isInteractive: true, mayAsk: false };
  return ok;
}

/**
 * Enter no campo da chave: a chave sai da memória antes de qualquer resposta. Ativou: fecha, avisa e, no primeiro uso,
 * gera o relatório pedido. Não ativou: o painel continua aberto com o motivo acima do campo, para tentar de novo.
 */
async function submitKey($: Host, p: PanelState): Promise<void> {
  const key = secret;
  secret = '';
  const M = messagesFor(effectiveLocale(p.settings, p.suggested));
  let r: { text: string; isActive: boolean };
  try {
    r = await activateKey($, p.paths, M, key, await $.clock.now());
  } catch {
    r = { text: M['license.offline'], isActive: false };
  }
  if (!r.isActive) {
    p.error = r.text;
    $.ui.invalidate('ui.render');
    return;
  }
  const pending = p.pending;
  await close($);
  await $.ui.toast(r.text);
  if (pending) $.clock.after(0, () => afterSetup($, pending));
}

/** Depois do relatório, na primeira vez: posso usar o seu Claude? (docs/12, seção 3). */
export async function openConsent($: Host, paths: ProductPaths, locale: Locale, input: AnalysisInput): Promise<boolean> {
  panel = { mode: 'consent', view: 'list', paths, settings: input.settings, suggested: locale, pending: null, hiddenCount: 0, month: { usd: 0, tokens: 0, calls: 0, plan: false } };
  setAwaitingConsent(input);
  const ok = await openPanel($, messagesFor(locale)['consent.title'], 12);
  if (!ok) { panel = null; setAwaitingConsent(null); }
  return ok;
}

/** Resposta do painel de consentimento. "Sim" começa as análises; "Agora não" não pergunta mais. */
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
  secret = '';
  await $.ui.close({ id: PANEL_ID });
}

export function renderPanel($: EngineInterface, e: { surface?: unknown; viewport?: unknown }): RenderElement {
  const els = $.ui.resolve(e as never) as unknown as Record<string, unknown>;
  const Box = els['Box'] as never;
  const Text = els['Text'] as never;
  const Select = els['Select'] as never;
  const Button = els['Button'] as never;
  // O terminal desenha a lista com setas; o app e a extensão desenham `Select` como um menu fechado, que esconde as
  // opções (visto no app em 15/12/2026). Lá, cada opção vira um botão, e as dicas falam de clique.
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
  const hint = (id: 'consent.hint' | 'welcome.languageHint' | 'setup.hint' | 'config.intro') => M[isTerminal ? id : (`${id}.click` as const)];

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

  if (p.mode === 'activate') {
    if (p.view === 'language') {
      const langs = LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }));
      return (h(Box, { flexDirection: 'column' },
        h(Text, null, M['welcome.intro']),
        h(Text, null, M['setup.question']),
        pick('language', langs, p.suggested, (v: string) => {
          if (!isLocale(v)) return;
          void store($, p, { ...p.settings, language: v }).then(() => { p.view = 'key'; $.ui.invalidate('ui.render'); });
        }),
        h(Text, { dimColor: true }, hint('welcome.languageHint')),
      )) as RenderElement;
    }
    const Input = els['Input'] as never | undefined;
    const field = Input
      ? h(Input, {
          key: 'license-key', label: M['license.pane.label'], placeholder: M['license.pane.placeholder'], submitLabel: M['license.pane.submit'], autoFocus: true,
          value: '*'.repeat(secret.length),
          onInput: (v: string) => { secret = typedSecret(secret, v); $.ui.invalidate('ui.render'); },
          onSubmit: (v: string) => { secret = typedSecret(secret, v); void submitKey($, p); },
        })
      : h(Text, null, M['license.pane.noField']);
    return (h(Box, { flexDirection: 'column' },
      h(Text, null, M[p.pending ? (p.askedLanguage ? 'welcome.keyIntro' : 'welcome.keyIntroDirect') : 'license.pane.intro']),
      ...(p.error ? [h(Text, { color: 'warning' }, p.error)] : []),
      field,
      h(Text, { dimColor: true }, M['license.pane.hint']),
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
    // D36: o uso do mês em tokens para todos.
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
