// Componentes de base (docs/09, seções 2 e 9.4): Block, Details, CopyButton, EmptyState, Banner.
// Nenhum texto fixo aqui: quem chama passa o texto do catálogo.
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

/** Copia o texto; troca para "copiado" por 2 segundos (docs/09, seção 7). */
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

/** Página aberta do disco pode não ter a área de transferência moderna: cópia pela seleção. */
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

/** Trecho para colar no Claude, com o botão de copiar ao lado. */
export function Paste(p: { text: string }) {
  return <div class="copy-row"><code class="paste">{p.text}</code><CopyButton text={p.text} /></div>;
}

export function EmptyState(p: { children: ComponentChildren }) {
  return <p class="empty">{p.children}</p>;
}

export function Banner(p: { kind?: 'info' | 'warn'; children: ComponentChildren }) {
  return <div class="banner" data-kind={p.kind ?? 'info'} role="status"><Icon name={p.kind === 'warn' ? 'warn' : 'info'} /><div>{p.children}</div></div>;
}
