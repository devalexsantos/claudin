import type { ComponentChildren } from 'preact';
// Gráficos (docs/09, seção 5), sem biblioteca. SVG e CSS; cada um tem nome acessível igual à frase do título e uma
// tabela equivalente para leitor de tela e impressão. Quantidade usa tons de uma cor só; nota nunca aparece aqui.

export interface Point { label: string; value: number; shown: string }

/** Tabela equivalente, fora da tela. */
function ChartTable(p: { caption: string; head: [string, string]; rows: Point[] }) {
  return (
    <table class="chart-table sr-only">
      <caption>{p.caption}</caption>
      <thead><tr><th scope="col">{p.head[0]}</th><th scope="col">{p.head[1]}</th></tr></thead>
      <tbody>{p.rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td class="n">{r.shown}</td></tr>)}</tbody>
    </table>
  );
}

/** Mini-gráfico sem eixos, dentro de cartão. */
export function Spark(p: { title: string; head: [string, string]; points: Point[] }) {
  const w = 220, h = 44, pad = 3;
  const max = Math.max(1, ...p.points.map((x) => x.value));
  const n = p.points.length;
  const xy = p.points.map((x, i) => [n <= 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (n - 1), h - pad - (x.value / max) * (h - 2 * pad)] as const);
  const line = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = xy.length > 0 ? `${line} L${xy[xy.length - 1]![0].toFixed(1)},${h} L${xy[0]![0].toFixed(1)},${h} Z` : '';
  return (
    <figure class="spark" aria-label={p.title}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title} preserveAspectRatio="none">
        <path class="spark-area" d={area} />
        <path class="spark-line" d={line} pathLength={1} />
      </svg>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Barras por dia: o dia de hoje e os dias sem uso visíveis; valor escrito na barra mais alta. Eixo começa em zero. */
export function DayBars(p: { title: string; head: [string, string]; points: Point[]; todayLabel?: string | null }) {
  const n = Math.max(1, p.points.length);
  const w = 640, h = 160, top = 22, bottom = 24, gap = n > 20 ? 3 : 8;
  const bw = (w - gap * (n - 1)) / n;
  const max = Math.max(1, ...p.points.map((x) => x.value));
  const peak = p.points.reduce((a, x, i) => (x.value > (p.points[a]?.value ?? -1) ? i : a), 0);
  const every = n > 14 ? Math.ceil(n / 7) : 1;
  return (
    <figure aria-label={p.title}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title}>
        {p.points.map((x, i) => {
          const bh = x.value > 0 ? Math.max(3, (x.value / max) * (h - top - bottom)) : 3;
          const xx = i * (bw + gap);
          const cls = x.value <= 0 ? 'bar zero' : x.label === p.todayLabel ? 'bar today' : 'bar';
          return (
            <g key={x.label}>
              <title>{`${x.label}: ${x.shown}`}</title>
              <rect class={cls} x={xx} y={h - bottom - bh} width={bw} height={bh} rx={Math.min(4, bw / 2)} style={{ animationDelay: `${Math.min(i * 25, 300)}ms` }} />
              {i === peak && x.value > 0 ? <text x={xx + bw / 2} y={h - bottom - bh - 6} text-anchor="middle">{x.shown}</text> : null}
              {i % every === 0 || i === n - 1 ? <text x={xx + bw / 2} y={h - 6} text-anchor="middle">{x.label}</text> : null}
            </g>
          );
        })}
      </svg>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Barras horizontais ordenadas: rótulo à esquerda, valor à direita. */
export function HBars(p: { title: string; head: [string, string]; points: Point[] }) {
  const max = Math.max(1, ...p.points.map((x) => x.value));
  const row = 30, w = 640, labelW = 200, valueW = 110;
  const h = row * p.points.length;
  return (
    <figure aria-label={p.title}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title}>
        {p.points.map((x, i) => {
          const bw = Math.max(2, (x.value / max) * (w - labelW - valueW));
          return (
            <g key={x.label}>
              <text x={0} y={i * row + 19}>{x.label}</text>
              <rect class="hbar-track" x={labelW} y={i * row + 8} width={w - labelW - valueW} height={14} rx={4} />
              <rect class="hbar" x={labelW} y={i * row + 8} width={bw} height={14} rx={4} style={{ animationDelay: `${i * 40}ms` }} />
              <text x={w} y={i * row + 19} text-anchor="end">{x.shown}</text>
            </g>
          );
        })}
      </svg>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

const SPLIT_COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)', 'var(--data-4)'];

/** Uma barra de 100% dividida em fatias, com nome e valor escritos logo abaixo. */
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

/** Barra de limite com a marca da projeção. A cor só reforça o texto que vem junto. */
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
