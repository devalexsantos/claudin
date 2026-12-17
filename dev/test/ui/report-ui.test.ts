/// <reference lib="dom" />
// Report UI tests (docs/09, section 13), on the real file: the generated template with a bundle from
// report-ui/fixtures/, opened from disk in a headless Chromium, with the network off.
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
import { SECTIONS } from '../../../report-ui/src/route';
import { comparePeriods, readyRanges } from '../../../plugins/claudin/src/report/compare';
import { tokensChangeText } from '../../../plugins/claudin/src/report/compare-text';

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

describe('each state renders without error, without network and without violating the policy', () => {
  // The loading page (D38) has no sections: its own tests below cover it, under the same policy.
  for (const name of fixtures.filter((f) => f !== 'ai-loading')) {
    test(name, async () => {
      const file = writeReport(dir, name);
      for (const scheme of ['light', 'dark'] as const) {
        const o = await open(file, '', { scheme, width: scheme === 'dark' ? 390 : 1280 });
        for (const hash of SECTIONS) {
          await o.page.evaluate((h) => { location.hash = h; }, hash);
          await o.page.waitForFunction((h) => document.querySelector('main .section, main .empty') !== null && location.hash.startsWith(`#${h}`), hash);
          expect(await o.page.locator('main h1').count(), `${name} #${hash}`).toBe(1);
          // Every chart has a name and an equivalent table (docs/09, section 5, rule 3).
          expect(await o.page.locator('main figure:not([aria-label])').count(), `${name} #${hash} figura sem nome`).toBe(0);
          expect(await o.page.locator('main figure').count(), `${name} #${hash}`).toBe(await o.page.locator('main figure:has(table)').count());
        }
        expect(o.problems, `${name} ${scheme}`).toEqual([]);
        await o.close();
      }
    }, 60_000);
  }
});

describe('Home', () => {
  test('three written grades, actions and what was not checked', async () => {
    const b = load('red');
    const o = await open(writeReport(dir, 'red'));
    const cards = o.page.locator('.rating-card .rating');
    expect(await cards.count()).toBe(3);
    for (const t of await cards.allInnerTexts()) expect(['VERDE', 'AMARELO', 'VERMELHO', 'SEM NOTA']).toContain(t.trim());
    expect(await o.page.locator('#do-first .action').count()).toBe(Math.min(3, b.periods[0]!.actions.filter((a) => !a.following).length));
    expect(await o.page.locator('#not-verified li').count()).toBe(b.notVerified.length);
    await o.close();
  });
  test('plan users: limit and tokens on the usage card, no dollars on the Home screen', async () => {
    const o = await open(writeReport(dir, 'full'));
    const text = await o.page.locator('main').innerText();
    expect(text).toContain('do limite da semana');
    expect(text).not.toMatch(/US\$|dólar/);
    expect(await o.page.locator('.progress[role="meter"]').count()).toBe(1);
    await o.close();
  });
  test('pay-as-you-go: tokens on the Token usage card, no dollars (D36)', async () => {
    const o = await open(writeReport(dir, 'full-usage'));
    const card = await o.page.locator('.rating-card').first().innerText();
    expect(card).toContain(PT_BR['pillar.spend'].toUpperCase());
    expect(card).not.toMatch(/US\$/);
    await o.close();
  });
  test('token savings (D36): possible at the top of Home, with the action link; achieved with before and after', async () => {
    const o = await open(writeReport(dir, 'savings'));
    const hero = o.page.locator('#savings');
    await expect.poll(() => hero.innerText()).toContain('Dá para economizar pelo menos 32% do seu uso');
    expect(await hero.innerText()).toContain('Uma conversa por tarefa');
    await hero.getByRole('link').click();
    await o.page.waitForFunction(() => location.hash.startsWith('#actions'));
    expect(o.problems).toEqual([]);
    await o.close();
    const l = await open(writeReport(dir, 'long-history'));
    const t = await l.page.locator('#savings').innerText();
    expect(t).toContain(PT_BR['ui.save.none']);
    expect(t).toMatch(/o uso por dia de trabalho caiu 87%: de .+ tokens para .+ tokens/);
    await l.close();
    const n = await open(writeReport(dir, 'full'));
    expect(await n.page.locator('#savings').innerText()).toContain(PT_BR['ui.save.none']);
    await n.close();
  });
  test('switching period and project: the address follows and the screen changes', async () => {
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

describe('About', () => {
  test('usage outside conversations (D35): three lines, in tokens for everyone (D36)', async () => {
    const plan = await open(writeReport(dir, 'full'), 'about');
    const t = await plan.page.locator('#about-side').innerText();
    expect(t).toContain(PT_BR['ui.about.side.claudin']);
    expect(t).toContain(PT_BR['ui.about.side.compaction']);
    expect(t).toContain(PT_BR['ui.about.side.plugin']);
    expect(t).toContain('tokens');
    expect(t).not.toMatch(/US\$/);
    await plan.close();
    const usage = await open(writeReport(dir, 'full-usage'), 'about');
    expect(await usage.page.locator('#about-side').innerText()).not.toMatch(/US\$/);
    await usage.close();
    const none = await open(writeReport(dir, 'red'), 'about');
    expect(await none.page.locator('#about-side').count()).toBe(0);
    await none.close();
  });
});

describe('motion (docs/09, section 7)', () => {
  test('with reduced motion, nothing animates and the number appears ready', async () => {
    const ctx = await browser.newContext({ offline: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`file://${writeReport(dir, 'full')}`);
    await page.waitForSelector('main h1');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(await page.locator('.progress-labels span[aria-hidden="true"]').first().innerText()).toContain('62%');
    await ctx.close();
  });
  test('no preference: everything ends within 1 s, nothing loops, final number written and the card does not move', async () => {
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

describe('AI blocks', () => {
  test('all text from ai stays inside a block with the badge; no AI block has a grade', async () => {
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
  test('D38 loading page: the spinner and the progress, reloading by itself while the plugin writes', async () => {
    const b = load('ai-loading');
    b.ai.progress = { done: 3, total: 10, updatedAt: new Date().toISOString() };
    const file = join(dir, 'loading.html');
    writeFileSync(file, reportHtml(b));
    const o = await open(file);
    let loads = 0;
    o.page.on('load', () => { loads += 1; });
    expect(await o.page.locator('.spinner').count()).toBe(1);
    const text = await o.page.locator('main').innerText();
    expect(text).toContain('Lendo 3 de 10 conversas…');
    expect(text).toContain('Não feche o Claude Code enquanto isso. Você pode continuar usando normalmente.');
    expect(text).toContain('Conversas de 15/11 a 14/12.');
    expect(await o.page.locator('nav, [data-ai="true"]').count()).toBe(0);
    await o.page.waitForTimeout(5000);
    expect(loads).toBeGreaterThan(0);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('D38 loading page: 2 minutes with no new write, "the reading stopped" and no more reloads', async () => {
    const b = load('ai-loading');
    b.ai.progress = { done: 3, total: 10, updatedAt: new Date(Date.now() - 3 * 60_000).toISOString() };
    const file = join(dir, 'stopped.html');
    writeFileSync(file, reportHtml(b));
    const o = await open(file);
    let loads = 0;
    o.page.on('load', () => { loads += 1; });
    expect(await o.page.locator('main').innerText()).toContain('A leitura parou. Talvez o Claude Code tenha sido fechado. Rode /claudin de novo: ela continua de onde parou.');
    expect(await o.page.locator('.spinner').count()).toBe(0);
    await o.page.waitForTimeout(5000);
    expect(loads).toBe(0);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('D38 "No, this time" and "Never": each AI block says why it is empty, with no AI text and no copy row', async () => {
    for (const [name, note] of [['ai-skipped', 'Insights com IA não gerados desta vez, por sua escolha.'], ['ai-off', 'Insights com IA desligados. Para ligar: /claudin config.']] as const) {
      const o = await open(writeReport(dir, name));
      for (const hash of ['home', 'spend', 'performance', 'asks', 'claude']) {
        await o.page.evaluate((h) => { location.hash = h; }, hash);
        await o.page.waitForFunction((h) => location.hash === `#${h}`, hash);
        const blocks = await o.page.locator('[data-ai="true"]').all();
        for (const blk of blocks) {
          expect(await blk.innerText(), `${name} #${hash}`).toContain(note);
          expect(await blk.locator('.copy-row').count()).toBe(0);
        }
      }
      expect(await o.page.locator('main').innerText()).not.toContain('RESPOSTA-SEMANA-MENTIRA');
      await o.close();
    }
  });
  test('D39: the first findings, "Showing 5 of 7", see all, and the per-conversation line', async () => {
    const file = writeReport(dir, 'full', (b) => {
      b.ai.perConversation = 5;
      for (const a of b.ai.analyses) {
        if (a.id !== 'i4') continue;
        a.state = 'ready';
        a.items = Array.from({ length: 7 }, (_, k) => ({ code: null, label: `pedido inventado ${k}`, detail: 'login', values: { times: 2 }, returned: false }));
      }
    });
    const o = await open(file, 'performance');
    await o.page.waitForFunction(() => document.querySelector('#ai-i4') !== null);
    const block = o.page.locator('#ai-i4');
    expect(await block.locator('.ai-item:visible').count()).toBe(5);
    expect(await block.innerText()).toContain('Mostrando 5 de 7.');
    expect(await block.innerText()).toContain('A IA anota até 5 pedidos repetidos por conversa. Para anotar mais, mude em /claudin config.');
    await block.getByRole('button', { name: 'ver todos (7)' }).click();
    expect(await block.locator('.ai-item:visible').count()).toBe(7);
    expect(await block.innerText()).toContain('Mostrando 7 de 7.');
    await block.getByRole('button', { name: 'mostrar menos' }).click();
    expect(await block.locator('.ai-item:visible').count()).toBe(5);
    // On paper every finding is there.
    await o.page.emulateMedia({ media: 'print' });
    expect(await block.locator('.ai-item:visible').count()).toBe(7);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('D39: kind of work shows every kind with usage, and the shares add up to 100%', async () => {
    const parts = [40, 20, 12, 10, 8, 6, 4, 0];
    const file = writeReport(dir, 'full', (b) => {
      for (const a of b.ai.analyses) {
        if (a.id !== 'i3') continue;
        a.state = 'ready';
        a.items = parts.map((pct, k) => ({ code: null, label: `tipo inventado ${k}`, detail: null, values: { pct, usd: 1, sessions: 1 }, returned: false }));
      }
    });
    const o = await open(file, 'spend');
    await o.page.waitForFunction(() => document.querySelector('#ai-i3') !== null);
    const text = await o.page.locator('#ai-i3').innerText();
    for (let k = 0; k < 7; k += 1) expect(text).toContain(`tipo inventado ${k}`);
    expect(text).not.toContain('tipo inventado 7');
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('every point shows its value on hover and with the arrows, not only the last one', async () => {
    const o = await open(writeReport(dir, 'long-history'), 'evolution');
    await o.page.waitForSelector('main .chart-scrub');
    const area = o.page.locator('main .chart-scrub').first();
    await area.scrollIntoViewIfNeeded();
    const box = (await area.boundingBox())!;
    await o.page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
    await expect.poll(() => o.page.locator('.chart-tip').count()).toBe(1);
    expect(await o.page.locator('.chart-tip').innerText()).toMatch(/^\d{2}\/\d{2}: .+/);
    await o.page.mouse.move(0, 0);
    await expect.poll(() => o.page.locator('.chart-tip').count()).toBe(0);
    // Keyboard: focus starts on the last point; the arrow goes back one.
    await area.focus();
    const last = await o.page.locator('.chart-tip').innerText();
    await o.page.keyboard.press('ArrowLeft');
    expect(await o.page.locator('.chart-tip').innerText()).not.toBe(last);
    expect(await o.page.locator('.chart-tip-live').first().innerText()).toBe(await o.page.locator('.chart-tip').innerText());
    // Bars too.
    await o.page.evaluate(() => { location.hash = 'spend'; });
    const bars = o.page.locator('main svg .bar').first().locator('xpath=ancestor::div[contains(@class,"chart-scrub")][1]');
    await bars.scrollIntoViewIfNeeded();
    await bars.hover({ position: { x: 20, y: 60 } });
    await expect.poll(() => o.page.locator('.chart-tip').count()).toBe(1);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('risky requests: "uma vez" for one, and the project name when the same kind is in two projects', async () => {
    const file = writeReport(dir, 'full', (b) => {
      // A second, made-up project, so the same kind shows up in two.
      for (const per of b.periods) per.projects.push({ ...per.projects[0]!, id: 'beef0001', name: 'loja-inventada' });
      const ids = b.periods[0]!.projects.map((x) => x.id);
      for (const a of b.ai.analyses) {
        if (a.id !== 'i9') continue;
        a.state = 'ready';
        a.items = [
          { code: null, label: 'pedir para apagar', detail: null, values: { count: 1, project: ids[0]! }, returned: false },
          { code: null, label: 'pedir para apagar', detail: null, values: { count: 3, project: ids[1]! }, returned: false },
        ];
      }
    });
    const o = await open(file, 'safety');
    await o.page.waitForFunction(() => document.querySelector('#ai-i9') !== null);
    const rows = await o.page.locator('#ai-i9 .ai-item').allInnerTexts();
    expect(rows[0]).toMatch(/^uma vez: pedir para apagar · \S+/);
    expect(rows[1]).toMatch(/^3 vezes: pedir para apagar · loja-inventada/);
    expect(rows[0]).not.toBe(rows[1]);
    expect(rows.join()).not.toContain('1 vezes');
    await o.close();
  }, 20_000);
  test('plan limit: the session and the week as they are now, when they were read, and no history line', async () => {
    const o = await open(writeReport(dir, 'full'), 'spend');
    await o.page.waitForFunction(() => document.querySelector('#spend-plan') !== null);
    const block = o.page.locator('#spend-plan');
    const text = await block.innerText();
    expect(text).toContain('Sessão atual (5 horas)');
    expect(text).toContain('Semana atual');
    expect(text).toContain('34% usado');
    expect(text).toContain('62% usado');
    expect(text).toMatch(/Lido em 14\/12, \d{1,2}h\d{2}\./);
    // The whole-account sentence only in a one-project report.
    expect(text).not.toContain('não só este projeto');
    const one = await open(writeReport(dir, 'full', (b) => { b.scope = { ...b.scope, kind: 'project' } as typeof b.scope; }), 'spend');
    await one.page.waitForFunction(() => document.querySelector('#spend-plan') !== null);
    expect(await one.page.locator('#spend-plan').innerText()).toContain('Vale para a sua conta toda, não só este projeto.');
    await one.close();
    expect(text).not.toContain('guardado');
    expect(await block.locator('[role="meter"]').count()).toBe(2);
    expect(await block.locator('figure').count()).toBe(0);
    await o.page.evaluate(() => { location.hash = 'evolution'; });
    await o.page.waitForFunction(() => location.hash === '#evolution');
    expect(await o.page.locator('#evo-plan').count()).toBe(0);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 20_000);
  test('off, blocked and anonymous: no AI text', async () => {
    for (const name of ['ai-off', 'ai-blocked', 'anonymous']) {
      const o = await open(writeReport(dir, name));
      expect(await o.page.locator('main').innerText(), name).not.toContain('RESPOSTA-SEMANA-MENTIRA');
      await o.close();
    }
  });
});

describe('file and isolation', () => {
  test('without the end marker, the page reloads; with it, it does not', async () => {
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
  test('a hostile name in the bundle runs nothing and does not break the page', async () => {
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
  test('UI code: no network request and no browser storage', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
    walk(SRC);
    for (const f of files.filter((x) => /\.(tsx?|css)$/.test(x))) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|document\.cookie|indexedDB|https?:\/\//);
    }
  });
  test('no screen text outside the catalog: no literal JSX text in the report sections and components', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
    walk(SRC);
    for (const f of files.filter((x) => x.endsWith('.tsx') && !/reference|dev\.tsx/.test(x))) {
      const s = readFileSync(f, 'utf8');
      // Text between > and < that has letters: literal text in JSX.
      const literal = [...s.matchAll(/>([^<>{}\n]*[A-Za-zÀ-ú]{2,}[^<>{}\n]*)</g)].map((m) => m[1]!.trim()).filter((t) => t !== '' && t !== 'ClaudIn' && !/^[\s·]*$/.test(t) && !/=>|&&|\?|\)\s*\{|\bconst\b|\breturn\b/.test(t));
      expect(literal, f).toEqual([]);
    }
  });
  test('copy: the buttons carry exactly the command with the action number', async () => {
    const o = await open(writeReport(dir, 'red'), 'actions');
    const labels = await o.page.locator('.action[open] .copy-row .btn').allInnerTexts();
    expect(labels.map((x) => x.trim())).toContain('/claudin done 1');
    await o.close();
  });
});

describe('M10 sections', () => {
  /** Replaces the clipboard with a recorder, to read what the button copied. */
  async function copied(page: Page, button: ReturnType<Page['locator']>): Promise<string> {
    await page.evaluate(() => { (window as unknown as { __c: string }).__c = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => { (window as unknown as { __c: string }).__c = t; return Promise.resolve(); } } }); });
    await button.click();
    return page.evaluate(() => (window as unknown as { __c: string }).__c);
  }

  test('menu: Usage, Pace and Safety with the grade word, same as on the card', async () => {
    const b = load('red');
    const o = await open(writeReport(dir, 'red'));
    for (const [sec, pillar] of [['spend', 'spend'], ['performance', 'performance'], ['safety', 'safety']] as const) {
      const word = PT_BR[`rating.${b.periods[0]!.ratings[pillar].rating}`];
      expect(await o.page.locator(`.nav a[href^="#${sec}"] .rword`).innerText()).toBe(word);
    }
    await o.close();
  });

  test('D36: tokens for everyone; dollars only in "see details" of Token usage and in About, in every section', async () => {
    for (const name of ['full', 'full-usage', 'savings']) {
      const o = await open(writeReport(dir, name), 'home');
      for (const hash of SECTIONS) {
        if (hash === 'about' || hash === 'glossary') continue;
        await o.page.evaluate((h) => { location.hash = h; }, hash);
        await o.page.waitForFunction((h) => location.hash.startsWith(`#${h}`) && document.querySelector('main h1') !== null, hash);
        const outside = await o.page.evaluate(() => { const c = document.querySelector('main')!.cloneNode(true) as HTMLElement; c.querySelector('#spend-details')?.remove(); return c.innerText; });
        expect(outside, `${name} #${hash}`).not.toMatch(/US\$|\$\d/);
      }
      await o.page.evaluate(() => { location.hash = 'spend'; });
      await o.page.waitForSelector('#spend-total');
      expect(await o.page.locator('#spend-total').innerText(), name).toContain('tokens');
      expect(await o.page.locator('#spend-details').evaluate((e) => e.textContent ?? ''), name).toMatch(/US\$/);
      await o.close();
    }
  });

  test('AI text only inside a badged block in every section; "don\'t show again" and "turn off" copy the right command', async () => {
    const b = load('full');
    const i4 = b.ai.analyses.find((a) => a.id === 'i4' && a.period === b.defaultPeriod)!;
    const i8 = b.ai.analyses.find((a) => a.id === 'i8')!;
    const o = await open(writeReport(dir, 'full'), 'performance');
    for (const [hash, text] of [['performance', i4.items[0]!.label], ['asks', i8.items[0]!.label]] as const) {
      await o.page.evaluate((h) => { location.hash = h; }, hash);
      await o.page.waitForFunction((h) => location.hash === `#${h}`, hash);
      await o.page.waitForSelector('[data-ai="true"]');
      expect((await o.page.locator('[data-ai="true"]').allInnerTexts()).join('\n')).toContain(text);
      const outside = await o.page.evaluate(() => { const c = document.querySelector('main')!.cloneNode(true) as HTMLElement; c.querySelectorAll('[data-ai="true"]').forEach((x) => x.remove()); return c.innerText; });
      expect(outside).not.toContain(text);
      for (const blk of await o.page.locator('[data-ai="true"]').all()) expect(await blk.locator('.ai-badge').count()).toBe(1);
    }
    await o.page.evaluate(() => { location.hash = 'performance'; });
    await o.page.waitForSelector('#ai-i4');
    expect(await copied(o.page, o.page.locator('#ai-i4 .ai-item .btn').first())).toBe(`/claudin hide ${i4.items[0]!.code}`);
    expect(await copied(o.page, o.page.locator('#ai-i4 > .copy-row .btn'))).toBe('/claudin ai off I4');
    await o.close();
  });

  test('shareable version: no AI block in the sections; Your requests explains how to turn it on', async () => {
    const o = await open(writeReport(dir, 'anonymous'));
    for (const hash of ['spend', 'performance', 'safety', 'asks', 'evolution', 'claude']) {
      await o.page.evaluate((h) => { location.hash = h; }, hash);
      await o.page.waitForFunction((h) => location.hash === `#${h}`, hash);
      expect(await o.page.locator('[data-ai="true"]').count(), `anonymous #${hash}`).toBe(0);
    }
    await o.close();
    const off = await open(writeReport(dir, 'ai-off'), 'asks');
    expect(await off.page.locator('main .paste').innerText()).toBe('/claudin ai on');
    await off.close();
  });

  test('with a project chosen, a block that only exists for all projects shows a notice', async () => {
    const b = load('projects');
    const id = b.periods.find((p) => p.id === b.defaultPeriod)!.projects[0]!.id;
    const o = await open(writeReport(dir, 'projects'), `spend?proj=${id}`);
    expect(await o.page.locator('#spend-where').innerText()).toContain(PT_BR['ui.allProjects']);
    expect(await o.page.locator('#spend-total').count()).toBe(1);
    await o.close();
  });

  test('Safety: fixed footer and no key value', async () => {
    const o = await open(writeReport(dir, 'red'), 'safety');
    expect(await o.page.locator('.footnote').innerText()).toBe(PT_BR['ui.safety.footer']);
    await o.close();
  });

  test('Trend: own scale switches the series without error', async () => {
    const o = await open(writeReport(dir, 'long-history'), 'evolution');
    for (const label of ['6 meses', 'tudo', '3 meses']) {
      await o.page.getByRole('button', { name: label }).click();
      expect(await o.page.getByRole('button', { name: label }).getAttribute('aria-pressed')).toBe('true');
    }
    expect(await o.page.locator('#evo-cost figure').count()).toBe(1);
    expect(o.problems).toEqual([]);
    await o.close();
  });

  test('print: all sections in sequence, without buttons; the PDF capture works', async () => {
    const o = await open(writeReport(dir, 'full'), 'spend');
    await o.page.emulateMedia({ media: 'print' });
    await o.page.waitForFunction(() => document.querySelectorAll('main .section').length > 5);
    const heads = await o.page.locator('main h1').allInnerTexts();
    for (const t of [PT_BR['ui.home.title'], PT_BR['ui.spend.title'], PT_BR['ui.perf.title'], PT_BR['ui.safety.title'], PT_BR['ui.evo.title'], PT_BR['ui.about.title']]) expect(heads).toContain(t);
    expect(await o.page.locator('main .btn:visible').count()).toBe(0);
    const pdf = await o.page.pdf({ format: 'A4' });
    expect(pdf.byteLength).toBeGreaterThan(10_000);
    writeFileSync(join(dir, 'full-print.pdf'), pdf);
    await o.page.emulateMedia({ media: 'screen' });
    await o.page.waitForFunction(() => document.querySelectorAll('main .section').length === 1);
    expect(o.problems).toEqual([]);
    await o.close();
  }, 30_000);

  test('special reading states (docs/05, section 8): one banner for each', async () => {
    const r = await open(writeReport(dir, 'reading-issues'));
    const t = await r.page.locator('main .banner').allInnerTexts();
    expect(t.join('\n')).toContain('8 arquivos ou linhas não foram lidos');
    expect(t.join('\n')).toContain('claude-futuro-9');
    await r.close();
    const u = await open(writeReport(dir, 'unknown-format'));
    expect(await u.page.locator('main').innerText()).toContain(PT_BR['state.unknownFormat']);
    await u.close();
    const e = await open(writeReport(dir, 'no-conversations'));
    expect(await e.page.locator('main').innerText()).toContain(PT_BR['state.noConversations']);
    expect(await e.page.locator('main .banner').count()).toBe(0);
    await e.close();
  });
});

describe('Compare (D40)', () => {
  test('after /claudin compare the page opens on the comparison asked for; the headline is the core\'s', async () => {
    const b = load('compare');
    const c = comparePeriods({ id: 'custom', days: b.days, a: b.compare!.custom!.a, b: b.compare!.custom!.b, projectId: null, today: '2026-12-14', marks: b.actionsLog });
    const o = await open(writeReport(dir, 'compare'));
    await o.page.waitForSelector('.compare-headline');
    expect(await o.page.locator('main h1').innerText()).toBe(PT_BR['ui.compare.title']);
    expect(await o.page.locator('.nav a[aria-current="page"]').innerText()).toContain(PT_BR['ui.nav.compare']);
    expect(await o.page.locator('.compare-headline').innerText()).toContain(tokensChangeText(PT_BR, c.headline, 'pt-BR'));
    expect(await o.page.locator('.segmented.wrap button').allInnerTexts()).toEqual(['01/10 a 31/10 × 01/11 a 30/11', PT_BR['ui.compare.choice.1d'], PT_BR['ui.compare.choice.7d'], PT_BR['ui.compare.choice.30d']]);
    expect(await o.page.locator('.compare-table tbody tr').count()).toBe(12);
    // Words beside every change: never color or an arrow alone.
    for (const t of await o.page.locator('.compare-change').allInnerTexts()) expect(t).toMatch(/caiu|subiu|igual|—/);
    expect(o.problems).toEqual([]);
    await o.close();
  });

  test('today × yesterday: one day each, the few-use warning, today under way; 7 days: the action marked in between', async () => {
    const o = await open(writeReport(dir, 'compare'), 'compare');
    await o.page.getByRole('button', { name: PT_BR['ui.compare.choice.1d'] }).click();
    await o.page.waitForSelector('.compare-side .banner');
    expect(await o.page.locator('.compare-side-range').allInnerTexts()).toEqual(['13/12', '14/12']);
    expect(await o.page.locator('.compare-side').filter({ hasText: PT_BR['ui.compare.few'] }).count()).toBe(2);
    expect(await o.page.locator('.compare-side').nth(1).innerText()).toContain(PT_BR['ui.compare.today']);
    expect(await o.page.locator('.compare-side').nth(0).innerText()).not.toContain(PT_BR['ui.compare.today']);
    expect(await o.page.locator('.compare-table tbody tr').count()).toBe(12);
    await o.page.getByRole('button', { name: PT_BR['ui.compare.choice.7d'] }).click();
    await o.page.waitForSelector('.compare-actions');
    expect(await o.page.locator('.compare-actions').innerText()).toContain('04/12');
    expect(await o.page.locator('.compare-actions').innerText()).not.toMatch(/porque|por causa/);
    await o.close();
  });

  test('a period with no use shows "sem uso" and no number; days before the record are counted as unknown', async () => {
    const first = readyRanges('2026-12-14')[2]!;
    const o = await open(writeReport(dir, 'compare', (x) => { x.compare = { custom: { a: { from: '2026-08-01', to: '2026-08-31' }, b: first.b } }; }), 'compare');
    await o.page.waitForSelector('.compare-headline');
    expect(await o.page.locator('.compare-headline').innerText()).toBe(PT_BR['ui.compare.headline.none']);
    expect(await o.page.locator('.compare-side').nth(0).innerText()).toContain(PT_BR['ui.compare.noUse']);
    expect(await o.page.locator('.compare-side').nth(0).innerText()).toContain('Sem registro de 31 destes 31 dias.');
    expect(await o.page.locator('.compare-table tbody tr td:nth-child(2)').allInnerTexts()).toEqual(Array(12).fill(PT_BR['ui.compare.noUseCell']));
    await o.close();
  });

  test('a normal report opens on Home, and the tab still offers the ready comparisons', async () => {
    const o = await open(writeReport(dir, 'long-history'));
    expect(await o.page.locator('main h1').innerText()).not.toBe(PT_BR['ui.compare.title']);
    await o.page.evaluate(() => { location.hash = 'compare'; });
    await o.page.waitForSelector('.compare-headline');
    expect(await o.page.locator('.segmented.wrap button').count()).toBe(3);
    expect(await o.page.locator('.segmented.wrap button[aria-pressed="true"]').innerText()).toBe(PT_BR['ui.compare.choice.7d']);
    await o.close();
  });
});
