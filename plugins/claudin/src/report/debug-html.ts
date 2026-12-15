// Página provisória (só até o Marco 9): lista os números do pacote de dados. Sem script, sem pedido externo.
// O pacote vai embutido com o mesmo escape de docs/09, seção 9.2.
import { fill, formatDay, formatDecimal, formatInt, formatPct, formatTokens, formatUsd } from '../util/format';
import { messagesFor } from './messages/index';
import type { MessageId } from './messages/index';
import type { PeriodReport, ReportBundle } from './bundle';
import { localDayOfIso } from './summary';
import { actionText, actionTitle, headlineText } from './text';
import { PILLARS } from '../scale/ratings';
import type { AiAnalysis, AiBundle } from '../ai/types';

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

/** Valores de um item de IA formatados: dinheiro, percentual e contagem são do programa. */
function aiValues(a: AiAnalysis, it: AiAnalysis['items'][number], t: Texts): Record<string, string> {
  const { L } = t;
  const v = it.values;
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v)) {
    if (typeof x !== 'number') { out[k] = String(x); continue; }
    out[k] = k === 'usd' ? formatUsd(x, L) : k === 'pct' ? formatDecimal(x, 1, L) : formatInt(x, L);
  }
  if (a.id === 'i2') out['topic'] = it.label;
  if (a.id === 'i4') { out['gist'] = it.label; out['topic'] = it.detail ?? ''; }
  if (a.id === 'i5') out['topic'] = it.label;
  if (a.id === 'i8') out['rule'] = it.label;
  if (a.id === 'i9') out['type'] = it.label;
  out['label'] = it.label;
  return out;
}

/** Análises com IA (docs/09, seção 4.11, em versão provisória): selo, estado, itens e códigos. */
function aiSection(ai: AiBundle | undefined, t: Texts, plan = false): string {
  if (!ai) return '';
  const { M, m, L } = t;
  const stateLine = ai.state === 'off' ? m('ai.off')
    : ai.state === 'limit' ? m('ai.limit') : ai.state === 'blocked' ? m('ai.blocked') : ai.state === 'failed' ? m('ai.failed')
      : ai.state === 'running' ? m('ai.running')
        : escapeHtml(fill(M['debug.aiState'], { state: M[`ai.state.${ai.state}` as MessageId], labeled: formatInt(ai.coverage.labeled, L), pending: formatInt(ai.coverage.pending, L) }));
  // D34: quem tem plano vê o gasto das análises em tokens, e os assuntos só com a parcela do gasto.
  const tok = (u: AiBundle['usage']['thisRun']) => formatTokens(u.inputTokens + u.outputTokens, L);
  const usage = ai.consent !== 'granted' ? ''
    : plan ? `<p>${escapeHtml(fill(M['ai.usage.plan'], { tokens: tok(ai.usage.thisRun), monthTokens: tok(ai.usage.thisMonth) }))}</p>`
      : ai.usage.thisRun.costUsd !== null && ai.usage.thisMonth.costUsd !== null
        ? `<p>${escapeHtml(fill(M['ai.usage'], { usd: formatUsd(ai.usage.thisRun.costUsd, L), usdMonth: formatUsd(ai.usage.thisMonth.costUsd, L) }))}</p>` : '';
  const blocks = ai.analyses.filter((a) => a.state === 'ready' || a.state === 'pending').map((a) => {
    const period = a.period ? ` · ${m(`ai.period.${a.period}` as MessageId)}` : '';
    const head = `<h3>${m(`ai.${a.id}.title` as MessageId)}${period} <small>[${m('ai.badge')}]</small></h3>`;
    if (a.state === 'pending') return `${head}<p>${m('ai.running')}</p>`;
    const body = (a.headline ? `<p><strong>${escapeHtml(a.headline)}</strong></p>` : '') + (a.body ? `<p>${escapeHtml(a.body)}</p>` : '');
    const lead = a.id === 'i7' && typeof a.values['vaguePct'] === 'number' ? `<p>${escapeHtml(fill(M['ai.i7.line'], { pct: formatDecimal(a.values['vaguePct'], 1, L) }))}</p>`
      : a.id === 'i5' && typeof a.values['count'] === 'number' ? `<p>${escapeHtml(fill(M['ai.i5.line'], { count: formatInt(a.values['count'], L) }))}</p>` : '';
    const items = a.items.map((it) => {
      const v = aiValues(a, it, t);
      const line = a.id === 'i2' ? fill(M[plan ? 'ai.i2.line.plan' : 'ai.i2.line'], v) : a.id === 'i3' ? fill(M[plan ? 'ai.i3.line.plan' : 'ai.i3.line'], v) : a.id === 'i4' ? fill(M['ai.i4.line'], v)
        : a.id === 'i5' ? fill(M['ai.i5.item'], v) : a.id === 'i8' ? fill(M['ai.i8.line'], v) : a.id === 'i9' ? fill(M['ai.i9.line'], v)
          : a.id === 'i7' ? `${M['ai.i7.original']}: ${it.label}\n${M['ai.i7.better']}: ${it.detail ?? ''}\n${M['ai.i7.why']}: ${v['why'] ?? ''}`
            : it.detail ? `${it.label} (${it.detail})` : it.label;
      const tags = (it.returned ? ` <em>${m('ai.returned')}</em>` : '') + (it.code ? ` <small>${escapeHtml(fill(M['debug.aiCode'], { code: it.code }))} · /claudin hide ${escapeHtml(it.code)}</small>` : '');
      return `<li>${escapeHtml(line).replace(/\n/g, '<br>')}${tags}</li>`;
    }).join('');
    const copy = a.copyText ? `<pre>${escapeHtml(a.copyText)}</pre>` : '';
    return `${head}${body}${lead}${items ? `<ul>${items}</ul>` : ''}${copy}<p><small>${m('ai.type-off')}: /claudin ai off ${a.id.toUpperCase()}</small></p>`;
  }).join('');
  return `<section><h2>${m('debug.ai')}</h2><p>${stateLine}</p>${usage}${blocks}</section>`;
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
  // Enquanto as análises rodam, a página se recarrega a cada 5 s, sem script (relê o arquivo do disco).
  const refresh = b.ai?.state === 'running' ? '<meta http-equiv="refresh" content="5">' : '';
  return `<!DOCTYPE html>\n<html lang="${b.locale === 'en' ? 'en' : 'pt-BR'}"><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' + refresh +
    `<title>${m('debug.title')}</title><style>${STYLE}</style></head><body>` +
    `<h1>${m('debug.title')}</h1><p><strong>${escapeHtml(b.scope.kind === 'project' ? fill(M['debug.scopeProject'], { name: b.scope.name }) : M['debug.scopeGlobal'])}</strong></p><p>${m('debug.intro')}</p>${warn}${aiSection(b.ai, t, b.billing?.kind === 'plan')}${sections}` +
    `<section><h2>${m('debug.diagnostics')}</h2><table>${diag}</table><p>${escapeHtml(fill(M['debug.pricesAt'], { date: day(b.prices.verifiedAt) }))}</p></section>` +
    `<script type="application/json" id="claudin-data">${data}</script>` +
    '</body></html>\n<!--CLAUDIN_END-->';
}
