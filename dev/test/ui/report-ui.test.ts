/// <reference lib="dom" />
// Testes da interface do relatório (docs/09, seção 13), sobre o arquivo de verdade: o modelo gerado com um pacote de
// report-ui/fixtures/, aberto do disco num Chromium sem tela, com a rede desligada.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';
import { chromiumPath, writeReport } from '../../scripts/shot-report';
import { reportHtml } from '../../../plugins/claudin/src/report/html';
import type { ReportBundle } from '../../../plugins/claudin/src/report/bundle';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';

const FIX = fileURLToPath(new URL('../../../report-ui/fixtures/', import.meta.url));
const SRC = fileURLToPath(new URL('../../../report-ui/src/', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'claudin-ui-'));
let browser: Browser;

interface Opened { page: Page; problems: string[]; close: () => Promise<void> }

async function open(file: string, hash = '', o: { scheme?: 'light' | 'dark'; width?: number } = {}): Promise<Opened> {
  const ctx = await browser.newContext({ offline: true, colorScheme: o.scheme ?? 'light', viewport: { width: o.width ?? 1280, height: 900 } });
  const page = await ctx.newPage();
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file://')) problems.push(`rede ${r.url()}`); });
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) problems.push(`console ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`erro ${e.message}`));
  await page.goto(`file://${file}${hash ? `#${hash}` : ''}`);
  await page.waitForSelector('main, .banner', { timeout: 5000 });
  return { page, problems, close: () => ctx.close() };
}

const fixtures = readdirSync(FIX).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const load = (name: string) => JSON.parse(readFileSync(join(FIX, `${name}.json`), 'utf8')) as ReportBundle;

beforeAll(async () => { browser = await chromium.launch({ executablePath: chromiumPath() }); });
afterAll(async () => { await browser?.close(); });

describe('cada estado renderiza sem erro, sem rede e sem violar a política', () => {
  for (const name of fixtures) {
    test(name, async () => {
      const file = writeReport(dir, name);
      for (const hash of ['', 'actions', 'glossary', 'about']) {
        for (const scheme of ['light', 'dark'] as const) {
          const o = await open(file, hash, { scheme, width: scheme === 'dark' ? 390 : 1280 });
          expect(await o.page.locator('main h1').count(), `${name} #${hash}`).toBe(1);
          expect(o.problems, `${name} #${hash} ${scheme}`).toEqual([]);
          await o.close();
        }
      }
    }, 30_000);
  }
});

describe('Início', () => {
  test('três notas escritas, ações e o que não foi verificado', async () => {
    const b = load('red');
    const o = await open(writeReport(dir, 'red'));
    const cards = o.page.locator('.rating-card .rating');
    expect(await cards.count()).toBe(3);
    for (const t of await cards.allInnerTexts()) expect(['VERDE', 'AMARELO', 'VERMELHO', 'SEM NOTA']).toContain(t.trim());
    expect(await o.page.locator('#do-first .action').count()).toBe(Math.min(3, b.periods[0]!.actions.filter((a) => !a.following).length));
    expect(await o.page.locator('#not-verified li').count()).toBe(b.notVerified.length);
    await o.close();
  });
  test('quem tem plano: limite e tokens no cartão de Gasto, nenhum dólar na tela Início', async () => {
    const o = await open(writeReport(dir, 'full'));
    const text = await o.page.locator('main').innerText();
    expect(text).toContain('do limite da semana');
    expect(text).not.toMatch(/US\$|dólar/);
    expect(await o.page.locator('.progress[role="meter"]').count()).toBe(1);
    await o.close();
  });
  test('quem paga pelo uso: dólar no cartão de Gasto', async () => {
    const o = await open(writeReport(dir, 'full-usage'));
    expect(await o.page.locator('.rating-card').first().innerText()).toMatch(/US\$/);
    await o.close();
  });
  test('troca de período e de projeto: o endereço acompanha e a tela muda', async () => {
    const o = await open(writeReport(dir, 'projects'));
    const before = await o.page.locator('main .lede').first().innerText();
    await o.page.getByRole('button', { name: PT_BR['ui.period.30d'] }).click();
    await o.page.waitForFunction(() => location.hash.includes('p=30d'));
    await expect.poll(() => o.page.locator('main .lede').first().innerText()).not.toBe(before);
    await expect.poll(() => o.page.getByRole('button', { name: PT_BR['ui.period.30d'] }).getAttribute('aria-pressed')).toBe('true');
    const select = o.page.locator('select.select');
    const values = await select.locator('option').evaluateAll((os) => os.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
    expect(values.length).toBeGreaterThan(1);
    await select.selectOption(values[0]!);
    await o.page.waitForFunction((v) => location.hash.includes(`proj=${v}`), values[0]);
    await o.page.reload();
    expect(await o.page.evaluate(() => location.hash)).toContain('p=30d');
    expect(await o.page.locator('select.select').inputValue()).toBe(values[0]);
    await o.close();
  });
});

describe('Sobre', () => {
  test('uso fora das conversas (D35): três linhas, em tokens para quem tem plano e em dólar para quem paga pelo uso', async () => {
    const plan = await open(writeReport(dir, 'full'), 'about');
    const t = await plan.page.locator('#about-side').innerText();
    expect(t).toContain(PT_BR['ui.about.side.claudin']);
    expect(t).toContain(PT_BR['ui.about.side.compaction']);
    expect(t).toContain(PT_BR['ui.about.side.plugin']);
    expect(t).toContain('tokens');
    expect(t).not.toMatch(/US\$/);
    await plan.close();
    const usage = await open(writeReport(dir, 'full-usage'), 'about');
    expect(await usage.page.locator('#about-side').innerText()).toMatch(/US\$/);
    await usage.close();
    const none = await open(writeReport(dir, 'red'), 'about');
    expect(await none.page.locator('#about-side').count()).toBe(0);
    await none.close();
  });
});

describe('movimento (docs/09, seção 7)', () => {
  test('com menos movimento, nada anima e o número aparece pronto', async () => {
    const ctx = await browser.newContext({ offline: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`file://${writeReport(dir, 'full')}`);
    await page.waitForSelector('main h1');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(await page.locator('.progress-labels span[aria-hidden="true"]').first().innerText()).toContain('62%');
    await ctx.close();
  });
  test('sem preferência: tudo termina em até 1 s, nada em laço, número final escrito e o cartão não muda de lugar', async () => {
    const o = await open(writeReport(dir, 'full'));
    const card = o.page.locator('.rating-card').first();
    await card.scrollIntoViewIfNeeded();
    await o.page.waitForTimeout(700);
    const before = await card.boundingBox();
    await card.hover();
    await o.page.waitForTimeout(1000);
    expect(await card.boundingBox()).toEqual(before);
    const left = await o.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSAnimation).animationName ?? 'x'));
    expect(left).toEqual([]);
    expect(await o.page.locator('.progress-labels span[aria-hidden="true"]').first().innerText()).toContain('62%');
    expect(await o.page.locator('.progress-labels .sr-only').first().innerText()).toContain('62%');
    await o.close();
  });
});

describe('blocos de IA', () => {
  test('todo texto vindo de ai fica dentro de um bloco com o selo; nenhum bloco de IA tem nota', async () => {
    const b = load('full');
    const o = await open(writeReport(dir, 'full'));
    const i1 = b.ai.analyses.find((a) => a.id === 'i1');
    expect(i1?.body).toBeTruthy();
    const inAi = await o.page.locator('[data-ai="true"]').allInnerTexts();
    expect(inAi.join('\n')).toContain(i1!.body!);
    const outside = await o.page.evaluate(() => { const c = document.querySelector('main')!.cloneNode(true) as HTMLElement; c.querySelectorAll('[data-ai="true"]').forEach((x) => x.remove()); return c.innerText; });
    expect(outside).not.toContain('RESPOSTA-SEMANA-MENTIRA');
    for (const blk of await o.page.locator('[data-ai="true"]').all()) {
      expect(await blk.locator('.ai-badge').count()).toBe(1);
      expect(await blk.locator('.rating').count()).toBe(0);
    }
    await o.close();
  });
  test('analisando: esqueleto e recarga agendada; pronto: nenhuma recarga', async () => {
    const run = await open(writeReport(dir, 'ai-running'));
    expect(await run.page.locator('[data-ai="true"] .skeleton').count()).toBe(1);
    await run.page.waitForFunction(() => location.hash.includes('r=1'), null, { timeout: 8000 });
    await run.close();
    const ready = await open(writeReport(dir, 'full'));
    await ready.page.waitForTimeout(5600);
    expect(await ready.page.evaluate(() => location.hash)).not.toContain('r=');
    await ready.close();
  }, 20_000);
  test('desligado, bloqueado e anônimo: nenhum texto de IA', async () => {
    for (const name of ['ai-off', 'ai-blocked', 'anonymous']) {
      const o = await open(writeReport(dir, name));
      expect(await o.page.locator('main').innerText(), name).not.toContain('RESPOSTA-SEMANA-MENTIRA');
      await o.close();
    }
  });
});

describe('arquivo e isolamento', () => {
  test('sem o marcador de fim, a página se recarrega; com ele, não', async () => {
    const html = reportHtml(load('full'));
    const cut = join(dir, 'cut.html');
    writeFileSync(cut, html.slice(0, Math.floor(html.length * 0.9)));
    const o = await open(cut).catch(() => null);
    const ctx = await browser.newContext({ offline: true });
    const page = await ctx.newPage();
    let loads = 0;
    page.on('load', () => { loads += 1; });
    await page.goto(`file://${cut}`);
    await page.waitForTimeout(2500);
    expect(loads).toBeGreaterThan(1);
    await ctx.close();
    await o?.close();
  }, 15_000);
  test('nome hostil no pacote não executa nada nem quebra a página', async () => {
    const b = load('projects');
    const p = b.periods[0]!;
    if (p.projects[0]) p.projects[0].name = '</script><img src=x onerror="window.__pwn=1"><!-- ';
    const file = join(dir, 'hostile.html');
    writeFileSync(file, reportHtml(b));
    const o = await open(file);
    expect(await o.page.evaluate(() => (window as unknown as { __pwn?: number }).__pwn)).toBeUndefined();
    expect(await o.page.locator('main h1').count()).toBe(1);
    expect(o.problems).toEqual([]);
    await o.close();
  });
  test('código da interface: nenhum pedido de rede e nenhum armazenamento do navegador', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
    walk(SRC);
    for (const f of files.filter((x) => /\.(tsx?|css)$/.test(x))) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB|https?:\/\//);
    }
  });
  test('nenhum texto de tela fora do catálogo: JSX sem texto literal nas seções e componentes do relatório', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
    walk(SRC);
    for (const f of files.filter((x) => x.endsWith('.tsx') && !/reference|dev\.tsx/.test(x))) {
      const s = readFileSync(f, 'utf8');
      // Texto entre > e < que tenha letra: texto literal em JSX.
      const literal = [...s.matchAll(/>([^<>{}\n]*[A-Za-zÀ-ú]{2,}[^<>{}\n]*)</g)].map((m) => m[1]!.trim()).filter((t) => t !== '' && t !== 'ClaudIn' && !/^[\s·]*$/.test(t) && !/=>|&&|\?|\)\s*\{|\bconst\b|\breturn\b/.test(t));
      expect(literal, f).toEqual([]);
    }
  });
  test('cópia: os botões levam exatamente o comando com o número da ação', async () => {
    const o = await open(writeReport(dir, 'red'), 'actions');
    const labels = await o.page.locator('.action[open] .copy-row .btn').allInnerTexts();
    expect(labels.map((x) => x.trim())).toContain('/claudin done 1');
    await o.close();
  });
});
