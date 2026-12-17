// M3.6 (docs/14): catalogs, suggested language, settings, formatting, path lock and the report in both languages.
import { describe, expect, test } from 'vitest';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EN } from '../../../plugins/claudin/src/report/messages/en';
import { PT_BR } from '../../../plugins/claudin/src/report/messages/pt-BR';
import { suggestLocale } from '../../../plugins/claudin/src/model/locale';
import { defaultSettings, effectiveLocale, parseSettings } from '../../../plugins/claudin/src/model/settings';
import { formatDay, formatDecimal, formatInt, formatPct, formatShortDay, formatUsd } from '../../../plugins/claudin/src/util/format';
import { isInsideDataDir } from '../../../plugins/claudin/src/io/data-dir';
import { ARGUMENT_HINT } from '../../../plugins/claudin/src/app/args';
import { runNode } from '../../node-host/run';
import { BRT, NOW, fixtureHome, reportDataOf, runFixture } from './helpers';

const placeholders = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('catalogs (docs/14, section 3.2)', () => {
  test('English and Portuguese have the same keys and the same placeholders', () => {
    expect(Object.keys(EN).sort()).toEqual(Object.keys(PT_BR).sort());
    for (const k of Object.keys(PT_BR) as (keyof typeof PT_BR)[]) {
      expect(placeholders(EN[k]), k).toEqual(placeholders(PT_BR[k]));
      expect(EN[k].trim().length, k).toBeGreaterThan(0);
    }
  });

  test('no jargon on screen, in both languages (docs/05, section 1)', () => {
    // D36 (2026-12-15, owner decision): "tokens" became a product word (the pitch is token savings) and
    // may appear in any sentence; the glossary explains it. The other technical words stay off screen.
    const jargon = /\b(cache|commits?|terminal|prompt|API)\b/i;
    for (const [k, v] of [...Object.entries(EN), ...Object.entries(PT_BR)]) {
      if (k.startsWith('glossary.token.')) continue;
      const shown = v.replace(/\{\w+\}/g, '');
      expect(jargon.test(shown), `${k}: ${v}`).toBe(false);
    }
  });

  test('every command quoted in the texts is in English', () => {
    const allowed = new Set(['global', 'project', 'period', 'config', 'help', 'anon', 'done', 'ai', 'hide', 'compare']);
    for (const [k, v] of [...Object.entries(EN), ...Object.entries(PT_BR)]) {
      for (const m of v.matchAll(/\/claudin(?: ([a-z]+))?/g)) {
        if (m[1] !== undefined && !allowed.has(m[1])) {
          // "/claudin de novo", "/claudin again": an ordinary word after the command, not a command
          expect(['de', 'again', 'numa', 'in', 'mostra', 'shows', 'and', 'e', 'first', 'primeiro', 'para', 'to'], `${k}: ${m[0]}`).toContain(m[1]);
        }
      }
    }
    expect(ARGUMENT_HINT).toBe('[global|project] [period YYYY-MM-DD YYYY-MM-DD | compare <from> <to>] | anon | done <n> | ai on|off|delete | hide <code> | config | help');
  });
});

describe('suggested language and settings', () => {
  test('only the language key from Claude\'s settings', () => {
    expect(suggestLocale({ language: 'portuguese' })).toBe('pt-BR');
    expect(suggestLocale({ language: 'Português do Brasil' })).toBe('pt-BR');
    expect(suggestLocale({ language: 'pt-BR' })).toBe('pt-BR');
    expect(suggestLocale({ language: 'english' })).toBe('en');
    expect(suggestLocale({ language: 'japanese' })).toBe('en');
    expect(suggestLocale({ language: 42 })).toBe('en');
    expect(suggestLocale({})).toBe('en');
    expect(suggestLocale(null)).toBe('en');
    expect(suggestLocale('portuguese')).toBe('en');
  });

  test('tolerant reading: unknown value becomes the default', () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings('lixo')).toEqual(defaultSettings());
    expect(parseSettings({ language: 'fr', openReport: 'sim', defaultScope: 'tudo', defaultPeriod: '90d' })).toEqual(defaultSettings());
    // M8 and D38: the `ai` block (docs/12, section 9), with the defaults from decisions D18 and D38.
    const ai = { choice: 'ask', decidedAt: null, tier: 'fast', disabled: [], perConversation: 3, maxCallsPerRun: 12, skipAbovePlanUsagePct: 85, monthlyWarnUsd: 1 };
    expect(parseSettings({ language: 'en', openReport: false, defaultScope: 'global', defaultPeriod: '30d', extra: 1 })).toEqual({ schemaVersion: 1, language: 'en', openReport: false, defaultScope: 'global', defaultPeriod: '30d', ai });
    expect(defaultSettings()).toEqual({ schemaVersion: 1, language: null, openReport: true, defaultScope: 'project', defaultPeriod: '7d', ai });
    expect(parseSettings({ ai: { choice: 'sim', consent: 'sim', tier: 'opus', disabled: ['i1', 'i99', 'i1'], askedTimes: 9, maxCallsPerRun: -1, decidedAt: 'ontem' } }).ai).toEqual({ ...ai, disabled: ['i1'] });
    expect(parseSettings({ ai: { choice: 'always', tier: 'balanced', decidedAt: '2026-12-14T10:00:00.000Z' } }).ai).toEqual({ ...ai, choice: 'always', tier: 'balanced', decidedAt: '2026-12-14T10:00:00.000Z' });
    // D39: only 3, 5 or 10 per conversation.
    expect(parseSettings({ ai: { perConversation: 5 } }).ai.perConversation).toBe(5);
    expect(parseSettings({ ai: { perConversation: 10 } }).ai.perConversation).toBe(10);
    for (const bad of [7, 0, -3, '5', 100, null]) expect(parseSettings({ ai: { perConversation: bad } }).ai.perConversation).toBe(3);
  });

  test('D38: the old consent becomes the choice, keeping what each person chose', () => {
    expect(parseSettings({ ai: { consent: 'granted', askedTimes: 1 } }).ai.choice).toBe('always');
    expect(parseSettings({ ai: { consent: 'declined' } }).ai.choice).toBe('never');
    expect(parseSettings({ ai: { consent: null, askedTimes: 3 } }).ai.choice).toBe('ask');
    expect(parseSettings({ ai: {} }).ai.choice).toBe('ask');
    // Once saved in the new format, the choice wins over a leftover consent.
    expect(parseSettings({ ai: { choice: 'never', consent: 'granted' } }).ai.choice).toBe('never');
    expect(parseSettings({ ai: { consent: 'granted' } }).ai).not.toHaveProperty('consent');
  });

  test('effective language: the chosen one; before choosing, the suggestion', () => {
    expect(effectiveLocale(defaultSettings(), 'pt-BR')).toBe('pt-BR');
    expect(effectiveLocale({ ...defaultSettings(), language: 'en' }, 'pt-BR')).toBe('en');
  });
});

describe('numbers and dates by language', () => {
  test('pt-BR and English', () => {
    expect(formatInt(1234567)).toBe('1.234.567');
    expect(formatInt(1234567, 'en')).toBe('1,234,567');
    expect(formatDecimal(1234.5, 2, 'en')).toBe('1,234.50');
    expect(formatUsd(12.3456)).toBe('US$ 12,35');
    expect(formatUsd(1234.5, 'en')).toBe('$1,234.50');
    expect(formatPct(70.14, 1, 'en')).toBe('70.1%');
    expect(formatDay('2026-12-14')).toBe('14/12/2026');
    expect(formatDay('2026-12-14', 'en')).toBe('12/14/2026');
    expect(formatShortDay('2026-12-04')).toBe('04/12');
    expect(formatShortDay('2026-12-04', 'en')).toBe('12/04');
  });
});

describe('path lock for rename and delete (docs/14, section 3.5)', () => {
  test('only inside the data folder', () => {
    const d = '/casa/.claudin';
    expect(isInsideDataDir('/casa/.claudin/report.html', d)).toBe(true);
    expect(isInsideDataDir('/casa/.claudin/cache/files/ab.json', d)).toBe(true);
    expect(isInsideDataDir('/casa/.claudin/report.html', '/casa/.claudin/')).toBe(true);
    expect(isInsideDataDir('/casa/.claudin', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claude/settings.json', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claudinx/a', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claudin/../.claude/settings.json', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claudin/./a', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claudin//a', d)).toBe(false);
    expect(isInsideDataDir('/casa/.claudin/.claude/x', d)).toBe(false);
    expect(isInsideDataDir('/a', '/')).toBe(false);
    expect(isInsideDataDir('/x/a', '')).toBe(false);
    expect(isInsideDataDir('relativo/a', 'relativo')).toBe(false);
  });

  test('rename and delete only appear in io/data-dir.ts', () => {
    const root = join(__dirname, '..', '..', '..', 'plugins', 'claudin');
    const bad: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, name.name);
        if (name.isDirectory()) { if (name.name !== '.claude-plugin' && name.name !== 'tests') walk(p); continue; }
        if (!p.endsWith('.ts')) continue;
        const rel = p.slice(root.length + 1);
        if (/\$\.fs\.(rename|remove)\b/.test(readFileSync(p, 'utf8')) && rel !== 'src/io/data-dir.ts') bad.push(rel);
      }
    };
    walk(root);
    expect(bad).toEqual([]);
  });
});

describe('report in both languages', () => {
  test('in English: summary, page and bundle', async () => {
    const r = await runFixture('single', { locale: 'en' });
    expect(r.text).toMatch(/Last 7 days: 5 requests to the AI · \S+ tokens/);
    expect(r.text).not.toContain('$');
    expect(r.bundle?.locale).toBe('en');
    const html = readFileSync(join(r.home, '.claudin', 'report.html'), 'utf8');
    expect(html).toContain('<html lang="en">');
    expect(JSON.parse(reportDataOf(html)).locale).toBe('en');
  });

  test('the language changes no number: bundles equal, except the language', async () => {
    for (const name of ['long-session', 'high-impact', 'projects']) {
      const pt = await runFixture(name);
      const en = await runFixture(name, { locale: 'en' });
      expect({ ...en.bundle, locale: 'pt-BR' }, name).toEqual(pt.bundle);
    }
  });

  test('in Portuguese, the same numbers', async () => {
    const r = await runFixture('single');
    expect(r.text).toMatch(/Últimos 7 dias: 5 pedidos à IA · .+ tokens/);
    expect(r.text).not.toContain('US$');
    expect(r.bundle?.locale).toBe('pt-BR');
  });

  test('saved settings: default scope all projects and 30-day period first', async () => {
    const home = fixtureHome('projects');
    mkdirSync(join(home, '.claudin'), { recursive: true });
    writeFileSync(join(home, '.claudin', 'settings.json'), JSON.stringify({ schemaVersion: 1, language: 'en', defaultScope: 'global', defaultPeriod: '30d' }));
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', cwd: '/home/u', locale: undefined as never });
    expect(r.bundle?.scope).toEqual({ kind: 'global' });
    expect(r.bundle?.defaultPeriod).toBe('30d');
    expect(r.bundle?.locale).toBe('en');
    const html = readFileSync(join(home, '.claudin', 'report.html'), 'utf8');
    expect(JSON.parse(reportDataOf(html)).defaultPeriod).toBe('30d');
    const forced = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'project', projectRoots: ['/work/shop'] });
    expect(forced.bundle?.scope).toMatchObject({ kind: 'project', name: 'shop' });
  });

  test('report and bundle swapped at once: no .tmp left', async () => {
    const r = await runFixture('single');
    const files = readdirSync(join(r.home, '.claudin'));
    expect(files).toContain('report.html');
    expect(files.some((f) => f.endsWith('.tmp'))).toBe(false);
  });

  test('conversation gone from the history: its cache entry is really deleted', async () => {
    const home = fixtureHome('projects');
    await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true });
    const cacheDir = join(home, '.claudin', 'cache', 'files');
    const before = readdirSync(cacheDir).length;
    const projDir = join(home, '.claude', 'projects');
    const victim = readdirSync(projDir).map((d) => join(projDir, d)).flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.jsonl')).map((f) => join(d, f)))[0] as string;
    rmSync(victim);
    await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true });
    expect(readdirSync(cacheDir).length).toBe(before - 1);
    expect(existsSync(victim)).toBe(false);
  });
});
