// Página provisória (só até o Marco 9): lista os números do pacote de dados. Sem script, sem pedido externo.
// O pacote vai embutido com o mesmo escape de docs/09, seção 9.2.
import { fill, formatDay, formatDecimal, formatInt, formatPct, formatUsd } from '../util/format';
import { messagesFor } from './messages/index';
import type { MessageId } from './messages/index';
import type { PeriodReport, ReportBundle } from './bundle';
import { localDayOfIso } from './summary';
import { actionText, actionTitle, headlineText } from './text';
import { PILLARS } from '../scale/ratings';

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

/** Funções de texto e número no idioma do pacote. */
function textsOf(b: ReportBundle) {
  const M = messagesFor(b.locale);
  const L = b.locale;
  const m = (id: MessageId) => escapeHtml(M[id]);
  const day = (d: string) => formatDay(d, L);
  const millions = (n: number) => escapeHtml(fill(M['debug.millions'], { n: formatDecimal(n / 1e6, 2, L) }));
  const cost = (v: number | null) => (v === null ? m('debug.costUnknown') : escapeHtml(formatUsd(v, L)));
  const int = (n: number) => formatInt(n, L);
  const pct = (n: number) => formatPct(n, 1, L);
  return { M, L, m, day, millions, cost, int, pct };
}

type Texts = ReturnType<typeof textsOf>;

function row(label: string, value: string): string {
  return `<tr><th>${label}</th><td>${value}</td></tr>`;
}

function periodSection(p: PeriodReport, off: number, t: Texts): string {
  const { M, m, day, millions, cost, int, pct } = t;
  const s = p.spend;
  const title = m(p.id === '7d' ? 'debug.period.7d' : p.id === '30d' ? 'debug.period.30d' : 'debug.period.custom');
  const from = day(localDayOfIso(p.window.from, off));
  const to = day(localDayOfIso(new Date(Date.parse(p.window.to) - 1).toISOString(), off));
  const win = escapeHtml(fill(M['debug.window'], { from, to, days: p.window.days, active: p.window.activeDays }));
  const main = [
    row(m('debug.calls'), int(p.calls)),
    row(m('debug.sessions'), int(p.sessions)),
    row(m('debug.cost'), cost(s.costUsd.total)),
    row(m('debug.volume'), millions(s.tokens.total)),
    row(m('debug.volume.read'), millions(s.tokens.cacheRead)),
    row(m('debug.volume.write'), millions(s.tokens.cacheWrite5m + s.tokens.cacheWrite1h)),
    row(m('debug.volume.output'), millions(s.tokens.output)),
    row(m('debug.volume.input'), int(s.tokens.input)),
    row(m('debug.helpers'), pct(s.subagentShare.tokensPct)),
    row(m('debug.long150'), pct(s.above150k.tokensPct)),
    row(m('debug.long200'), pct(s.above200k.tokensPct)),
  ].join('');
  const days = s.byDay
    .map((d) => `<tr><td>${day(d.day)}</td><td>${int(d.calls)}</td><td>${millions(d.tokens)}</td><td>${cost(d.costUsd)}</td></tr>`)
    .join('');
  const models = s.byModel
    .map((x) => `<tr><td>${escapeHtml(x.model)}</td><td>${int(x.calls)}</td><td>${millions(x.tokens)}</td><td>${cost(x.costUsd)}</td></tr>`)
    .join('');
  const head = (first: string) => `<tr><th>${first}</th><th>${m('debug.calls')}</th><th>${m('debug.volume')}</th><th>${m('debug.cost')}</th></tr>`;
  // Régua (Marco 7): nota e até duas frases por pilar; as três primeiras ações por inteiro; as demais pelo título.
  const L = t.L;
  const ratings = PILLARS.map((x) => {
    const r = p.ratings[x];
    const lines = r.headlines.map((h) => escapeHtml(headlineText(M, L, h))).join('<br>');
    return `<tr><th>${m(`pillar.${x}` as MessageId)}</th><td><strong>${m(`rating.${r.rating}` as MessageId)}</strong><br>${lines}</td></tr>`;
  }).join('');
  const open = p.actions.filter((a) => !a.following);
  const top = open.slice(0, 3).map((a) => `<pre>${escapeHtml(actionText(M, L, a))}</pre>`).join('');
  const rest = open.slice(3).map((a) => `<li>${a.n}. ${escapeHtml(actionTitle(M, a.id))}</li>`).join('');
  const following = p.actions.filter((a) => a.following).map((a) => `<li>${escapeHtml(actionTitle(M, a.id))}</li>`).join('');
  const actions = (top ? `<h3>${m('debug.actions')}</h3>${top}` : '') + (rest ? `<h3>${m('debug.moreActions')}</h3><ol>${rest}</ol>` : '') + (following ? `<h3>${m('debug.following')}</h3><ul>${following}</ul>` : '');
  return `<section><h2>${title}</h2><p>${win}</p><table>${ratings}</table>${actions}<h3>${m('debug.numbers')}</h3><table>${main}</table>` +
    `<h3>${m('debug.byDay')}</h3><table>${head(m('debug.day'))}${days}</table>` +
    `<h3>${m('debug.byModel')}</h3><table>${head(m('debug.model'))}${models}</table></section>`;
}

const STYLE =
  'body{font-family:system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1d1d1f;background:#fbfaf7}' +
  'table{border-collapse:collapse;margin:.5rem 0 1rem}th,td{padding:.25rem .75rem;border-bottom:1px solid #ddd;text-align:left}' +
  'td{font-variant-numeric:tabular-nums}pre{white-space:pre-wrap;background:rgba(127,127,127,.08);padding:.75rem 1rem;font:inherit}.warn{background:#fff3cd;padding:.5rem 1rem}' +
  '@media (prefers-color-scheme:dark){body{background:#1c1c1e;color:#f2f2f2}th,td{border-color:#444}.warn{background:#4a3b00}}';

export function debugHtml(b: ReportBundle): string {
  const t = textsOf(b);
  const { M, m, day, int } = t;
  const d = b.diagnostics;
  // O período que a pessoa escolheu aparece primeiro; os outros seguem na ordem do pacote.
  const ordered = [...b.periods.filter((p) => p.id === b.defaultPeriod), ...b.periods.filter((p) => p.id !== b.defaultPeriod)];
  const sections = ordered.map((p) => periodSection(p, b.utcOffsetMinutes, t)).join('');
  const diag = [
    row(m('debug.filesRead'), int(d.filesRead)),
    row(m('debug.filesFromCache'), int(d.filesFromCache)),
    row(m('debug.invalidLines'), int(d.invalidLines)),
    row(m('debug.unpriced'), int(d.unpricedCalls)),
  ].join('');
  const warn = (d.syncIncomplete ? `<p class="warn">${m('debug.incomplete')}</p>` : '') + (b.anonymous ? `<p class="warn">${m('anon.banner')}</p>` : '');
  const data = escapeJsonForHtml(JSON.stringify(b));
  return `<!DOCTYPE html>\n<html lang="${b.locale === 'en' ? 'en' : 'pt-BR'}"><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>${m('debug.title')}</title><style>${STYLE}</style></head><body>` +
    `<h1>${m('debug.title')}</h1><p><strong>${escapeHtml(b.scope.kind === 'project' ? fill(M['debug.scopeProject'], { name: b.scope.name }) : M['debug.scopeGlobal'])}</strong></p><p>${m('debug.intro')}</p>${warn}${sections}` +
    `<section><h2>${m('debug.diagnostics')}</h2><table>${diag}</table><p>${escapeHtml(fill(M['debug.pricesAt'], { date: day(b.prices.verifiedAt) }))}</p></section>` +
    `<script type="application/json" id="claudin-data">${data}</script>` +
    '</body></html>\n<!--CLAUDIN_END-->';
}
