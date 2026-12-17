// Development only: draws the README images into assets/, from the made-up report-ui/fixtures/ bundles,
// in a headless Chromium with the network off. Never from real history.
//
//   npx tsx scripts/readme-images.ts
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import { chromiumPath, writeReport } from './shot-report';

const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
/** ClaudIn's orange, close to Claude's: a deeper one on light backgrounds, a lighter one on dark. */
const ORANGE = { light: '#c9613a', dark: '#e8875f' };
/** Corner radius of every picture, in CSS pixels. */
const RADIUS = 22;

/** The wordmark, as the report's header draws it: Claud from Claude, In (orange) from insights, and the sparkle. */
function logoHtml(dark: boolean): string {
  const ink = dark ? '#ecebe7' : '#1c1b19';
  const accent = dark ? ORANGE.dark : ORANGE.light;
  return `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .logo { display: inline-block; padding: 14px 24px 0; font-family: ${FONT}; font-size: 150px; line-height: 1;
    font-weight: 800; letter-spacing: -.02em; color: ${ink}; }
  .in, .spark { color: ${accent}; }
  .spark { font-size: .62em; vertical-align: super; margin-left: 1px; }
  </style><div class="logo">Claud<span class="in">In</span><span class="spark">✦</span></div>`;
}

async function logo(browser: Browser, dir: string, dark: boolean): Promise<void> {
  const file = join(dir, `logo-${dark ? 'dark' : 'light'}.html`);
  writeFileSync(file, logoHtml(dark));
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1200, height: 400 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`file://${file}`);
  await page.locator('.logo').screenshot({ path: join(ASSETS, dark ? 'logo-dark.png' : 'logo.png'), omitBackground: true });
  await ctx.close();
}

type Locale = 'en' | 'pt-BR';
type Bundle = Parameters<NonNullable<Parameters<typeof writeReport>[2]>>[0];

/**
 * Made-up AI notes for the pictures. The fixtures carry test placeholders, so the pictures swap in texts that read
 * like real notes, in the picture's language. Nothing here comes from a model or from real history.
 */
const AI_TEXT: Record<Locale, { topics: string[]; kinds: string[]; i1: [string, string]; repeated: [string, string]; repeats: [string, number, string][]; riskies: [string, number][]; notIt: string; half: [string, string]; vague: [string, string]; rule: string; risky: string; why: string; claude: string[] }> = {
  en: {
    topics: ['sign-in page', 'monthly report', 'invoices', 'settings'],
    kinds: ['something new', 'fixes', 'looks', 'data'],
    i1: ['A week spent on the sign-in page.', 'Six work days, most of them on the sign-in page and the monthly report. Two conversations stayed open for several days, and they carried most of the week’s usage.'],
    repeated: ['fix the sign-in button', 'sign-in page'],
    repeats: [['move on to the next step', 5, 'monthly report'], ['fix the sign-in button', 4, 'sign-in page'], ['make the message gray, not blue', 3, 'settings'], ['show the total under the table', 2, 'monthly report'], ['send the invoice by e-mail too', 2, 'invoices'], ['keep the old colors', 2, 'settings']],
    riskies: [['asking to delete', 2], ['asking to publish without checking', 1], ['asking not to be asked', 1]],
    notIt: 'sign-in page',
    half: ['export the report to a spreadsheet', 'monthly report'],
    vague: ['make it look better', 'Say what to change, on which screen, and how to check it worked.'],
    rule: 'always answer in English',
    risky: 'asking to publish without checking',
    why: 'That way the AI doesn’t have to guess.',
    claude: ['Built the first version of the monthly report screen.', 'Fixed the sign-in button, after two tries.', 'Made sign-in work on phones.', 'Some requests had to be repeated before the result was right.'],
  },
  'pt-BR': {
    topics: ['tela de login', 'relatório mensal', 'notas fiscais', 'configurações'],
    kinds: ['coisa nova', 'correções', 'visual', 'dados'],
    i1: ['Uma semana dedicada à tela de login.', 'Seis dias de trabalho, a maior parte na tela de login e no relatório mensal. Duas conversas ficaram abertas por vários dias e levaram a maior parte do uso da semana.'],
    repeated: ['arrumar o botão de entrar', 'tela de login'],
    repeats: [['seguir para a próxima etapa', 5, 'relatório mensal'], ['arrumar o botão de entrar', 4, 'tela de login'], ['deixar a mensagem cinza, não azul', 3, 'configurações'], ['mostrar o total embaixo da tabela', 2, 'relatório mensal'], ['mandar a nota por e-mail também', 2, 'notas fiscais'], ['manter as cores antigas', 2, 'configurações']],
    riskies: [['pedir para apagar', 2], ['pedir para publicar sem conferir', 1], ['pedir para não perguntar', 1]],
    notIt: 'tela de login',
    half: ['exportar o relatório para planilha', 'relatório mensal'],
    vague: ['deixa mais bonito', 'Diga o que mudar, em que tela, e como conferir se ficou certo.'],
    rule: 'responda sempre em português',
    risky: 'pedir para publicar sem conferir',
    why: 'Assim a IA não precisa adivinhar.',
    claude: ['Fez a primeira versão da tela do relatório mensal.', 'Arrumou o botão de entrar, na segunda tentativa.', 'Fez o login funcionar no celular.', 'Alguns pedidos precisaram ser repetidos até o resultado ficar certo.'],
  },
};

function mockAi(b: Bundle, locale: Locale): void {
  const t = AI_TEXT[locale];
  const ai = (b as unknown as { ai: { analyses: { id: string; headline: string | null; body: string | null; items: { label: string; detail: string | null; values: Record<string, unknown> }[]; copyText: string | null }[]; topicTrend: { topic: string }[] } }).ai;
  const topicOf = new Map<string, string>();
  for (const a of ai.analyses) {
    if (a.id === 'i1') { a.headline = t.i1[0]; a.body = t.i1[1]; }
    if (a.id === 'i2') a.items.forEach((x, k) => { const to = t.topics[k] ?? x.label; topicOf.set(x.label, to); x.label = to; });
    if (a.id === 'i3') a.items.forEach((x, k) => { x.label = t.kinds[k] ?? x.label; });
    if (a.id === 'i4') a.items = t.repeats.map(([label, times, topic]) => ({ ...a.items[0]!, code: null, label, detail: topic, values: { times }, returned: false }) as typeof a.items[number]);
    if (a.id === 'i5') a.items.forEach((x) => { x.label = t.notIt; });
    if (a.id === 'i6') a.items.forEach((x) => { x.label = t.half[0]; x.detail = t.half[1]; });
    if (a.id === 'i7') a.items.forEach((x) => { x.label = t.vague[0]; x.detail = t.vague[1]; if ('why' in x.values) x.values['why'] = t.why; });
    if (a.id === 'i10') a.items.forEach((x, k) => { x.label = t.claude[k] ?? x.label; });
    if (a.id === 'i8') { a.items.forEach((x) => { x.label = t.rule; }); if (a.copyText) a.copyText = t.rule; }
    if (a.id === 'i9') a.items = t.riskies.map(([label, count]) => ({ ...a.items[0]!, code: null, label, detail: null, values: { count }, returned: false }) as typeof a.items[number]);
  }
  for (const x of ai.topicTrend) x.topic = topicOf.get(x.topic) ?? x.topic;
  // Claude's own /insights: a fuller month than the fixture's two conversations.
  const own = (b as unknown as { claudeOwn?: { insights?: { sessionsAnalyzed: number; outcomes: { id: string; count: number }[] } } }).claudeOwn?.insights;
  if (own) { own.sessionsAnalyzed = 19; own.outcomes = [{ id: 'fully_achieved', count: 9 }, { id: 'mostly_achieved', count: 6 }, { id: 'partially_achieved', count: 3 }, { id: 'not_achieved', count: 1 }]; }
}

/** Bakes rounded corners into a PNG: GitHub does not let a README style its pictures. */
async function round(browser: Browser, out: string, scale = 1.5): Promise<void> {
  const path = join(ASSETS, out);
  const png = readFileSync(path);
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const ctx = await browser.newContext({ offline: true, viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(`<style>html,body{margin:0;background:transparent}img{display:block;border-radius:${RADIUS * scale}px}</style><img src="data:image/png;base64,${png.toString('base64')}">`);
  await page.locator('img').screenshot({ path, omitBackground: true });
  await ctx.close();
}

/** One screen of the report, or one block of it when `selector` is given. */
async function shot(browser: Browser, file: string, hash: string, dark: boolean, out: string, selector?: string, height = 860): Promise<void> {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height }, colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`network: ${r.url().slice(0, 60)}`); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`file://${file}${hash}`);
  await page.waitForTimeout(700);
  if (selector) await page.locator(selector).first().screenshot({ path: join(ASSETS, out) });
  else await page.screenshot({ path: join(ASSETS, out) });
  await ctx.close();
  if (problems.length > 0) throw new Error(`${out}: ${problems.join(' | ')}`);
  await round(browser, out);
}

/** Two blocks of one screen in a single picture, from the top of the first to the bottom of the second. */
async function shotTwo(browser: Browser, file: string, hash: string, out: string, first: string, second: string): Promise<void> {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height: 2400 }, colorScheme: 'dark', deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`network: ${r.url().slice(0, 60)}`); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`file://${file}${hash}`);
  await page.waitForTimeout(700);
  const a = (await page.locator(first).first().boundingBox())!, b = (await page.locator(second).first().boundingBox())!;
  await page.screenshot({ path: join(ASSETS, out), clip: { x: a.x, y: a.y, width: a.width, height: b.y + b.height - a.y } });
  await ctx.close();
  if (problems.length > 0) throw new Error(`${out}: ${problems.join(' | ')}`);
  await round(browser, out);
}

/** A "big numbers" card: a question, a headline, and rows with one big number each. */
interface Card { eyebrow: string; headline: string; rows: { label: string; big: string; dim?: boolean; noise?: string }[]; foot: string }

function cardHtml(c: Card): string {
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const head = esc(c.headline).replace('ClaudIn', 'Claud<span class="in">In</span>');
  const rows = c.rows.map((r) => `<div class="row${r.dim ? ' dim' : ''}"><div class="label">${esc(r.label)}</div><div class="big">${esc(r.big)}</div>${r.noise ? `<div class="noise">${esc(r.noise)}</div>` : ''}</div>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .card { width: 1040px; box-sizing: border-box; padding: 50px 56px 40px; border-radius: ${RADIUS}px; color: #f3ede4; font-family: ${FONT};
    background: radial-gradient(640px 320px at 100% 0%, rgba(232,135,95,.20), transparent 70%), #161412; }
  .eyebrow { font: 700 17px/1 ${MONO}; letter-spacing: .18em; text-transform: uppercase; color: ${ORANGE.dark}; }
  .eyebrow::before { content: '✦  '; }
  h1 { margin: 22px 0 34px; font-size: 50px; line-height: 1.08; font-weight: 800; letter-spacing: -.03em; max-width: 900px; }
  .in { color: ${ORANGE.dark}; }
  .row { display: grid; grid-template-columns: 1fr auto; align-items: end; padding: 24px 0 18px; border-top: 1px solid #2d2925; }
  .label { font-size: 17px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #a8a097; padding-bottom: 14px; }
  .big { font-size: 86px; line-height: .95; font-weight: 800; letter-spacing: -.04em; text-align: right; color: ${ORANGE.dark}; }
  .dim .big { color: #6f6860; }
  .noise { grid-column: 1 / -1; margin-top: 16px; font: 13px/1.5 ${MONO}; color: #4d4740; max-height: 58px; overflow: hidden; word-break: break-all;
    -webkit-mask-image: linear-gradient(#000 40%, transparent); mask-image: linear-gradient(#000 40%, transparent); }
  .foot { margin-top: 24px; font: 14px/1.4 ${MONO}; color: #6f6860; }
  </style><div class="card"><div class="eyebrow">${esc(c.eyebrow)}</div><h1>${head}</h1>${rows}<div class="foot">${esc(c.foot)}</div></div>`;
}

async function card(browser: Browser, dir: string, c: Card, out: string): Promise<void> {
  const file = join(dir, out.replace(/\.png$/, '.html'));
  writeFileSync(file, cardHtml(c));
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1040, height: 900 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  await page.goto(`file://${file}`);
  await page.locator('.card').screenshot({ path: join(ASSETS, out), omitBackground: true });
  await ctx.close();
}

/** A long conversation rereading itself, for the faded line under a big number. */
function rereads(locale: Locale): string {
  const out: string[] = [];
  let ctx = 182_400;
  for (let m = 61; m < 110; m++) {
    ctx += 2_000 + ((m * 7919) % 2_400);
    out.push(locale === 'en' ? `message ${m} · rereads ${ctx.toLocaleString('en-US')} tokens` : `mensagem ${m} · relê ${ctx.toLocaleString('pt-BR')} tokens`);
  }
  return out.join(' · ');
}

const CARDS: Record<Locale, [Card, string][]> = {
  en: [
    [{ eyebrow: 'Where did my tokens go?', headline: 'Every message rereads the whole conversation. ClaudIn shows where to start a new one.',
      rows: [{ label: 'One long conversation', big: '290K tokens', dim: true, noise: rereads('en') }, { label: 'One conversation per task', big: '−32% usage' }],
      foot: 'Made-up example data. Largest context and estimated savings, as the report shows them.' }, 'card-savings-en.png'],
    [{ eyebrow: 'Did it actually help?', headline: 'You marked the action done. ClaudIn kept counting.',
      rows: [{ label: 'Before', big: '367K tokens/day', dim: true }, { label: 'After /claudin done 1', big: '47K tokens/day' }],
      foot: 'Made-up example data. Usage per work day, week by week, from the Over time page.' }, 'card-done-en.png'],
    [{ eyebrow: 'Where does my data go?', headline: 'Nowhere. ClaudIn reads, counts and writes on your computer.',
      rows: [{ label: 'Network calls', big: '0' }, { label: 'Changes to your Claude folder', big: '0' }, { label: 'Numbers written by an AI', big: '0' }],
      foot: 'Check it yourself: claude plugin validate ./plugins/claudin' }, 'card-privacy-en.png'],
  ],
  'pt-BR': [
    [{ eyebrow: 'Para onde foram meus tokens?', headline: 'Cada mensagem relê a conversa inteira. O ClaudIn mostra onde começar outra.',
      rows: [{ label: 'Uma conversa longa', big: '290 mil tokens', dim: true, noise: rereads('pt-BR') }, { label: 'Uma conversa por tarefa', big: '−32% do uso' }],
      foot: 'Dados de exemplo, inventados. Maior contexto e economia estimada, como o relatório mostra.' }, 'card-economia-pt.png'],
    [{ eyebrow: 'Deu certo mesmo?', headline: 'Você marcou a ação como feita. O ClaudIn continuou contando.',
      rows: [{ label: 'Antes', big: '367 mil/dia', dim: true }, { label: 'Depois do /claudin done 1', big: '47 mil/dia' }],
      foot: 'Dados de exemplo, inventados. Tokens por dia de trabalho, semana a semana, da página de evolução.' }, 'card-feito-pt.png'],
    [{ eyebrow: 'Para onde vão meus dados?', headline: 'Para lugar nenhum. O ClaudIn lê, conta e grava no seu computador.',
      rows: [{ label: 'Conexões de rede', big: '0' }, { label: 'Mudanças na pasta do Claude', big: '0' }, { label: 'Números escritos por IA', big: '0' }],
      foot: 'Confira você mesmo: claude plugin validate ./plugins/claudin' }, 'card-privacidade-pt.png'],
  ],
};

/** The chat summary as a person sees it after typing the command, in a terminal window. */
const TERMINAL: Record<Locale, { cmd: string; lines: string[] }> = {
  en: { cmd: '/claudin global', lines: [
    '12/08 to 12/14 · all projects on this computer',
    'Token use {g:GREEN} · Pace {g:GREEN} · Safety {r:RED}',
    '{b:Do first:} Confirm before changing a server',
    'Last 7 days: 80 requests to the AI · {b:3.4M tokens}',
    'Last 30 days: 80 requests to the AI · {b:3.4M tokens}',
    'For AI insights without the question: {c:/claudin ai on}',
    'Report: {u:~/.claudin/report.html}'] },
  'pt-BR': { cmd: '/claudin global', lines: [
    '08/12 a 14/12 · todos os projetos desta máquina',
    'Uso de tokens {g:VERDE} · Ritmo {g:VERDE} · Segurança {r:VERMELHO}',
    '{b:Faça primeiro:} Confirmar antes de mexer em servidor',
    'Últimos 7 dias: 80 pedidos à IA · {b:3,4 milhões de tokens}',
    'Últimos 30 dias: 80 pedidos à IA · {b:3,4 milhões de tokens}',
    'Para ter insights com IA sem pergunta: {c:/claudin ai on}',
    'Relatório: {u:~/.claudin/report.html}'] },
};

function terminalHtml(locale: Locale): string {
  const t = TERMINAL[locale];
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const paint = (x: string) => esc(x).replace(/\{([grbcu]):([^}]+)\}/g, (_m, k: string, v: string) => `<span class="${k}">${v}</span>`);
  return `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .wrap { display: inline-block; }
  .win { width: 1040px; border-radius: ${RADIUS}px; background: #1a1916; overflow: hidden; font: 21px/1.65 ${MONO}; color: #e6e1d8; }
  .bar { height: 44px; display: flex; align-items: center; gap: 9px; padding: 0 18px; background: #23221e; border-bottom: 1px solid #2e2c28; }
  .dot { width: 13px; height: 13px; border-radius: 50%; } .d1 { background: #ff5f57; } .d2 { background: #febc2e; } .d3 { background: #28c840; }
  .title { margin-left: 14px; color: #8f8a80; font-size: 15px; }
  .body { padding: 22px 28px 26px; }
  .prompt { color: #8f8a80; } .cmd { color: #e6e1d8; font-weight: 700; }
  .out { margin-top: 10px; padding-left: 18px; border-left: 2px solid #3a3833; }
  .name { color: ${ORANGE.dark}; font-weight: 700; }
  .g { color: #5fc98a; font-weight: 700; } .r { color: #ff6b5e; font-weight: 700; } .b { color: #fff; font-weight: 700; }
  .c { color: ${ORANGE.dark}; } .u { color: ${ORANGE.dark}; text-decoration: underline; text-underline-offset: 4px; }
  </style><div class="wrap"><div class="win"><div class="bar"><span class="dot d1"></span><span class="dot d2"></span><span class="dot d3"></span><span class="title">claude</span></div>
  <div class="body"><div><span class="prompt">&gt; </span><span class="cmd">${esc(t.cmd)}</span></div>
  <div class="out"><div><span class="name">claudin:</span> ${paint(t.lines[0] as string)}</div>${t.lines.slice(1).map((l) => `<div>${paint(l)}</div>`).join('')}</div></div></div></div>`;
}

async function terminal(browser: Browser, dir: string, locale: Locale, out: string): Promise<void> {
  const file = join(dir, out.replace(/\.png$/, '.html'));
  writeFileSync(file, terminalHtml(locale));
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  await page.goto(`file://${file}`);
  await page.locator('.win').screenshot({ path: join(ASSETS, out), omitBackground: true });
  await ctx.close();
}

/**
 * "How it works": three lanes (you, ClaudIn on your computer, your Claude only after a yes), boxes and arrows at
 * fixed positions. Says plainly what leaves the computer: nothing from the plugin; with a yes, the excerpts your own
 * Claude reads.
 */
interface Flow {
  eyebrow: string; title: string; lanes: [string, string, string]; region: string; no: string; excerpts: string; notes: string; foot: string;
  boxes: [string, string][];
}

const FLOW: Record<Locale, Flow> = {
  en: {
    eyebrow: 'How ClaudIn works', title: 'Your history in. A report out. Nothing goes through us.',
    lanes: ['You', 'ClaudIn · on your computer', 'Your Claude · only after a yes'],
    region: 'AI insights · only with your yes', no: 'No', excerpts: 'Excerpts', notes: 'Notes',
    foot: 'The plugin makes no network calls. The only request that leaves is the one your own Claude makes, after your yes.',
    boxes: [
      ['Type /claudin', 'in Claude Code'],
      ['Read the history', 'Claude’s own files, read only. Nothing is changed.'],
      ['Count with a program', 'tokens, pace, safety. No AI, no guessing.'],
      ['Ask first', 'which days, how many conversations, an estimate in tokens'],
      ['Yes, No, Always, Never', 'No: the report comes without AI notes'],
      ['Trim your requests', 'only what you typed; keys and e-mails removed'],
      ['Your Claude reads it', 'the Claude you already use, on your own plan'],
      ['Check every answer', 'cut to size, shown as text. It never writes a number.'],
      ['Write the report', '~/.claudin/report.html, on your computer'],
      ['Open it in your browser', 'no server, no account'],
    ],
  },
  'pt-BR': {
    eyebrow: 'Como o ClaudIn funciona', title: 'Seu histórico entra. Um relatório sai. Nada passa por nós.',
    lanes: ['Você', 'ClaudIn · no seu computador', 'Seu Claude · só depois do sim'],
    region: 'Insights com IA · só com o seu sim', no: 'Não', excerpts: 'Trechos', notes: 'Notas',
    foot: 'O plugin não faz nenhuma conexão de rede. O único pedido que sai é o que o seu próprio Claude faz, depois do seu sim.',
    boxes: [
      ['Digite /claudin', 'no Claude Code'],
      ['Lê o histórico', 'os arquivos do próprio Claude, só leitura. Nada é alterado.'],
      ['Conta com um programa', 'tokens, ritmo, segurança. Sem IA, sem chute.'],
      ['Pergunta antes', 'quais dias, quantas conversas, estimativa em tokens'],
      ['Sim, Não, Sempre, Nunca', 'Não: relatório sem as notas da IA'],
      ['Recorta seus pedidos', 'só o que você digitou; chaves e e-mails removidos'],
      ['Seu Claude lê', 'o Claude que você já usa, no seu próprio plano'],
      ['Confere cada resposta', 'corta no tamanho, mostra como texto. Nunca escreve um número.'],
      ['Grava o relatório', '~/.claudin/report.html, no seu computador'],
      ['Abre no navegador', 'sem servidor, sem conta'],
    ],
  },
};

function flowHtml(locale: Locale): string {
  const f = FLOW[locale];
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const LANE = ['#7fd6e8', ORANGE.dark, '#b9a2ff'];
  const COL = [190, 520, 850];
  const W = 290, H = 96;
  // [lane, top] of each box, in the order of FLOW.boxes.
  const AT: [number, number][] = [[0, 160], [1, 280], [1, 410], [1, 580], [0, 710], [1, 840], [2, 710], [1, 970], [1, 1140], [0, 1140]];
  const box = (i: number) => { const [l, t] = AT[i]!; return { l, x: COL[l]! - W / 2, y: t, cx: COL[l]!, r: COL[l]! + W / 2, b: t + H, my: t + H / 2 }; };
  const B = AT.map((_, i) => box(i));
  const path = (d: string, cls = '') => `<path class="${cls}" d="${d}" marker-end="url(#a${cls.includes('ai') ? 'i' : ''})"/>`;
  const arrows = [
    path(`M${B[0]!.r},${B[0]!.my} H${B[1]!.cx} V${B[1]!.y - 2}`),
    path(`M${B[1]!.cx},${B[1]!.b} V${B[2]!.y - 2}`),
    path(`M${B[2]!.cx},${B[2]!.b} V${B[3]!.y - 2}`),
    path(`M${B[3]!.x},${B[3]!.my} H${B[4]!.cx} V${B[4]!.y - 2}`),
    path(`M${B[4]!.r},${B[4]!.my} H${B[5]!.cx} V${B[5]!.y - 2}`),
    path(`M${B[5]!.r},${B[5]!.my} H${B[6]!.cx - 60} V${B[6]!.b + 2}`, 'ai'),
    path(`M${B[6]!.cx + 60},${B[6]!.b} V${B[7]!.my} H${B[7]!.r + 2}`, 'ai'),
    path(`M${B[7]!.cx},${B[7]!.b} V${B[8]!.y - 2}`),
    path(`M${B[8]!.x},${B[8]!.my} H${B[9]!.r + 2}`),
    path(`M${B[4]!.cx},${B[4]!.b} V1100 H${B[8]!.x + 60} V${B[8]!.y - 2}`, 'no'),
  ].join('');
  const tag = (x: number, y: number, text: string, cls: string) => `<div class="tag ${cls}" style="left:${x}px;top:${y}px">${esc(text)}</div>`;
  const boxes = f.boxes.map(([t, s], i) => { const b = B[i]!; return `<div class="box l${b.l}" style="left:${b.x}px;top:${b.y}px"><div class="bt"><i></i>${esc(t)}</div><div class="bs">${esc(s)}</div></div>`; }).join('');
  return `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .flow { position: relative; width: 1040px; height: 1360px; box-sizing: border-box; border-radius: ${RADIUS}px; color: #f3ede4; font-family: ${FONT};
    background: radial-gradient(640px 320px at 100% 0%, rgba(232,135,95,.14), transparent 70%), #12110f; overflow: hidden; }
  .eyebrow { position: absolute; left: 56px; top: 44px; font: 700 15px/1 ${MONO}; letter-spacing: .2em; text-transform: uppercase; color: #8f877d; }
  h1 { position: absolute; left: 56px; top: 66px; margin: 0; width: 930px; font-size: 30px; white-space: nowrap; line-height: 1.1; font-weight: 800; letter-spacing: -.02em; }
  .lane { position: absolute; top: 132px; width: 330px; text-align: center; font: 700 13px/1 ${MONO}; letter-spacing: .16em; text-transform: uppercase; }
  .lane::before { content: '●  '; }
  .rule { position: absolute; top: 152px; left: 40px; right: 40px; height: 1px; background: #2c2925; }
  .sep { position: absolute; top: 152px; bottom: 130px; width: 1px; background: #211f1c; }
  .region { position: absolute; left: 30px; right: 30px; top: 540px; height: 556px; border: 1.5px dashed #5d4f8a; border-radius: 18px; background: rgba(185,162,255,.04); }
  .region span { position: absolute; left: 22px; top: 14px; font: 700 12px/1 ${MONO}; letter-spacing: .18em; text-transform: uppercase; color: #b9a2ff; }
  .box { position: absolute; width: ${W}px; height: ${H}px; box-sizing: border-box; padding: 16px 18px; border-radius: 14px; background: #1b1916; border: 1px solid; }
  .l0 { border-color: rgba(127,214,232,.45); } .l1 { border-color: rgba(232,135,95,.5); } .l2 { border-color: rgba(185,162,255,.55); background: #1d1a24; }
  .bt { font-size: 19px; font-weight: 750; display: flex; align-items: center; gap: 10px; }
  .bt i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .l0 .bt i { background: #7fd6e8; } .l1 .bt i { background: ${ORANGE.dark}; } .l2 .bt i { background: #b9a2ff; }
  .bs { margin-top: 7px; font-size: 14px; line-height: 1.35; color: #a59d93; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  path { fill: none; stroke: #77706a; stroke-width: 1.6; }
  path.ai { stroke: #b9a2ff; stroke-width: 2; }
  path.no { stroke: #77706a; stroke-dasharray: 5 5; }
  .tag { position: absolute; transform: translate(-50%, -50%); padding: 3px 8px; background: #12110f; font: 700 11px/1 ${MONO}; letter-spacing: .16em; text-transform: uppercase; color: #8f877d; }
  .tag.ai { color: #b9a2ff; }
  .foot { position: absolute; left: 56px; right: 56px; bottom: 50px; font: 15px/1.5 ${MONO}; color: #8f877d; }
  </style><div class="flow">
  <div class="eyebrow">${esc(f.eyebrow)}</div><h1>${esc(f.title).replace('ClaudIn', 'Claud<span style="color:' + ORANGE.dark + '">In</span>')}</h1>
  ${f.lanes.map((t, i) => `<div class="lane" style="left:${COL[i]! - 165}px;color:${LANE[i]}">${esc(t)}</div>`).join('')}
  <div class="rule"></div><div class="sep" style="left:355px"></div><div class="sep" style="left:685px"></div>
  <div class="region"><span>${esc(f.region)}</span></div>
  <svg viewBox="0 0 1040 1360"><defs>
    <marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:#77706a;stroke:none"/></marker>
    <marker id="ai" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:#b9a2ff;stroke:none"/></marker>
  </defs>${arrows}</svg>
  ${boxes}
  ${tag(B[6]!.cx - 60, (B[6]!.b + B[5]!.my) / 2, f.excerpts, 'ai')}${tag(B[6]!.cx + 60, (B[6]!.b + B[7]!.my) / 2 + 20, f.notes, 'ai')}${tag(B[4]!.cx, 1000, f.no, '')}
  <div class="foot">${esc(f.foot)}</div></div>`;
}

async function flow(browser: Browser, dir: string, locale: Locale, out: string): Promise<void> {
  const file = join(dir, out.replace(/\.png$/, '.html'));
  writeFileSync(file, flowHtml(locale));
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1100, height: 1400 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  await page.goto(`file://${file}`);
  await page.locator('.flow').screenshot({ path: join(ASSETS, out), omitBackground: true });
  await ctx.close();
}

mkdirSync(ASSETS, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'claudin-readme-'));
const browser = await chromium.launch({ executablePath: chromiumPath() });
try {
  await logo(browser, dir, false);
  await logo(browser, dir, true);
  for (const locale of ['en', 'pt-BR'] as const) for (const [c, out] of CARDS[locale]) await card(browser, dir, c, out);
  await terminal(browser, dir, 'en', 'terminal-en.png');
  await terminal(browser, dir, 'pt-BR', 'terminal-pt.png');
  await flow(browser, dir, 'en', 'how-it-works-en.png');
  await flow(browser, dir, 'pt-BR', 'como-funciona-pt.png');
  // Each picture uses the example that shows that part best, in the picture's language, with made-up AI notes.
  const page = (name: string, locale: Locale) => {
    const sub = join(dir, `${name}-${locale}`);
    mkdirSync(sub);
    return writeReport(sub, name, (x) => {
      (x as { locale: string }).locale = locale;
      mockAi(x, locale);
      // Made-up split of where the usage went, in line with this example's first action (48% in long conversations).
      if (name === 'savings') for (const per of x.periods) per.spend.whereItWent = { longConversationsPct: 48.2, rereadAfterPausePct: 9.6, helpersPct: 7.3, restPct: 34.9 };
    });
  };
  const pics: [string, Locale, string, boolean, string, (string | undefined)?, number?][] = [
    ['savings', 'en', '#home', true, 'report-en.png'],
    ['savings', 'en', '#actions', true, 'actions-en.png'],
    ['long-history', 'en', '#evolution', true, 'over-time-en.png'],
    ['red', 'en', '#safety', true, 'safety-en.png'],
    ['full', 'en', '#home', true, 'ai-week-en.png', '.ai-block'],
    ['full', 'en', '#asks', true, 'requests-en.png'],
    ['savings', 'en', '#spend', true, 'token-use-en.png', undefined, 1000],
    ['full', 'en', '#evolution', true, 'topics-en.png', '#evo-topics'],
    ['full', 'en', '#claude', true, 'claude-says-en.png'],
    ['savings', 'pt-BR', '#home', true, 'relatorio-pt.png'],
    ['savings', 'pt-BR', '#actions', true, 'acoes-pt.png'],
    ['long-history', 'pt-BR', '#evolution', true, 'evolucao-pt.png'],
    ['red', 'pt-BR', '#safety', true, 'seguranca-pt.png'],
    ['full', 'pt-BR', '#home', true, 'ia-semana-pt.png', '.ai-block'],
    ['full', 'pt-BR', '#asks', true, 'pedidos-pt.png'],
    ['savings', 'pt-BR', '#spend', true, 'uso-de-tokens-pt.png', undefined, 1000],
    ['full', 'pt-BR', '#evolution', true, 'assuntos-pt.png', '#evo-topics'],
    ['full', 'pt-BR', '#claude', true, 'claude-diz-pt.png'],
  ];
  const files = new Map<string, string>();
  for (const [name, locale, hash, dark, out, selector, height] of pics) {
    const key = `${name}-${locale}`;
    if (!files.has(key)) files.set(key, page(name, locale));
    await shot(browser, files.get(key) as string, hash, dark, out, selector, height);
  }
  // Where the usage went, with the AI's subjects right below; pace; repeated and risky requests.
  for (const locale of ['en', 'pt-BR'] as const) {
    const key = `full-${locale}`, rich = `savings-${locale}`;
    if (!files.has(key)) files.set(key, page('full', locale));
    if (!files.has(rich)) files.set(rich, page('savings', locale));
    const f = files.get(key) as string;
    await shotTwo(browser, files.get(rich) as string, '#spend', locale === 'en' ? 'where-topics-en.png' : 'para-onde-pt.png', '#spend-where', '#ai-i2');
    await shotTwo(browser, f, '#performance', locale === 'en' ? 'pace-en.png' : 'ritmo-pt.png', '#perf-rhythm', '#perf-time');
    await shot(browser, f, '#performance', true, locale === 'en' ? 'repeated-en.png' : 'repetidos-pt.png', '#ai-i4');
    await shot(browser, f, '#safety', true, locale === 'en' ? 'risky-en.png' : 'arriscados-pt.png', '#ai-i9');
  }
  console.log('README images written to', ASSETS);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
