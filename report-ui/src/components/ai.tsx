// AI analysis blocks (docs/09, section 4.11). All text that came from `bundle.ai` appears only inside AiBlock,
// with the badge. A number inside the block comes from the program. No AiBlock shows a rating.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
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

export function AiBlock(p: { id: string; title: string; period?: string | null; analysis: string; running: boolean; stalled: boolean; children?: ComponentChildren; footer?: ComponentChildren }) {
  const T = useTexts();
  const off = `/claudin ai off ${p.analysis.toUpperCase()}`;
  return (
    <section class="ai-block" id={p.id} aria-labelledby={`${p.id}-t`} data-ai="true">
      <div class="block-head">
        <h2 id={`${p.id}-t`}>{p.title}{p.period ? <span class="muted small"> · {p.period}</span> : null}</h2>
        <AiBadge />
      </div>
      {p.running ? (
        p.stalled ? <p class="muted">{T.M['ui.ai.stalled']}</p> : <div aria-busy="true"><p class="muted">{T.M['ai.running']}</p><div class="skeleton" aria-hidden="true"><span /><span /><span /></div></div>
      ) : p.children}
      {p.footer}
      <div class="copy-row"><span class="muted small">{T.M['ai.type-off']}</span><CopyButton text={off} label={off} /></div>
    </section>
  );
}

/** Overall state of the analyses: a single banner (docs/09, section 4.11). Nothing when ready, in progress or not asked. */
export function aiStateLine(b: ReportBundle): MessageId | null {
  const s = b.ai.state;
  if (b.anonymous) return null;
  if (b.ai.consent !== 'granted') return b.ai.consent === 'declined' ? 'ai.off' : null;
  return s === 'off' ? 'ai.off' : s === 'limit' ? 'ai.limit' : s === 'blocked' ? 'ai.blocked' : s === 'failed' ? 'ai.failed' : s === 'partial' ? 'ai.partial' : null;
}

const RELOAD_EVERY_MS = 5000;
const MAX_RELOADS = 36;
/** What counts as the person using the page. `scroll` is left out: the page itself scrolls on mount. */
const USE_EVENTS = ['wheel', 'touchmove', 'pointerdown', 'keydown', 'hashchange'] as const;

/**
 * Reload only when `ai.state` is `running` (docs/09, section 4.11): every 5 s, for up to 3 minutes, and only while
 * the person has not used the page. The first scroll, tap, key or change of section stops it for good (`paused`):
 * the page offers "update now" instead, so it never blinks under someone who is reading.
 */
export function useAutoReload(running: boolean): { stalled: boolean; paused: boolean } {
  const n = reloadCount();
  const [stalled] = useState(running && n >= MAX_RELOADS);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!running || paused || n >= MAX_RELOADS) return;
    let leaving = false;
    const stop = () => { if (!leaving) setPaused(true); };
    for (const e of USE_EVENTS) addEventListener(e, stop, { passive: true });
    const id = window.setTimeout(() => {
      leaving = true;
      const [path = '', query = ''] = location.hash.replace(/^#/, '').split('?');
      const q = new URLSearchParams(query);
      q.set('r', String(n + 1));
      location.hash = `${path}?${q.toString()}`;
      location.reload();
    }, RELOAD_EVERY_MS);
    return () => {
      clearTimeout(id);
      for (const e of USE_EVENTS) removeEventListener(e, stop);
    };
  }, [running, paused, n]);
  return { stalled, paused };
}

/** Shown once the automatic reload stopped because the person is using the page. */
export function AiPausedBar() {
  const T = useTexts();
  return (
    <div class="banner ai-paused" data-kind="info" role="status">
      <Icon name="spark" />
      <div>{T.M['ui.ai.paused']} <button type="button" class="link-btn" onClick={() => location.reload()}>{T.M['ui.ai.reloadNow']}</button></div>
    </div>
  );
}

function reloadCount(): number {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const n = Number(q.get('r'));
  return Number.isInteger(n) && n > 0 ? n : 0;
}
