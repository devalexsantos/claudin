/// <reference lib="dom" />
// Automated accessibility (docs/09, sections 12 and 13): axe-core on each section, in both themes, with no serious error
// (impact "serious" or "critical"). The page policy blocks outside scripts: only here does the test bypass it, to
// inject the checker; the network stays off.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';
import { chromiumPath, writeReport } from '../../scripts/shot-report';
import { SECTIONS } from '../../../report-ui/src/route';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'claudin-a11y-'));
let browser: Browser;

beforeAll(async () => { browser = await chromium.launch({ executablePath: chromiumPath() }); });
afterAll(async () => { await browser?.close(); });

interface Violation { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }

describe('automated accessibility, no serious error', () => {
  for (const name of ['full', 'red', 'full-usage', 'anonymous', 'long-history']) {
    test(name, async () => {
      const file = writeReport(dir, name);
      const found: string[] = [];
      for (const scheme of ['light', 'dark'] as const) {
        const ctx = await browser.newContext({ offline: true, bypassCSP: true, colorScheme: scheme, viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        await page.goto(`file://${file}`);
        await page.waitForSelector('main');
        await page.addScriptTag({ content: AXE });
        for (const sec of SECTIONS) {
          await page.evaluate((h) => { location.hash = h; }, sec);
          await page.waitForFunction((h) => location.hash.startsWith(`#${h}`) && document.querySelector('main h1') !== null, sec);
          const v = await page.evaluate(async () => {
            const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Violation[] }> } }).axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
            return r.violations.map((x) => ({ id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.slice(0, 3).map((n) => ({ target: n.target })) }));
          }) as Violation[];
          for (const x of v) if (x.impact === 'serious' || x.impact === 'critical') found.push(`${scheme} #${sec} ${x.id}: ${x.help} ${JSON.stringify(x.nodes.map((n) => n.target))}`);
        }
        await ctx.close();
      }
      expect(found).toEqual([]);
    }, 90_000);
  }
});

describe('D38 loading page, no serious error', () => {
  for (const name of ['ai-loading', 'ai-skipped']) {
    test(name, async () => {
      const file = writeReport(dir, name);
      const found: string[] = [];
      for (const scheme of ['light', 'dark'] as const) {
        const ctx = await browser.newContext({ offline: true, bypassCSP: true, colorScheme: scheme, viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        await page.goto(`file://${file}`);
        await page.waitForSelector('main h1');
        await page.addScriptTag({ content: AXE });
        const v = await page.evaluate(async () => {
          const r = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Violation[] }> } }).axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
          return r.violations.map((x) => ({ id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.slice(0, 3).map((n) => ({ target: n.target })) }));
        }) as Violation[];
        for (const x of v) if (x.impact === 'serious' || x.impact === 'critical') found.push(`${scheme} ${x.id}: ${x.help} ${JSON.stringify(x.nodes.map((n) => n.target))}`);
        await ctx.close();
      }
      expect(found).toEqual([]);
    }, 60_000);
  }
});
