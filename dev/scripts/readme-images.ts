// Development only: draws the README images into assets/, from the made-up report-ui/fixtures/ bundles,
// in a headless Chromium with the network off. Never from real history.
//
//   npx tsx scripts/readme-images.ts
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import { chromiumPath, writeReport } from './shot-report';

const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;

/** The wordmark: CLAUD from Claude, IN from insights. */
function logoHtml(dark: boolean): string {
  const ink = dark ? '#ecebe7' : '#1c1b19';
  const muted = dark ? '#8b877f' : '#8f8a80';
  const accent = dark ? '#8db7e4' : '#2d5b88';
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

/** One screen of the report, as a person sees it when the page opens. */
async function shot(browser: Browser, file: string, hash: string, dark: boolean, out: string): Promise<void> {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height: 860 }, colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`network: ${r.url().slice(0, 60)}`); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`file://${file}${hash}`);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(ASSETS, out) });
  await ctx.close();
  if (problems.length > 0) throw new Error(`${out}: ${problems.join(' | ')}`);
}

mkdirSync(ASSETS, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'claudin-readme-'));
const browser = await chromium.launch({ executablePath: chromiumPath() });
try {
  await logo(browser, dir, false);
  await logo(browser, dir, true);
  // Each picture uses the example that shows that part best; the English ones only switch the language.
  const page = (name: string, locale: 'en' | 'pt-BR') => {
    const sub = join(dir, `${name}-${locale}`);
    mkdirSync(sub);
    return writeReport(sub, name, (x) => { (x as { locale: string }).locale = locale; });
  };
  const pics: [string, 'en' | 'pt-BR', string, boolean, string][] = [
    ['savings', 'en', '#home', false, 'report-en.png'],
    ['savings', 'en', '#home', true, 'report-en-dark.png'],
    ['savings', 'en', '#actions', false, 'actions-en.png'],
    ['long-history', 'en', '#evolution', false, 'over-time-en.png'],
    ['red', 'en', '#safety', false, 'safety-en.png'],
    ['savings', 'pt-BR', '#home', false, 'relatorio-pt.png'],
    ['savings', 'pt-BR', '#home', true, 'relatorio-pt-escuro.png'],
    ['savings', 'pt-BR', '#actions', false, 'acoes-pt.png'],
    ['long-history', 'pt-BR', '#evolution', false, 'evolucao-pt.png'],
    ['red', 'pt-BR', '#safety', false, 'seguranca-pt.png'],
  ];
  const files = new Map<string, string>();
  for (const [name, locale, hash, dark, out] of pics) {
    const key = `${name}-${locale}`;
    if (!files.has(key)) files.set(key, page(name, locale));
    await shot(browser, files.get(key) as string, hash, dark, out);
  }
  console.log('README images written to', ASSETS);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
