// Development only: opens the report built from a report-ui/fixtures/ bundle in a headless Chromium, with the network
// off, and saves screenshots. Counts network requests, errors and isolation policy violations.
//
//   npx tsx scripts/shot-report.ts <output folder> [fixture ...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { reportHtml } from '../../plugins/claudin/src/report/html';
import type { ReportBundle } from '../../plugins/claudin/src/report/bundle';

const FIX = fileURLToPath(new URL('../../report-ui/fixtures/', import.meta.url));

export function chromiumPath(): string {
  // Playwright's cache: PLAYWRIGHT_BROWSERS_PATH if set, else the macOS or the Linux default.
  const bases = [process.env['PLAYWRIGHT_BROWSERS_PATH'], join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')]
    .filter((b): b is string => !!b && existsSync(b));
  const dirs = bases.flatMap((base) => readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(base, d)));
  for (const d of dirs) {
    for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-mac/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell']) {
      const p = join(d, sub);
      if (existsSync(p)) return p;
    }
  }
  throw new Error('headless Chromium not found in the Playwright cache');
}

export function writeReport(dir: string, name: string, mutate?: (b: ReportBundle) => void): string {
  const b = JSON.parse(readFileSync(join(FIX, `${name}.json`), 'utf8')) as ReportBundle;
  mutate?.(b);
  const file = join(dir, `${name}.html`);
  writeFileSync(file, reportHtml(b));
  return file;
}

/** Reference page (decision D3): separate build, with the script and the style inlined so it opens from disk. */
export function writeReference(dir: string): string {
  const ui = fileURLToPath(new URL('../../report-ui/', import.meta.url));
  execFileSync('npx', ['vite', 'build', '--config', 'vite.reference.config.ts', '--logLevel', 'error'], { cwd: ui, stdio: 'inherit' });
  const d = join(ui, 'dist-reference');
  let html = readFileSync(join(d, 'reference.html'), 'utf8');
  html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_m, src: string) => `<script type="module">${readFileSync(join(d, src), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`);
  html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_m, href: string) => `<style>${readFileSync(join(d, href), 'utf8')}</style>`);
  const file = join(dir, 'reference.html');
  writeFileSync(file, html);
  return file;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[3] === '--reference') {
  const out = process.argv[2] ?? '/tmp';
  mkdirSync(out, { recursive: true });
  const file = writeReference(out);
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1600, height: 1000 }, colorScheme: 'light', deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 160)); });
  await page.goto(`file://${file}`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(out, 'reference.png'), fullPage: true });
  console.log('reference', problems.length === 0 ? 'ok' : problems.join(' | '), file);
  await browser.close();
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2] ?? '/tmp';
  const names = process.argv.slice(3).length > 0 ? process.argv.slice(3) : ['full'];
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  for (const name of names) {
    const file = writeReport(out, name);
    for (const [label, viewport, scheme] of [['desk-light', { width: 1280, height: 900 }, 'light'], ['desk-dark', { width: 1280, height: 900 }, 'dark'], ['phone-light', { width: 390, height: 844 }, 'light']] as const) {
      const ctx = await browser.newContext({ offline: true, viewport, colorScheme: scheme, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const problems: string[] = [];
      page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`network: ${r.url().slice(0, 60)}`); });
      page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 160)}`); });
      page.on('pageerror', (e) => problems.push(`error: ${e.message.slice(0, 160)}`));
      for (const hash of process.env['HASHES']?.split(',') ?? ['']) {
        await page.goto(`file://${file}${hash ? `#${hash}` : ''}`);
        await page.waitForTimeout(900);
        await page.screenshot({ path: join(out, `${name}-${label}${hash ? `-${hash.replace(/[^a-z0-9]/gi, '_')}` : ''}.png`), fullPage: true });
      }
      console.log(name, label, problems.length === 0 ? 'ok' : problems.join(' | '));
      await ctx.close();
    }
  }
  await browser.close();
}
