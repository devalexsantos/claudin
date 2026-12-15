import { describe, expect, test } from 'vitest';
import { parseArgs } from '../../../plugins/claudin/src/app/args';
import { embedJson, reportHtml } from '../../../plugins/claudin/src/report/html';
import { clampSummary } from '../../../plugins/claudin/src/report/summary';
import { formatInt, formatUsd, formatPct, formatDecimal } from '../../../plugins/claudin/src/util/format';
import { asciiJson } from '../../../plugins/claudin/src/io/data-dir';
import { joinPath, displayPath } from '../../../plugins/claudin/src/io/paths';
import { runFixture } from './helpers';

describe('argumentos (docs/14, seção 3.1)', () => {
  test('comandos em inglês', () => {
    expect(parseArgs('')).toEqual({ kind: 'report', scope: 'default' });
    expect(parseArgs('  ')).toEqual({ kind: 'report', scope: 'default' });
    expect(parseArgs('global')).toEqual({ kind: 'report', scope: 'global' });
    expect(parseArgs('Global')).toEqual({ kind: 'report', scope: 'global' });
    expect(parseArgs('project')).toEqual({ kind: 'report', scope: 'project' });
    expect(parseArgs('global period 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', scope: 'global' });
    expect(parseArgs('project period 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', scope: 'project' });
    expect(parseArgs('period 2026-12-07 2026-12-12')).toEqual({ kind: 'period', from: '2026-12-07', to: '2026-12-12', scope: 'default' });
    expect(parseArgs('period ontem hoje')).toEqual({ kind: 'bad-period' });
    expect(parseArgs('help')).toEqual({ kind: 'help' });
    expect(parseArgs('HELP')).toEqual({ kind: 'help' });
    expect(parseArgs('config')).toEqual({ kind: 'config' });
    // Marco 11: a licença. A chave mantém maiúsculas e minúsculas; argumento a mais não vira comando.
    expect(parseArgs('activate')).toEqual({ kind: 'activate', key: null });
    expect(parseArgs('ACTIVATE Abc-123-xYz')).toEqual({ kind: 'activate', key: 'Abc-123-xYz' });
    expect(parseArgs('activate a b')).toEqual({ kind: 'activate', key: '' });
    expect(parseArgs('deactivate')).toEqual({ kind: 'deactivate' });
    expect(parseArgs('license')).toEqual({ kind: 'license' });
    expect(parseArgs('license x')).toEqual({ kind: 'help' });
    // Marco 8: ai e hide.
    expect(parseArgs('ai on')).toEqual({ kind: 'ai', action: 'on', analysis: null });
    expect(parseArgs('ai off')).toEqual({ kind: 'ai', action: 'off', analysis: null });
    expect(parseArgs('ai delete')).toEqual({ kind: 'ai', action: 'delete', analysis: null });
    expect(parseArgs('ai off I4')).toEqual({ kind: 'ai', action: 'off', analysis: 'i4' });
    expect(parseArgs('ai on i10')).toEqual({ kind: 'ai', action: 'on', analysis: 'i10' });
    for (const bad of ['ai', 'ai delete I4', 'ai off I11', 'ai ligar', 'ai on I1 I2']) expect(parseArgs(bad)).toEqual({ kind: 'ai', action: 'bad', analysis: null });
    expect(parseArgs('hide H3')).toEqual({ kind: 'hide', code: 'H3' });
    expect(parseArgs('hide h12')).toEqual({ kind: 'hide', code: 'H12' });
    for (const bad of ['hide', 'hide X3', 'hide H0', 'hide H3 H4']) expect(parseArgs(bad)).toEqual({ kind: 'hide', code: '' });
    // Marco 7: anon e done.
    expect(parseArgs('anon')).toEqual({ kind: 'report', scope: 'default', anon: true });
    expect(parseArgs('anon extra')).toEqual({ kind: 'help' });
    expect(parseArgs('done 2')).toEqual({ kind: 'done', target: '2' });
    expect(parseArgs('done one-task-per-conversation')).toEqual({ kind: 'done', target: 'one-task-per-conversation' });
    expect(parseArgs('done')).toEqual({ kind: 'done', target: '' });
    expect(parseArgs('done 0')).toEqual({ kind: 'done', target: '' });
    expect(parseArgs('done 1 2')).toEqual({ kind: 'done', target: '' });
    expect(parseArgs('qualquer-coisa')).toEqual({ kind: 'help' });
    expect(parseArgs('global config')).toEqual({ kind: 'help' });
  });

  test('os comandos em português saíram, sem apelido: mostram a ajuda', () => {
    for (const old of ['ajuda', 'periodo 2026-12-07 2026-12-12', 'tudo', 'todos', 'anonimo', 'feito', 'ativar', 'licenca', 'ajustar', 'ia apagar']) {
      expect(parseArgs(old)).toEqual({ kind: 'help' });
    }
  });
});

describe('escape e formatação', () => {
  test('bundle com </script>, <!--, & e U+2028 gera JSON íntegro e seguro', () => {
    const nasty = { a: '</script><!--x-->&\u2028\u2029' };
    const out = embedJson(nasty);
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual(nasty);
  });

  test('HTML com nome de modelo hostil continua íntegro: só dentro do bloco de dados, escapado', async () => {
    const r = await runFixture('single');
    const b = structuredClone(r.bundle);
    if (!b) throw new Error('sem pacote');
    const p = b.periods[0];
    if (p) p.spend.byModel.push({ model: '</script><img src=x onerror=1><!--', tier: 'unknown', calls: 1, tokens: 1, costUsd: null });
    const html = reportHtml(b);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('</script><img');
    const data = /<script type="application\/json" id="claudin-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(data).periods[0].spend.byModel.at(-1).model).toBe('</script><img src=x onerror=1><!--');
    expect(html.endsWith('<!--CLAUDIN_END-->')).toBe(true);
    expect(reportHtml({ ...b, locale: 'en' })).toContain('<html lang="en">');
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
