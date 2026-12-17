// AI analysis blocks (docs/09, section 4.11). All text that came from `bundle.ai` appears only inside AiBlock,
// with the badge. A number inside the block comes from the program. No AiBlock shows a rating.
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Icon } from './Icon';
import { CopyButton } from './basics';
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { ReportBundle } from '../data';

export function AiBadge() {
  const T = useTexts();
  return (
    <span class="ai-badge" tabIndex={0} aria-describedby="ai-tip">
      <Icon name="spark" />{T.M['ai.badge']}
      <span class="tip" role="tooltip" id="ai-tip">{T.M['ai.badge-tip']}</span>
    </span>
  );
}

export function AiBlock(p: { id: string; title: string; period?: string | null; analysis: string; note?: MessageId | null; window?: { from: string; to: string } | null; children?: ComponentChildren; footer?: ComponentChildren }) {
  const T = useTexts();
  const off = `/claudin ai off ${p.analysis.toUpperCase()}`;
  return (
    <section class="ai-block" id={p.id} aria-labelledby={`${p.id}-t`} data-ai="true">
      <div class="block-head">
        <h2 id={`${p.id}-t`}>{p.title}{p.period ? <span class="muted small"> · {p.period}</span> : null}</h2>
        <AiBadge />
      </div>
      {p.note ? <p class="muted">{T.M[p.note]}</p> : p.children}
      {p.note ? null : p.footer}
      {!p.note && p.window ? <p class="muted small">{T.t('ai.windowRead', { from: T.shortDay(p.window.from), to: T.shortDay(p.window.to) })}</p> : null}
      {p.note ? null : <div class="copy-row"><span class="muted small">{T.M['ai.type-off']}</span><CopyButton text={off} label={off} /></div>}
    </section>
  );
}

/** Why an AI block is empty (D38): "No, this time" or "Never". Null when the analyses ran or were not asked. */
export function aiNote(b: ReportBundle): MessageId | null {
  if (b.anonymous) return null;
  if (b.ai.state === 'skipped') return 'ai.note.skipped';
  return b.ai.consent === 'declined' ? 'ai.note.off' : null;
}

/** Overall state of the analyses: a single banner (docs/09, section 4.11). Nothing when ready, skipped, off or not asked. */
export function aiStateLine(b: ReportBundle): MessageId | null {
  const s = b.ai.state;
  if (b.anonymous || b.ai.consent !== 'granted') return null;
  return s === 'limit' ? 'ai.limit' : s === 'blocked' ? 'ai.blocked' : s === 'failed' ? 'ai.failed' : s === 'partial' ? 'ai.partial' : null;
}

/** The loading page reloads itself to show the progress the plugin writes after each batch. */
const LOADING_RELOAD_MS = 4000;
/** Two minutes with no new write: the reading stopped (Claude Code was probably closed). */
export const LOADING_STALL_MS = 120_000;

/**
 * The page while the AI reads (D38; docs/12, section 3.1.5). No total time limit: it compares the time of the
 * plugin's last write with the computer's clock, with no network, and stops reloading after 2 minutes without one.
 */
export function LoadingPage({ b }: { b: ReportBundle }) {
  const T = useTexts();
  const p = b.ai.progress;
  const stopped = p !== null && Date.now() - Date.parse(p.updatedAt) > LOADING_STALL_MS;
  useEffect(() => {
    if (!p || stopped) return;
    const id = window.setTimeout(() => location.reload(), LOADING_RELOAD_MS);
    return () => clearTimeout(id);
  }, [stopped]);
  if (!p) return null;
  const status = p.done < p.total ? T.t('ui.loading.reading', { done: p.done, total: p.total }) : T.M['ui.loading.writing'];
  const w = b.ai.window;
  return (
    <main class="loading" id="main" aria-busy={!stopped}>
      <div class="brand"><span class="brand-word">{BRAND[0]}<span class="brand-in">{BRAND[1]}</span><span class="brand-spark" aria-hidden="true">✦</span></span></div>
      {stopped ? null : <div class="spinner" aria-hidden="true" />}
      <h1>{T.M['ui.loading.title']}</h1>
      {stopped
        ? <p role="status">{T.M['ui.loading.stopped']}</p>
        : <>
            <p role="status">{status}</p>
            <p class="muted small">{T.M['ui.loading.keepOpen']}</p>
          </>}
      {w ? <p class="muted small">{T.t('ui.loading.window', { from: T.shortDay(w.from), to: T.shortDay(w.to) })}</p> : null}
    </main>
  );
}

/** The product name in two parts: "Claud" and the orange "In" (the screen-text test allows only the whole name). */
export const BRAND = ['Claud', 'In'] as const;
