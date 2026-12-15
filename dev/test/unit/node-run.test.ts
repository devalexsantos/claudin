import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { existsSync, readFileSync, statSync, utimesSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, runFixture, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';

describe('de ponta a ponta pelo substituto em Node', () => {
  test('grava só em ~/.claudin: relatório, último pacote, índice e cache', async () => {
    const r = await runFixture('single');
    expect(r.writes.length).toBeGreaterThan(0);
    for (const w of r.writes) expect(w.startsWith(join(r.home, '.claudin') + '/')).toBe(true);
    expect(r.writes.some((w) => w.endsWith('/.claudin/report.html'))).toBe(true);
    expect(r.writes.some((w) => w.endsWith('/.claudin/last.json'))).toBe(true);
    expect(r.writes.some((w) => w.endsWith('/.claudin/index.json'))).toBe(true);
  });

  test('o relatório termina com o marcador, só tem os scripts com resumo na política e nenhum endereço externo', async () => {
    const r = await runFixture('single');
    const html = readFileSync(join(r.home, '.claudin', 'report.html'), 'utf8');
    expect(html.endsWith('<!--CLAUDIN_END-->')).toBe(true);
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    const hashes = [...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]);
    const scripts = [...html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((m) => createHash('sha256').update(m[1] ?? '').digest('base64'));
    expect(scripts.length).toBe(2);
    for (const h of scripts) expect(hashes).toContain(h);
    expect(csp).toContain("connect-src 'none'");
    expect(html).not.toMatch(/(src|href)=["']?https?:/);
    expect(html).toContain("default-src 'none'");
  });

  test('nunca lê tool-results nem history.jsonl (o marcador NUNCA-LIDO não aparece em nada gravado)', async () => {
    const r = await runFixture('single');
    for (const w of r.writes) expect(readFileSync(w, 'utf8')).not.toContain('NUNCA-LIDO');
  });

  test('o resumo cabe em 400 caracteres e 8 linhas e traz os números', async () => {
    const r = await runFixture('single');
    expect(r.text.length).toBeLessThanOrEqual(400);
    expect(r.text.split('\n').length).toBeLessThanOrEqual(8);
    expect(r.text).toContain('Últimos 7 dias: 5 pedidos à IA · custo equivalente US$ 0,16');
    expect(r.text).toContain('Relatório: ~/.claudin/report.html');
  });

  test('sem conversas: frase amigável, nada gravado', async () => {
    const r = await runFixture('empty');
    expect(r.text).toMatch(/^Não encontrei conversas do Claude Code/);
    expect(r.writes).toEqual([]);
    const none = await runNode({ home: fixtureHome('empty') + '/sem-claude', now: NOW, quiet: true });
    expect(none.text).toMatch(/^Não encontrei conversas/);
  });

  test('segunda execução sai do cache; arquivo que cresceu é relido', async () => {
    const home = fixtureHome('single');
    const first = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true });
    expect(first.bundle?.diagnostics.filesRead).toBe(3);
    const second = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true });
    expect(second.bundle?.diagnostics.filesRead).toBe(0);
    expect(second.bundle?.diagnostics.filesFromCache).toBe(3);
    expect(second.bundle?.periods).toEqual(first.bundle?.periods);
    const f = join(home, '.claude/projects/-work-beta/sess-b.jsonl');
    const st = statSync(f);
    appendFileSync(f, '{"type":"mode","mode":"x","sessionId":"sess-b"}\n');
    utimesSync(f, st.atime, new Date(st.mtimeMs + 1000));
    const third = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true });
    expect(third.bundle?.diagnostics.filesRead).toBe(1);
    expect(third.bundle?.periods).toEqual(first.bundle?.periods);
  });

  test('arquivo que sumiu: o cache dele é esvaziado e sai do índice', async () => {
    const home = fixtureHome('single');
    await runNode({ home, now: NOW, quiet: true });
    const { rmSync } = await import('node:fs');
    rmSync(join(home, '.claude/projects/-work-beta/sess-b.jsonl'));
    const r = await runNode({ home, now: NOW, quiet: true });
    const index = JSON.parse(readFileSync(join(home, '.claudin/index.json'), 'utf8')) as { files: Record<string, unknown> };
    expect(Object.keys(index.files).some((p) => p.endsWith('sess-b.jsonl'))).toBe(false);
    expect(r.bundle?.periods.find((p) => p.id === '7d')?.calls).toBe(3);
  });

  test('cache estragado faz reler o arquivo, sem erro', async () => {
    const home = fixtureHome('single');
    await runNode({ home, now: NOW, quiet: true });
    const index = JSON.parse(readFileSync(join(home, '.claudin/index.json'), 'utf8')) as { files: Record<string, { cacheKey: string }> };
    const anyKey = Object.values(index.files)[0]?.cacheKey ?? '';
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(home, '.claudin/cache/files', anyKey + '.json'), '{quebrado');
    const r = await runNode({ home, now: NOW, quiet: true });
    expect(r.bundle?.periods.find((p) => p.id === '7d')?.calls).toBe(5);
    expect(existsSync(join(home, '.claudin/errors.log'))).toBe(false);
  });
});
