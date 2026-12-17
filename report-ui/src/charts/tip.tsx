// The value of each point on hover, on touch and on the keyboard (docs/09, section 5, rule 7). No library: the
// pointer's position picks the nearest point, so the target is the whole chart and not a 4-pixel dot.
import { useState } from 'preact/hooks';

/** Where the tip sits, as a share of the chart's width and height (0 to 100), and what it says. */
export interface TipAt { x: number; y: number; text: string }

/** The tip itself: a small box above the point, kept inside the chart near the edges, read out by screen readers. */
export function Tip(p: { at: TipAt | null }) {
  if (!p.at) return <span class="chart-tip-live sr-only" aria-live="polite" />;
  const edge = p.at.x < 12 ? 'start' : p.at.x > 88 ? 'end' : 'middle';
  return (
    <>
      <span class="chart-tip" data-edge={edge} style={{ '--x': `${p.at.x}%`, '--y': `${p.at.y}%` }} aria-hidden="true">{p.at.text}</span>
      <span class="chart-tip-live sr-only" aria-live="polite">{p.at.text}</span>
    </>
  );
}

/**
 * A chart of `n` points in a row (line, bars). `pick` turns the pointer's share of the width (0 to 1) into a point;
 * arrows move along the points; leaving or losing focus hides the tip.
 */
export interface Scrub { active: number | null; handlers: Handlers }
export type Handlers = Record<string, unknown>;

export function useScrub(n: number, pick: (fx: number) => number): Scrub {
  const [active, setActive] = useState<number | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(n - 1, i));
  const fromPointer = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (r.width <= 0 || n === 0) return;
    setActive(clamp(pick((e.clientX - r.left) / r.width)));
  };
  return {
    active,
    handlers: n === 0 ? {} : {
      tabIndex: 0,
      onPointerMove: fromPointer,
      onPointerDown: fromPointer,
      onPointerLeave: () => setActive(null),
      onFocus: () => setActive((a) => a ?? n - 1),
      onBlur: () => setActive(null),
      onKeyDown: (e: KeyboardEvent) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (e.key === 'Home') setActive(0);
        else if (e.key === 'End') setActive(n - 1);
        else if (e.key === 'Escape') setActive(null);
        else if (step !== 0) setActive((a) => clamp((a ?? n - 1) + step));
        else return;
        e.preventDefault();
      },
    },
  };
}

/** Separate cells (week grid, day squares, stacked rows): the tip follows the cell under the pointer or in focus. */
export interface CellTip { at: TipAt | null; on: (text: string) => Handlers }

export function useCellTip(): CellTip {
  const [at, setAt] = useState<TipAt | null>(null);
  const show = (e: Event, text: string) => {
    const cell = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const box = (e.currentTarget as HTMLElement).closest('.tip-host')?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    setAt({ x: (100 * (cell.left + cell.width / 2 - box.left)) / box.width, y: (100 * (cell.top - box.top)) / box.height, text });
  };
  return {
    at,
    on: (text) => ({
      onPointerEnter: (e: Event) => show(e, text),
      onPointerDown: (e: Event) => show(e, text),
      onFocus: (e: Event) => show(e, text),
      onPointerLeave: () => setAt(null),
      onBlur: () => setAt(null),
    }),
  };
}
