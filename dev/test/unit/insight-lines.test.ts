// The sentences the page builds from the core exist in the catalog, in both languages, and do not mention money (D36).
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { insightLines } from '../../../plugins/claudin/src/report/insight-lines';
import { headlineText } from '../../../plugins/claudin/src/report/text';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';
import { EN } from '../../../plugins/claudin/src/report/messages/en';
import type { ReportBundle } from '../../../plugins/claudin/src/report/bundle';

const fixture = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../report-ui/fixtures/${name}.json`, import.meta.url)), 'utf8')) as ReportBundle;

describe('insight sentences (D36)', () => {
  test.each(['full', 'full-usage', 'red', 'long-history'])('%s: every sentence exists and none mentions dollars, except "see details"', (name) => {
    const b = fixture(name);
    let seen = 0;
    for (const p of b.periods) {
      for (const [M, L] of [[PT_BR, 'pt-BR'], [EN, 'en']] as const) {
        for (const [key, h] of Object.entries(insightLines(M, p))) {
          if (h === null) continue;
          seen++;
          const text = headlineText(M, L, h);
          expect(text, `${name} ${key}`).not.toMatch(/\{\w+\}/);
          if (key !== 'n8repriced') expect(text, `${name} ${key}`).not.toMatch(/US\$|\$/);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
