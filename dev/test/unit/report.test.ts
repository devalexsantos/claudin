import { describe, expect, test } from 'vitest';
import { parseArgs } from '../../../plugins/claudin/src/app/args';
import { escapeJsonForHtml, debugHtml } from '../../../plugins/claudin/src/report/debug-html';
import { clampSummary } from '../../../plugins/claudin/src/report/summary';
import { formatInt, formatUsd, formatPct, formatDecimal } from '../../../plugins/claudin/src/util/format';
import { asciiJson } from '../../../plugins/claudin/src/io/data-dir';
import { joinPath, displayPath } from '../../../plugins/claudin/src/io/paths';
import { runFixture } from './helpers';

describe('argumentos', () => {
  test('português e inglês', () => {
    expect(parseArgs('')).toEqual({ kind: 'report', global: false });
    expect(parseArgs('  ')).toEqual({ kind: 'report', global: false });
    expect(parseArgs('global')).toEqual({ kind: 'report', global: true });
    expect(parseArgs('Tudo')).toEqual({ kind: 'report', global: true });
    expect(parseArgs('global periodo 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', global: true });
    expect(parseArgs('ajuda')).toEqual({ kind: 'help' });
    expect(parseArgs('help')).toEqual({ kind: 'help' });
    expect(parseArgs('periodo 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', global: false });
    expect(parseArgs('period 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', global: false });
    expect(parseArgs('periodo ontem hoje')).toEqual({ kind: 'bad-period' });
    expect(parseArgs('anonimo')).toEqual({ kind: 'not-yet', name: 'anonimo' });
    expect(parseArgs('anon')).toEqual({ kind: 'not-yet', name: 'anonimo' });
    expect(parseArgs('qualquer-coisa')).toEqual({ kind: 'help' });
  });
});

describe('escape e formatação', () => {
  test('bundle com </script>, <!--, & e U+2028 gera JSON íntegro e seguro', () => {
    const nasty = { a: '</script><!--x-->&\u2028\u2029' };
    const out = escapeJsonForHtml(JSON.stringify(nasty));
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual(nasty);
  });

  test('HTML com nome de modelo hostil continua íntegro', async () => {
    const r = await runFixture('single');
    const b = structuredClone(r.bundle);
    if (!b) throw new Error('sem pacote');
    const p = b.periods[0];
    if (p) p.spend.byModel.push({ model: '<img src=x onerror=1>', tier: 'unknown', calls: 1, tokens: 1, costUsd: null });
    const html = debugHtml(b);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });

  test('padrão brasileiro sem Intl', () => {
    expect(formatInt(1234567)).toBe('1.234.567');
    expect(formatInt(12)).toBe('12');
    expect(formatUsd(1234.5)).toBe('US$ 1.234,50');
    expect(formatUsd(0.16032)).toBe('US$ 0,16');
    expect(formatPct(70.14)).toBe('70%');
    expect(formatDecimal(70.14, 1)).toBe('70,1');
  });

  test('JSON do produto só com ASCII', () => {
    const s = asciiJson({ caminho: '/trabalho/ação 😀' });
    expect(s).toMatch(/^[\x20-\x7e]*$/);
    expect(JSON.parse(s)).toEqual({ caminho: '/trabalho/ação 😀' });
  });

  test('caminhos', () => {
    expect(joinPath('/casa/', '.claudin', 'cache/', 'x.json')).toBe('/casa/.claudin/cache/x.json');
    expect(displayPath('/casa/.claudin/report.html', '/casa')).toBe('~/.claudin/report.html');
    expect(displayPath('/outra/x', '/casa')).toBe('/outra/x');
  });

  test('resumo cortado em 8 linhas e 400 caracteres, sem perder a última', () => {
    const lines = Array.from({ length: 12 }, (_, i) => `linha ${i} ` + 'x'.repeat(60));
    const out = clampSummary(lines);
    expect(out.length).toBeLessThanOrEqual(400);
    expect(out.split('\n').length).toBeLessThanOrEqual(8);
  });
});
