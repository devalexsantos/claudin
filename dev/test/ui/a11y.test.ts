/// <reference lib="dom" />
// Acessibilidade automática (docs/09, seções 12 e 13): axe-core em cada seção, nos dois temas, sem erro grave
// (impacto "serious" ou "critical"). A política da página bloqueia script de fora: só aqui o teste a ignora, para
// injetar o verificador; a rede continua desligada.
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

describe('acessibilidade automática, sem erro grave', () => {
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
