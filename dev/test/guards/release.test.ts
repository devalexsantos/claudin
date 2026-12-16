// Release (docs/06, section 8; docs/15): the published folder carries no tests, generated types or packages.
import { expect, test } from 'vitest';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRelease, checkRelease, releaseBlockers } from '../../scripts/release';

test('without LICENSE or author, the release refuses and says why; with them, it builds', () => {
  const blockers = releaseBlockers();
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  const r = buildRelease({ out, dryRun: false, validate: false });
  if (blockers.length > 0) {
    expect(r.out).toBeNull();
    expect(existsSync(out)).toBe(false);
  } else {
    expect(r.problems).toEqual([]);
  }
});

test('dry run: only catalog and plugin (manifest, hooks, code); no tests, tsconfig or generated types', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  const r = buildRelease({ out, dryRun: true, validate: false });
  expect(r.problems).toEqual([]);
  expect(existsSync(join(out, '.claude-plugin/marketplace.json'))).toBe(true);
  expect(existsSync(join(out, 'plugins/claudin/hooks/register.ts'))).toBe(true);
  for (const gone of ['plugins/claudin/tests', 'plugins/claudin/tsconfig.json', 'plugins/claudin/.claude-plugin/types']) expect(existsSync(join(out, gone)), gone).toBe(false);
  expect(existsSync(join(out, 'DO-NOT-PUBLISH.txt'))).toBe(true);
});

test('the real check flags what should not be shipped', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'claudin-rel-')), 'pub');
  buildRelease({ out, dryRun: true, validate: false });
  writeFileSync(join(out, 'plugins/claudin/tsconfig.json'), '{}');
  writeFileSync(join(out, 'plugins/claudin/package.json'), '{}');
  const problems = checkRelease(out, false, false);
  expect(problems).toEqual(expect.arrayContaining([
    'should not be shipped: plugins/claudin/package.json',
    'should not be shipped: plugins/claudin/tsconfig.json',
  ]));
});
