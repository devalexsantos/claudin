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

/** The wordmark: CLAUD from Claude, IN from insights. */
function logoHtml(dark: boolean): string {
  const ink = dark ? '#ecebe7' : '#1c1b19';
  const muted = dark ? '#8b877f' : '#8f8a80';
  const accent = dark ? ORANGE.dark : ORANGE.light;
  return `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .logo { display: inline-flex; align-items: flex-start; padding: 28px 36px 24px; font-family: ${FONT}; }
  .part { display: flex; flex-direction: column; align-items: stretch; }
  .big { font-size: 132px; line-height: .9; font-weight: 800; letter-spacing: -.035em; color: ${ink}; padding: 0 2px; }
  .in .big { color: ${accent}; position: relative; padding-right: 30px; }
  .spark { position: absolute; right: 0; top: -6px; font-size: 34px; color: ${accent}; }
  .brace { height: 14px; margin: 14px 8px 0; border: 3px solid ${muted}; border-top: 0; border-radius: 0 0 10px 10px; }
  .in .brace { border-color: ${accent}; margin-right: 34px; }
  .label { margin-top: 10px; text-align: center; font: 500 26px/1 ${MONO}; color: ${ink}; letter-spacing: .02em; }
  .in .label { padding-right: 26px; }
  .ghost { color: ${muted}; }
  .label b { color: ${accent}; font-weight: 800; }
  </style><div class="logo">
    <div class="part"><span class="big">CLAUD</span><span class="brace"></span><span class="label">claud<span class="ghost">e</span></span></div>
    <div class="part in"><span class="big">IN<span class="spark">✦</span></span><span class="brace"></span><span class="label"><b>in</b><span class="ghost">sights</span></span></div>
  </div>`;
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
const AI_TEXT: Record<Locale, { topics: string[]; kinds: string[]; i1: [string, string]; repeated: [string, string]; notIt: string; half: [string, string]; vague: [string, string]; rule: string; risky: string; why: string; claude: string[] }> = {
  en: {
    topics: ['sign-in page', 'monthly report', 'invoices', 'settings'],
    kinds: ['something new', 'fixes', 'looks', 'data'],
    i1: ['A week spent on the sign-in page.', 'Six work days, most of them on the sign-in page and the monthly report. Two conversations stayed open for several days, and they carried most of the week’s usage.'],
    repeated: ['fix the sign-in button', 'sign-in page'],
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
    if (a.id === 'i4') a.items.forEach((x) => { x.label = t.repeated[0]; x.detail = t.repeated[1]; });
    if (a.id === 'i5') a.items.forEach((x) => { x.label = t.notIt; });
    if (a.id === 'i6') a.items.forEach((x) => { x.label = t.half[0]; x.detail = t.half[1]; });
    if (a.id === 'i7') a.items.forEach((x) => { x.label = t.vague[0]; x.detail = t.vague[1]; if ('why' in x.values) x.values['why'] = t.why; });
    if (a.id === 'i10') a.items.forEach((x, k) => { x.label = t.claude[k] ?? x.label; });
    if (a.id === 'i8') { a.items.forEach((x) => { x.label = t.rule; }); if (a.copyText) a.copyText = t.rule; }
    if (a.id === 'i9') a.items.forEach((x) => { x.label = t.risky; });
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
    'To turn on the AI analyses: {c:/claudin ai on}',
    'Report: {u:~/.claudin/report.html}'] },
  'pt-BR': { cmd: '/claudin global', lines: [
    '08/12 a 14/12 · todos os projetos desta máquina',
    'Uso de tokens {g:VERDE} · Ritmo {g:VERDE} · Segurança {r:VERMELHO}',
    '{b:Faça primeiro:} Confirmar antes de mexer em servidor',
    'Últimos 7 dias: 80 pedidos à IA · {b:3,4 milhões de tokens}',
    'Últimos 30 dias: 80 pedidos à IA · {b:3,4 milhões de tokens}',
    'Para ligar as análises com IA: {c:/claudin ai on}',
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

mkdirSync(ASSETS, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'claudin-readme-'));
const browser = await chromium.launch({ executablePath: chromiumPath() });
try {
  await logo(browser, dir, false);
  await logo(browser, dir, true);
  for (const locale of ['en', 'pt-BR'] as const) for (const [c, out] of CARDS[locale]) await card(browser, dir, c, out);
  await terminal(browser, dir, 'en', 'terminal-en.png');
  await terminal(browser, dir, 'pt-BR', 'terminal-pt.png');
  // Each picture uses the example that shows that part best, in the picture's language, with made-up AI notes.
  const page = (name: string, locale: Locale) => {
    const sub = join(dir, `${name}-${locale}`);
    mkdirSync(sub);
    return writeReport(sub, name, (x) => { (x as { locale: string }).locale = locale; mockAi(x, locale); });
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
  console.log('README images written to', ASSETS);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
