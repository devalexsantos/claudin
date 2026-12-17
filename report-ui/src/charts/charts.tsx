import type { ComponentChildren } from 'preact';
import { useTexts } from '../context';
import { Tip, useCellTip, useScrub } from './tip';
// Charts (docs/09, section 5), no library. SVG and CSS; each has an accessible name equal to the title sentence and an
// equivalent table for screen readers and printing. Quantity uses shades of a single color; ratings never appear here.

export interface Point { label: string; value: number; shown: string }

const tipText = (x: Point) => `${x.label}: ${x.shown}`;

/** The area that shows the tip: the whole chart, focusable, with how to use the arrows for keyboard and screen readers. */
function ScrubArea(p: { title: string; handlers: Record<string, unknown>; class?: string | undefined; children: ComponentChildren }) {
  const T = useTexts();
  return <div class={`tip-host chart-scrub${p.class ? ` ${p.class}` : ''}`} role="group" aria-label={`${p.title}. ${T.M['ui.chart.arrows']}`} {...p.handlers}>{p.children}</div>;
}

/** Equivalent table, off screen. */
function ChartTable(p: { caption: string; head: [string, string]; rows: Point[] }) {
  return (
    <table class="chart-table sr-only">
      <caption>{p.caption}</caption>
      <thead><tr><th scope="col">{p.head[0]}</th><th scope="col">{p.head[1]}</th></tr></thead>
      <tbody>{p.rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td class="n">{r.shown}</td></tr>)}</tbody>
    </table>
  );
}

/** Mini chart without axes, inside a card. */
export function Spark(p: { title: string; head: [string, string]; points: Point[] }) {
  const w = 220, h = 44, pad = 3;
  const max = Math.max(1, ...p.points.map((x) => x.value));
  const n = p.points.length;
  const xy = p.points.map((x, i) => [n <= 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (n - 1), h - pad - (x.value / max) * (h - 2 * pad)] as const);
  const line = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = xy.length > 0 ? `${line} L${xy[xy.length - 1]![0].toFixed(1)},${h} L${xy[0]![0].toFixed(1)},${h} Z` : '';
  const s = useScrub(n, (fx) => Math.round(fx * (n - 1)));
  const on = s.active !== null ? xy[s.active] : undefined;
  return (
    <figure class="spark" aria-label={p.title}>
      <ScrubArea title={p.title} handlers={s.handlers}>
        <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title} preserveAspectRatio="none">
          <path class="spark-area" d={area} />
          <path class="spark-line" d={line} pathLength={1} />
          {on ? <line class="scrub-line" x1={on[0]} x2={on[0]} y1={0} y2={h} vector-effect="non-scaling-stroke" /> : null}
        </svg>
        <Tip at={on && s.active !== null ? { x: (100 * on[0]) / w, y: (100 * on[1]) / h, text: tipText(p.points[s.active]!) } : null} />
      </ScrubArea>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Bars per day: today and the days without usage are visible; value written on the tallest bar. Axis starts at zero. */
export function DayBars(p: { title: string; head: [string, string]; points: Point[]; todayLabel?: string | null; neutral?: boolean }) {
  const n = Math.max(1, p.points.length);
  const w = 640, h = 160, top = 22, bottom = 24, gap = n > 20 ? 3 : 8;
  const bw = (w - gap * (n - 1)) / n;
  const max = Math.max(1, ...p.points.map((x) => x.value));
  const peak = p.points.reduce((a, x, i) => (x.value > (p.points[a]?.value ?? -1) ? i : a), 0);
  const every = n > 14 ? Math.ceil(n / 7) : 1;
  const bar = (i: number) => { const v = p.points[i]?.value ?? 0; return v > 0 ? Math.max(3, (v / max) * (h - top - bottom)) : 3; };
  const s = useScrub(p.points.length, (fx) => Math.floor(fx * p.points.length));
  return (
    <figure aria-label={p.title}>
      <ScrubArea title={p.title} handlers={s.handlers} class={s.active !== null ? 'scrubbing' : undefined}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title}>
        {p.points.map((x, i) => {
          const bh = bar(i);
          const xx = i * (bw + gap);
          const cls = (x.value <= 0 ? 'bar zero' : p.neutral ? 'bar neutral' : x.label === p.todayLabel ? 'bar today' : 'bar') + (i === s.active ? ' on' : '');
          return (
            <g key={x.label}>
              <rect class={cls} x={xx} y={h - bottom - bh} width={bw} height={bh} rx={Math.min(4, bw / 2)} style={{ animationDelay: `${Math.min(i * 25, 300)}ms` }} />
              {i === peak && x.value > 0 ? <text x={xx + bw / 2} y={h - bottom - bh - 6} text-anchor="middle">{x.shown}</text> : null}
              {i % every === 0 || i === n - 1 ? <text x={xx + bw / 2} y={h - 6} text-anchor="middle">{x.label}</text> : null}
            </g>
          );
        })}
      </svg>
      <Tip at={s.active !== null ? { x: (100 * (s.active * (bw + gap) + bw / 2)) / w, y: (100 * (h - bottom - bar(s.active))) / h, text: tipText(p.points[s.active]!) } : null} />
      </ScrubArea>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Sorted horizontal bars: label on the left, value on the right. In boxes, so the text does not shrink on phones. */
export function HBars(p: { title: string; head: [string, string]; points: Point[] }) {
  const max = Math.max(1, ...p.points.map((x) => x.value));
  return (
    <figure aria-label={p.title}>
      <div class="hbars" role="img" aria-label={p.title}>
        {p.points.map((x, i) => (
          <div key={x.label} class="hbars-row" title={`${x.label}: ${x.shown}`}>
            <span class="hbars-label">{x.label}</span>
            <span class="hbars-track"><span style={{ '--w': `${Math.max(1, (100 * Math.max(0, x.value)) / max)}%`, animationDelay: `${i * 40}ms` }} /></span>
            <span class="hbars-value num">{x.shown}</span>
          </div>
        ))}
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

const SPLIT_COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)', 'var(--data-4)'];

/** One 100% bar split into slices, with name and value written right below. */
export function SplitBar(p: { title: string; head: [string, string]; parts: Point[] }) {
  const total = p.parts.reduce((a, x) => a + Math.max(0, x.value), 0) || 1;
  return (
    <figure aria-label={p.title}>
      <div class="split" role="img" aria-label={p.title}>
        {p.parts.map((x, i) => <span key={x.label} style={{ '--w': `${(100 * Math.max(0, x.value)) / total}%`, '--c': SPLIT_COLORS[i % SPLIT_COLORS.length] }} />)}
      </div>
      <ul class="split-legend" aria-hidden="true">
        {p.parts.map((x, i) => <li key={x.label} style={{ '--c': SPLIT_COLORS[i % SPLIT_COLORS.length] }}><i />{x.label} <b class="num">{x.shown}</b></li>)}
      </ul>
      <ChartTable caption={p.title} head={p.head} rows={p.parts} />
    </figure>
  );
}

/** Limit bar with the projection mark. Color only reinforces the text that comes with it. */
export function Progress(p: { title: string; usedPct: number; projectedPct: number | null; level: 'normal' | 'yellow' | 'red'; left: ComponentChildren; right: ComponentChildren }) {
  const used = Math.max(0, Math.min(100, p.usedPct));
  const mark = p.projectedPct === null ? null : Math.max(0, Math.min(100, p.projectedPct));
  return (
    <div>
      <div class="progress" role="meter" aria-label={p.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.usedPct)} data-level={p.level}>
        <span class="fill" style={{ '--w': `${used}%` }} />
        {mark !== null && mark > used ? <span class="mark" style={{ '--m': `calc(${mark}% - 1px)` }} /> : null}
      </div>
      <div class="progress-labels"><span>{p.left}</span><span>{p.right}</span></div>
    </div>
  );
}

export interface GridCell { row: number; col: number; value: number; shown: string; label: string }

/**
 * Intensity grid (7 days by 4 parts of the day). Shades of a single color, in five steps; the value appears on hover
 * and on keyboard focus. Empty cells use the background shade.
 */
export function WeekGrid(p: { title: string; head: [string, string]; rows: string[]; cols: string[]; cells: GridCell[] }) {
  const max = Math.max(0, ...p.cells.map((c) => c.value));
  const at = new Map(p.cells.map((c) => [`${c.row}:${c.col}`, c]));
  const level = (v: number) => (v <= 0 || max <= 0 ? 0 : Math.min(4, 1 + Math.floor((3.999 * v) / max)));
  const t = useCellTip();
  return (
    <figure aria-label={p.title}>
      <div class="tip-host">
      <div class="week-grid" style={{ '--cols': String(p.cols.length) }}>
        <span aria-hidden="true" />
        {p.cols.map((c) => <span key={c} class="wg-col" aria-hidden="true">{c}</span>)}
        {p.rows.map((r, ri) => (
          <>
            <span key={`r${ri}`} class="wg-row" aria-hidden="true">{r}</span>
            {p.cols.map((_, ci) => {
              const c = at.get(`${ri}:${ci}`);
              return c && c.value > 0
                ? <span key={`${ri}:${ci}`} class="wg-cell" data-level={level(c.value)} tabIndex={0} role="img" aria-label={c.label} {...t.on(c.label)} />
                : <span key={`${ri}:${ci}`} class="wg-cell" data-level={0} aria-hidden="true" />;
            })}
          </>
        ))}
      </div>
      <Tip at={t.at} />
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.cells.filter((c) => c.value > 0).map((c) => ({ label: c.label.split(':')[0] ?? c.label, value: c.value, shown: c.shown }))} />
    </figure>
  );
}

/**
 * Line or steps over time, with a marker on each point and vertical marks at actions done. Axis starts at
 * zero; value written on the last point and on the highest.
 */
export function Trend(p: { title: string; head: [string, string]; points: Point[]; step?: boolean; marks?: { index: number; label: string }[]; max?: number }) {
  const w = 640, h = 170, top = 22, bottom = 24, left = 6, right = 6;
  const n = p.points.length;
  const max = p.max ?? Math.max(1, ...p.points.map((x) => x.value));
  const x = (i: number) => (n <= 1 ? w / 2 : left + (i * (w - left - right)) / (n - 1));
  const y = (v: number) => h - bottom - (Math.max(0, v) / max) * (h - top - bottom);
  let d = '';
  p.points.forEach((pt, i) => {
    if (i === 0) d = `M${x(0).toFixed(1)},${y(pt.value).toFixed(1)}`;
    else if (p.step) d += ` H${x(i).toFixed(1)} V${y(pt.value).toFixed(1)}`;
    else d += ` L${x(i).toFixed(1)},${y(pt.value).toFixed(1)}`;
  });
  const peak = p.points.reduce((a, pt, i) => (pt.value > (p.points[a]?.value ?? -1) ? i : a), 0);
  const every = n > 8 ? Math.ceil(n / 6) : 1;
  const s = useScrub(n, (fx) => Math.round(fx * (n - 1)));
  const act = s.active !== null ? p.points[s.active] : undefined;
  return (
    <figure aria-label={p.title}>
      <ScrubArea title={p.title} handlers={s.handlers}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title}>
        <line class="axis" x1={0} x2={w} y1={h - bottom} y2={h - bottom} />
        {(p.marks ?? []).filter((m) => m.index >= 0 && m.index < n).map((m) => (
          <g key={`m${m.index}${m.label}`}><title>{m.label}</title><line class="trend-mark" x1={x(m.index)} x2={x(m.index)} y1={top - 8} y2={h - bottom} /></g>
        ))}
        {act && s.active !== null ? <line class="scrub-line" x1={x(s.active)} x2={x(s.active)} y1={top - 8} y2={h - bottom} /> : null}
        {n > 1 ? <path class="trend-line" d={d} pathLength={1} /> : null}
        {p.points.map((pt, i) => (
          <g key={pt.label}>
            <circle class={i === s.active ? 'trend-dot on' : 'trend-dot'} cx={x(i)} cy={y(pt.value)} r={i === s.active ? 6 : n > 40 ? 2.5 : 4} />
            {(i === peak || i === n - 1) && pt.value > 0 ? <text x={x(i)} y={y(pt.value) - 9} text-anchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{pt.shown}</text> : null}
            {(i % every === 0 && n - 1 - i >= Math.ceil(every / 2)) || i === n - 1 ? <text class="tick" x={x(i)} y={h - 6} text-anchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{pt.label}</text> : null}
          </g>
        ))}
      </svg>
      <Tip at={act && s.active !== null ? { x: (100 * x(s.active)) / w, y: (100 * y(act.value)) / h, text: tipText(act) } : null} />
      </ScrubArea>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Day squares, one row per week (Sunday to Saturday); a day with usage in full shade, without usage in background shade. */
export function DayCalendar(p: { title: string; head: [string, string]; weekdays: string[]; days: { label: string; weekday: number; active: boolean; shown: string }[] }) {
  const first = p.days[0]?.weekday ?? 0;
  const t = useCellTip();
  return (
    <figure aria-label={p.title}>
      <div class="tip-host">
      <div class="day-cal" aria-hidden="true">
        {p.weekdays.map((w) => <span key={`h${w}`} class="dc-head">{w}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`pad${i}`} class="dc-pad" />)}
        {p.days.map((d) => <span key={d.label} class="dc-day" data-on={d.active ? 'true' : 'false'} {...t.on(`${d.label}: ${d.shown}`)} />)}
      </div>
      <Tip at={t.at} />
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.days.map((d) => ({ label: d.label, value: d.active ? 1 : 0, shown: d.shown }))} />
    </figure>
  );
}

/** Big numbers side by side, each with what it counts written below. */
export function Stats(p: { items: { value: string; label: string }[] }) {
  return (
    <dl class="stats">
      {p.items.map((s) => <div key={s.label} class="stat"><dt class="sr-only">{s.label}</dt><dd><b class="num">{s.value}</b><span>{s.label}</span></dd></div>)}
    </dl>
  );
}

/** Visible table ("see details" blocks): the first column is the row name; the others, aligned numbers. */
export function Table(p: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <table class="chart-table">
      <caption>{p.caption}</caption>
      <thead><tr>{p.head.map((x, i) => <th key={i} scope="col" class={i > 0 ? 'n' : undefined}>{x}</th>)}</tr></thead>
      <tbody>{p.rows.map((r, ri) => <tr key={ri}>{r.map((x, i) => (i === 0 ? <th key={i} scope="row">{x}</th> : <td key={i} class="n">{x}</td>))}</tr>)}</tbody>
    </table>
  );
}

const STACK_COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)', 'var(--data-4)', 'var(--data-track)'];

/**
 * 100% stacked bars, one per row (month). Color follows the name (same legend position in every row),
 * never the size order; the legend writes the names and the table holds the values.
 */
export function StackRows(p: { title: string; names: string[]; rows: { label: string; parts: { value: number; shown: string }[] }[]; head: [string, string] }) {
  const t = useCellTip();
  return (
    <figure aria-label={p.title}>
      <ul class="split-legend" aria-hidden="true">{p.names.map((n, i) => <li key={n} style={{ '--c': STACK_COLORS[i] }}><i />{n}</li>)}</ul>
      <div class="tip-host">
      <div class="stack-rows" aria-hidden="true">
        {p.rows.map((r) => (
          <div key={r.label} class="stack-row">
            <span class="muted small">{r.label}</span>
            <div class="split">{r.parts.map((x, i) => (x.value > 0 ? <span key={i} style={{ '--w': `${x.value}%`, '--c': STACK_COLORS[i] }} {...t.on(`${r.label} · ${p.names[i]}: ${x.shown}`)} /> : null))}</div>
          </div>
        ))}
      </div>
      <Tip at={t.at} />
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.rows.flatMap((r) => r.parts.map((x, i) => ({ label: `${r.label} · ${p.names[i]}`, value: x.value, shown: x.shown })))} />
    </figure>
  );
}
