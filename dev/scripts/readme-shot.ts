// README images (docs/06, section 7): the top of the report with sample data, in Portuguese and in English.
// The data are the made-up histories from report-ui/fixtures/, never real history.
//   npx tsx scripts/readme-shot.ts
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromiumPath, writeReport } from './shot-report';
import { savingsOf } from '../../plugins/claudin/src/report/savings';

const OUT = fileURLToPath(new URL('../../assets/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'claudin-readme-'));
const pt = writeReport(tmp, 'savings');
// In English: the full English bundle with the same savings action as the `savings` sample (gen-ui-fixtures.ts).
const en = writeReport(tmp, 'full-en', (b) => {
  b.periods = b.periods.map((p) => {
    const actions = [{ n: 1, id: 'one-task-per-conversation', pillar: 'spend' as const, scope: 'claude-code' as const, risk: 'low' as const, gain: { kind: 'at-least' as const, pct: 32 }, values: { pct: 48, sessions: 3, tokens: 290_000 }, following: false }, ...p.actions.map((a) => ({ ...a, n: a.following ? 0 : a.n + 1 }))];
    return { ...p, actions, savings: savingsOf({ actions, days: b.days, marks: b.actionsLog, today: b.generatedAt.slice(0, 10) }) };
  });
});
const browser = await chromium.launch({ executablePath: chromiumPath() });
for (const [file, name] of [[pt, 'relatorio-pt.png'], [en, 'report-en.png']] as const) {
  const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height: 860 }, colorScheme: 'light', deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  await page.goto(`file://${file}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, name) });
  await ctx.close();
  console.log(join(OUT, name));
}
await browser.close();
