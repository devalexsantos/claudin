// Marco 3.6 (docs/14): catálogos, idioma sugerido, ajustes, formatação, trava de caminho e o relatório nos dois idiomas.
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
import { BRT, NOW, fixtureHome, runFixture } from './helpers';

const placeholders = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('catálogos (docs/14, seção 3.2)', () => {
  test('inglês e português têm as mesmas chaves e os mesmos marcadores', () => {
    expect(Object.keys(EN).sort()).toEqual(Object.keys(PT_BR).sort());
    for (const k of Object.keys(PT_BR) as (keyof typeof PT_BR)[]) {
      expect(placeholders(EN[k]), k).toEqual(placeholders(PT_BR[k]));
      expect(EN[k].trim().length, k).toBeGreaterThan(0);
    }
  });

  test('sem jargão na tela, nos dois idiomas (docs/05, seção 1)', () => {
    const jargon = /\b(tokens?|cache|commits?|terminal|prompt|API)\b/i;
    const jargonButTokens = /\b(cache|commits?|terminal|prompt|API)\b/i;
    // Exceções do docs/05, seção 7: o glossário explica a palavra "token"; marcadores como {tokens} não aparecem na tela
    // (o formatador escreve a unidade). D34 (15/12/2026): "tokens" escrito por extenso só nestas frases, que falam
    // do limite de 150 mil tokens de uma conversa longa.
    const tokensAllowed = new Set(['glossary.long-conversation.text', 'action.one-task-per-conversation.found']);
    for (const [k, v] of [...Object.entries(EN), ...Object.entries(PT_BR)]) {
      if (k.startsWith('glossary.token.')) continue;
      const shown = v.replace(/\{\w+\}/g, '');
      expect((tokensAllowed.has(k) ? jargonButTokens : jargon).test(shown), `${k}: ${v}`).toBe(false);
    }
  });

  test('todo comando citado nos textos é em inglês', () => {
    const allowed = new Set(['global', 'project', 'period', 'config', 'help', 'anon', 'done', 'ai', 'hide']);
    for (const [k, v] of [...Object.entries(EN), ...Object.entries(PT_BR)]) {
      for (const m of v.matchAll(/\/claudin(?: ([a-z]+))?/g)) {
        if (m[1] !== undefined && !allowed.has(m[1])) {
          // "/claudin de novo", "/claudin again": palavra comum depois do comando, não um comando
          expect(['de', 'again', 'numa', 'in', 'mostra', 'shows', 'and', 'e', 'first', 'primeiro', 'para', 'to'], `${k}: ${m[0]}`).toContain(m[1]);
        }
      }
    }
    expect(ARGUMENT_HINT).toBe('[global|project] [period YYYY-MM-DD YYYY-MM-DD] | anon | done <n> | ai on|off|delete | hide <code> | config | help');
  });
});

describe('idioma sugerido e ajustes', () => {
  test('só a chave language da configuração do Claude', () => {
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

  test('leitura tolerante: valor desconhecido vira o padrão', () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings('lixo')).toEqual(defaultSettings());
    expect(parseSettings({ language: 'fr', openReport: 'sim', defaultScope: 'tudo', defaultPeriod: '90d' })).toEqual(defaultSettings());
    // Marco 8: o bloco `ai` (docs/12, seção 9), com os padrões da decisão D18.
    const ai = { consent: null, decidedAt: null, askedTimes: 0, tier: 'fast', disabled: [], maxCallsPerRun: 12, skipAbovePlanUsagePct: 85, monthlyWarnUsd: 1 };
    expect(parseSettings({ language: 'en', openReport: false, defaultScope: 'global', defaultPeriod: '30d', extra: 1 })).toEqual({ schemaVersion: 1, language: 'en', openReport: false, defaultScope: 'global', defaultPeriod: '30d', ai });
    expect(defaultSettings()).toEqual({ schemaVersion: 1, language: null, openReport: true, defaultScope: 'project', defaultPeriod: '7d', ai });
    expect(parseSettings({ ai: { consent: 'sim', tier: 'opus', disabled: ['i1', 'i99', 'i1'], askedTimes: 9, maxCallsPerRun: -1, decidedAt: 'ontem' } }).ai).toEqual({ ...ai, disabled: ['i1'], askedTimes: 3 });
    expect(parseSettings({ ai: { consent: 'granted', tier: 'balanced', decidedAt: '2026-12-14T10:00:00.000Z' } }).ai).toEqual({ ...ai, consent: 'granted', tier: 'balanced', decidedAt: '2026-12-14T10:00:00.000Z' });
  });

  test('idioma que vale: o escolhido; antes da escolha, a sugestão', () => {
    expect(effectiveLocale(defaultSettings(), 'pt-BR')).toBe('pt-BR');
    expect(effectiveLocale({ ...defaultSettings(), language: 'en' }, 'pt-BR')).toBe('en');
  });
});

describe('números e datas por idioma', () => {
  test('pt-BR e inglês', () => {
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

describe('trava de caminho para renomear e apagar (docs/14, seção 3.5)', () => {
  test('só dentro da pasta de dados', () => {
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

  test('renomear e apagar só aparecem em io/data-dir.ts', () => {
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

describe('relatório nos dois idiomas', () => {
  test('em inglês: resumo, página e pacote', async () => {
    const r = await runFixture('single', { locale: 'en' });
    expect(r.text).toContain('Last 7 days: 5 requests to the AI · equivalent cost $0.16');
    expect(r.bundle?.locale).toBe('en');
    const html = readFileSync(join(r.home, '.claudin', 'report.html'), 'utf8');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('Requests to the AI');
    expect(html).not.toContain('Pedidos à IA');
  });

  test('o idioma não muda nenhum número: pacotes iguais, fora o idioma', async () => {
    for (const name of ['long-session', 'high-impact', 'projects']) {
      const pt = await runFixture(name);
      const en = await runFixture(name, { locale: 'en' });
      expect({ ...en.bundle, locale: 'pt-BR' }, name).toEqual(pt.bundle);
    }
  });

  test('em português, os mesmos números', async () => {
    const r = await runFixture('single');
    expect(r.text).toContain('Últimos 7 dias: 5 pedidos à IA · custo equivalente US$ 0,16');
    expect(r.bundle?.locale).toBe('pt-BR');
  });

  test('ajustes salvos: escopo padrão todos os projetos e período de 30 dias primeiro', async () => {
    const home = fixtureHome('projects');
    mkdirSync(join(home, '.claudin'), { recursive: true });
    writeFileSync(join(home, '.claudin', 'settings.json'), JSON.stringify({ schemaVersion: 1, language: 'en', defaultScope: 'global', defaultPeriod: '30d' }));
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', cwd: '/home/u', locale: undefined as never });
    expect(r.bundle?.scope).toEqual({ kind: 'global' });
    expect(r.bundle?.defaultPeriod).toBe('30d');
    expect(r.bundle?.locale).toBe('en');
    const html = readFileSync(join(home, '.claudin', 'report.html'), 'utf8');
    expect(html.indexOf('Last 30 days')).toBeLessThan(html.indexOf('Last 7 days'));
    const forced = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'project', projectRoots: ['/work/shop'] });
    expect(forced.bundle?.scope).toMatchObject({ kind: 'project', name: 'shop' });
  });

  test('relatório e pacote trocados de uma vez: nenhum .tmp sobra', async () => {
    const r = await runFixture('single');
    const files = readdirSync(join(r.home, '.claudin'));
    expect(files).toContain('report.html');
    expect(files.some((f) => f.endsWith('.tmp'))).toBe(false);
  });

  test('conversa que sumiu do histórico: a entrada do cache é apagada de verdade', async () => {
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
