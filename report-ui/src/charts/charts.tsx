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
export function DayBars(p: { title: string; head: [string, string]; points: Point[]; todayLabel?: string | null; neutral?: boolean }) {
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
          const cls = x.value <= 0 ? 'bar zero' : p.neutral ? 'bar neutral' : x.label === p.todayLabel ? 'bar today' : 'bar';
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

/** Barras horizontais ordenadas: rótulo à esquerda, valor à direita. Em caixas, para o texto não encolher no celular. */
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

export interface GridCell { row: number; col: number; value: number; shown: string; label: string }

/**
 * Grade de intensidade (7 dias por 4 partes do dia). Tons de uma cor só, em cinco degraus; o valor aparece ao passar o
 * cursor e ao focar com o teclado. Células vazias ficam no tom de fundo.
 */
export function WeekGrid(p: { title: string; head: [string, string]; rows: string[]; cols: string[]; cells: GridCell[] }) {
  const max = Math.max(0, ...p.cells.map((c) => c.value));
  const at = new Map(p.cells.map((c) => [`${c.row}:${c.col}`, c]));
  const level = (v: number) => (v <= 0 || max <= 0 ? 0 : Math.min(4, 1 + Math.floor((3.999 * v) / max)));
  return (
    <figure aria-label={p.title}>
      <div class="week-grid" style={{ '--cols': String(p.cols.length) }}>
        <span aria-hidden="true" />
        {p.cols.map((c) => <span key={c} class="wg-col" aria-hidden="true">{c}</span>)}
        {p.rows.map((r, ri) => (
          <>
            <span key={`r${ri}`} class="wg-row" aria-hidden="true">{r}</span>
            {p.cols.map((_, ci) => {
              const c = at.get(`${ri}:${ci}`);
              return c && c.value > 0
                ? <span key={`${ri}:${ci}`} class="wg-cell" data-level={level(c.value)} tabIndex={0} role="img" aria-label={c.label} title={c.label} />
                : <span key={`${ri}:${ci}`} class="wg-cell" data-level={0} aria-hidden="true" />;
            })}
          </>
        ))}
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.cells.filter((c) => c.value > 0).map((c) => ({ label: c.label.split(':')[0] ?? c.label, value: c.value, shown: c.shown }))} />
    </figure>
  );
}

/**
 * Linha ou degraus ao longo do tempo, com marcador em cada ponto e marcas verticais nas ações feitas. Eixo começa em
 * zero; valor escrito no último ponto e no maior.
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
  return (
    <figure aria-label={p.title}>
      <svg class="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={p.title}>
        <line class="axis" x1={0} x2={w} y1={h - bottom} y2={h - bottom} />
        {(p.marks ?? []).filter((m) => m.index >= 0 && m.index < n).map((m) => (
          <g key={`m${m.index}${m.label}`}><title>{m.label}</title><line class="trend-mark" x1={x(m.index)} x2={x(m.index)} y1={top - 8} y2={h - bottom} /></g>
        ))}
        {n > 1 ? <path class="trend-line" d={d} pathLength={1} /> : null}
        {p.points.map((pt, i) => (
          <g key={pt.label}>
            <title>{`${pt.label}: ${pt.shown}`}</title>
            <circle class="trend-dot" cx={x(i)} cy={y(pt.value)} r={n > 40 ? 2.5 : 4} />
            {(i === peak || i === n - 1) && pt.value > 0 ? <text x={x(i)} y={y(pt.value) - 9} text-anchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{pt.shown}</text> : null}
            {(i % every === 0 && n - 1 - i >= Math.ceil(every / 2)) || i === n - 1 ? <text class="tick" x={x(i)} y={h - 6} text-anchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{pt.label}</text> : null}
          </g>
        ))}
      </svg>
      <ChartTable caption={p.title} head={p.head} rows={p.points} />
    </figure>
  );
}

/** Quadradinhos de dias, uma linha por semana (domingo a sábado); dia com uso em tom cheio, sem uso em tom de fundo. */
export function DayCalendar(p: { title: string; head: [string, string]; weekdays: string[]; days: { label: string; weekday: number; active: boolean; shown: string }[] }) {
  const first = p.days[0]?.weekday ?? 0;
  return (
    <figure aria-label={p.title}>
      <div class="day-cal" aria-hidden="true">
        {p.weekdays.map((w) => <span key={`h${w}`} class="dc-head">{w}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`pad${i}`} class="dc-pad" />)}
        {p.days.map((d) => <span key={d.label} class="dc-day" data-on={d.active ? 'true' : 'false'} title={`${d.label}: ${d.shown}`} />)}
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.days.map((d) => ({ label: d.label, value: d.active ? 1 : 0, shown: d.shown }))} />
    </figure>
  );
}

/** Números grandes lado a lado, cada um com o que ele conta escrito embaixo. */
export function Stats(p: { items: { value: string; label: string }[] }) {
  return (
    <dl class="stats">
      {p.items.map((s) => <div key={s.label} class="stat"><dt class="sr-only">{s.label}</dt><dd><b class="num">{s.value}</b><span>{s.label}</span></dd></div>)}
    </dl>
  );
}

/** Tabela visível (blocos "ver detalhes"): primeira coluna é o nome da linha; as demais, números alinhados. */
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
 * Barras empilhadas de 100%, uma por linha (mês). A cor segue o nome (mesma posição na legenda em todas as linhas),
 * nunca a ordem do tamanho; a legenda escreve os nomes e a tabela traz os valores.
 */
export function StackRows(p: { title: string; names: string[]; rows: { label: string; parts: { value: number; shown: string }[] }[]; head: [string, string] }) {
  return (
    <figure aria-label={p.title}>
      <ul class="split-legend" aria-hidden="true">{p.names.map((n, i) => <li key={n} style={{ '--c': STACK_COLORS[i] }}><i />{n}</li>)}</ul>
      <div class="stack-rows" aria-hidden="true">
        {p.rows.map((r) => (
          <div key={r.label} class="stack-row">
            <span class="muted small">{r.label}</span>
            <div class="split">{r.parts.map((x, i) => (x.value > 0 ? <span key={i} title={`${p.names[i]}: ${x.shown}`} style={{ '--w': `${x.value}%`, '--c': STACK_COLORS[i] }} /> : null))}</div>
          </div>
        ))}
      </div>
      <ChartTable caption={p.title} head={p.head} rows={p.rows.flatMap((r) => r.parts.map((x, i) => ({ label: `${r.label} · ${p.names[i]}`, value: x.value, shown: x.shown })))} />
    </figure>
  );
}
