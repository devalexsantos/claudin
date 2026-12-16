// Base components (docs/09, sections 2 and 9.4): Block, Details, CopyButton, EmptyState, Banner.
// No fixed text here: the caller passes the catalog text.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';
import { useTexts } from '../context';

export function Block(p: { id?: string; title: string; lead?: string | undefined; aside?: ComponentChildren; children?: ComponentChildren }) {
  return (
    <section class="block" id={p.id} aria-labelledby={p.id ? `${p.id}-t` : undefined}>
      <div class="block-head"><h2 id={p.id ? `${p.id}-t` : undefined}>{p.title}</h2>{p.aside}</div>
      {p.lead ? <p class="block-lead">{p.lead}</p> : null}
      {p.children}
    </section>
  );
}

export function Details(p: { summary?: string; children: ComponentChildren }) {
  const T = useTexts();
  return (
    <details class="details">
      <summary>{p.summary ?? T.M['ui.details']}</summary>
      <div class="details-body">{p.children}</div>
    </details>
  );
}

/** Copies the text; switches to "copied" for 2 seconds (docs/09, section 7). */
export function CopyButton(p: { text: string; label?: string; primary?: boolean }) {
  const T = useTexts();
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);
  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(p.text);
      ok = true;
    } catch {
      ok = legacyCopy(p.text);
    }
    if (!ok) return;
    setDone(true);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" class={p.primary ? 'btn primary' : 'btn'} data-done={done ? 'true' : 'false'} onClick={copy} aria-live="polite">
      <Icon name={done ? 'check' : 'copy'} />{done ? T.M['ui.copied'] : p.label ?? T.M['ui.copy']}
    </button>
  );
}

/** A page opened from disk may lack the modern clipboard: copy through the selection. */
function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.className = 'sr-only';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

/** Snippet to paste into Claude, with the copy button beside it. */
export function Paste(p: { text: string }) {
  return <div class="copy-row"><code class="paste">{p.text}</code><CopyButton text={p.text} /></div>;
}

export function EmptyState(p: { children: ComponentChildren }) {
  return <p class="empty">{p.children}</p>;
}

export function Banner(p: { kind?: 'info' | 'warn'; children: ComponentChildren }) {
  return <div class="banner" data-kind={p.kind ?? 'info'} role="status"><Icon name={p.kind === 'warn' ? 'warn' : 'info'} /><div>{p.children}</div></div>;
}
