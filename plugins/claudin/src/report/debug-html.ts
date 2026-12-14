// Página provisória (só até o Marco 9): lista os números do pacote de dados. Sem script, sem pedido externo.
// O pacote vai embutido com o mesmo escape de docs/09, seção 9.2.
import { fill, formatDecimal, formatInt, formatPct, formatUsd } from '../util/format';
import { MESSAGES } from './messages/pt-BR';
import type { MessageId } from './messages/pt-BR';
import type { PeriodReport, ReportBundle } from './bundle';
import { localDayOfIso } from './summary';

/** JSON seguro dentro de <script>: <, >, &, U+2028 e U+2029 escapados (docs/09, seção 9.2). */
export function escapeJsonForHtml(json: string): string {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Texto seguro dentro de HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const m = (id: MessageId) => escapeHtml(MESSAGES[id]);
const brDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const millions = (n: number) => formatDecimal(n / 1e6, 2) + ' mi';
const cost = (v: number | null) => (v === null ? m('debug.costUnknown') : escapeHtml(formatUsd(v)));

function row(label: string, value: string): string {
  return `<tr><th>${label}</th><td>${value}</td></tr>`;
}

function periodSection(p: PeriodReport, off: number): string {
  const s = p.spend;
  const title = m(p.id === '7d' ? 'debug.period.7d' : p.id === '30d' ? 'debug.period.30d' : 'debug.period.custom');
  const from = brDay(localDayOfIso(p.window.from, off));
  const to = brDay(localDayOfIso(new Date(Date.parse(p.window.to) - 1).toISOString(), off));
  const win = escapeHtml(fill(MESSAGES['debug.window'], { from, to, days: p.window.days, active: p.window.activeDays }));
  const main = [
    row(m('debug.calls'), formatInt(p.calls)),
    row(m('debug.sessions'), formatInt(p.sessions)),
    row(m('debug.cost'), cost(s.costUsd.total)),
    row(m('debug.volume'), millions(s.tokens.total)),
    row(m('debug.volume.read'), millions(s.tokens.cacheRead)),
    row(m('debug.volume.write'), millions(s.tokens.cacheWrite5m + s.tokens.cacheWrite1h)),
    row(m('debug.volume.output'), millions(s.tokens.output)),
    row(m('debug.volume.input'), formatInt(s.tokens.input)),
    row(m('debug.helpers'), formatPct(s.subagentShare.tokensPct, 1)),
    row(m('debug.long150'), formatPct(s.above150k.tokensPct, 1)),
    row(m('debug.long200'), formatPct(s.above200k.tokensPct, 1)),
  ].join('');
  const days = s.byDay
    .map((d) => `<tr><td>${brDay(d.day)}</td><td>${formatInt(d.calls)}</td><td>${millions(d.tokens)}</td><td>${cost(d.costUsd)}</td></tr>`)
    .join('');
  const models = s.byModel
    .map((x) => `<tr><td>${escapeHtml(x.model)}</td><td>${formatInt(x.calls)}</td><td>${millions(x.tokens)}</td><td>${cost(x.costUsd)}</td></tr>`)
    .join('');
  const head = (first: string) => `<tr><th>${first}</th><th>${m('debug.calls')}</th><th>${m('debug.volume')}</th><th>${m('debug.cost')}</th></tr>`;
  return `<section><h2>${title}</h2><p>${win}</p><table>${main}</table>` +
    `<h3>${m('debug.byDay')}</h3><table>${head(m('debug.day'))}${days}</table>` +
    `<h3>${m('debug.byModel')}</h3><table>${head(m('debug.model'))}${models}</table></section>`;
}

const STYLE =
  'body{font-family:system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1d1d1f;background:#fbfaf7}' +
  'table{border-collapse:collapse;margin:.5rem 0 1rem}th,td{padding:.25rem .75rem;border-bottom:1px solid #ddd;text-align:left}' +
  'td{font-variant-numeric:tabular-nums}.warn{background:#fff3cd;padding:.5rem 1rem}' +
  '@media (prefers-color-scheme:dark){body{background:#1c1c1e;color:#f2f2f2}th,td{border-color:#444}.warn{background:#4a3b00}}';

export function debugHtml(b: ReportBundle): string {
  const d = b.diagnostics;
  const sections = b.periods.map((p) => periodSection(p, b.utcOffsetMinutes)).join('');
  const diag = [
    row(m('debug.filesRead'), formatInt(d.filesRead)),
    row(m('debug.filesFromCache'), formatInt(d.filesFromCache)),
    row(m('debug.invalidLines'), formatInt(d.invalidLines)),
    row(m('debug.unpriced'), formatInt(d.unpricedCalls)),
  ].join('');
  const warn = d.syncIncomplete ? `<p class="warn">${m('debug.incomplete')}</p>` : '';
  const data = escapeJsonForHtml(JSON.stringify(b));
  return '<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>${m('debug.title')}</title><style>${STYLE}</style></head><body>` +
    `<h1>${m('debug.title')}</h1><p><strong>${escapeHtml(b.scope.kind === 'project' ? fill(MESSAGES['debug.scopeProject'], { name: b.scope.name }) : MESSAGES['debug.scopeGlobal'])}</strong></p><p>${m('debug.intro')}</p>${warn}${sections}` +
    `<section><h2>${m('debug.diagnostics')}</h2><table>${diag}</table><p>${escapeHtml(fill(MESSAGES['debug.pricesAt'], { date: brDay(b.prices.verifiedAt) }))}</p></section>` +
    `<script type="application/json" id="claudin-data">${data}</script>` +
    '</body></html>\n<!--CLAUDIN_END-->';
}
