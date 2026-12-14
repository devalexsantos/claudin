import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderName, inScope, isNeverProject, projectScope } from '../../../plugins/claudin/src/model/scope';
import { resolveProject, worktreePaths } from '../../../plugins/claudin/src/io/project-root';
import { projectIdOf } from '../../../plugins/claudin/src/metrics/insights';
import { createHost } from '../../node-host/shim';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';

describe('regras do escopo', () => {
  const s = projectScope('/work/shop/', ['/work/shop-wt']);

  test('raiz, subpasta e cópia de trabalho entram; vizinho de nome parecido e pasta vazia não', () => {
    expect(inScope('/work/shop', s)).toBe(true);
    expect(inScope('/work/shop/web/src', s)).toBe(true);
    expect(inScope('/work/shop-wt', s)).toBe(true);
    expect(inScope('/work/shopping', s)).toBe(false);
    expect(inScope('/work', s)).toBe(false);
    expect(inScope('', s)).toBe(false);
    expect(inScope('', { kind: 'global' })).toBe(true);
  });

  test('identificador é o mesmo hash de projectIdOf, e o nome é só a pasta', () => {
    expect(s.kind === 'project' && s.id).toBe(projectIdOf('/work/shop'));
    expect(s.kind === 'project' && s.name).toBe('shop');
    expect(folderName('C:\\repos\\loja\\')).toBe('loja');
  });

  test('pasta pessoal e raiz do disco nunca são projeto', () => {
    expect(isNeverProject('/home/u/', '/home/u')).toBe(true);
    expect(isNeverProject('/', '/home/u')).toBe(true);
    expect(isNeverProject('C:\\', 'C:\\Users\\u')).toBe(true);
    expect(isNeverProject('/home/u/loja', '/home/u')).toBe(false);
  });

  test('lista de cópias de trabalho do git', () => {
    expect(worktreePaths('worktree /a/b\nHEAD 123\nbranch refs/heads/main\n\nworktree /a/c\nHEAD 456\ndetached\n')).toEqual(['/a/b', '/a/c']);
  });
});

describe('descoberta do projeto com git de verdade', () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'claudin-git-')));
  const repo = join(base, 'loja');
  const wt = join(base, 'loja-wt');
  mkdirSync(join(repo, 'web'), { recursive: true });
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' });
  git(repo, 'init', '-q');
  writeFileSync(join(repo, 'web', 'a.txt'), 'x');
  git(repo, 'add', '.');
  git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'x');
  git(repo, 'worktree', 'add', '-q', wt);
  const plain = join(base, 'sem-git');
  mkdirSync(plain);
  const hostAt = (cwd: string) => createHost({ env: {}, writableRoot: join(base, 'dados'), cwd });

  test('de uma subpasta: raiz do repositório e a cópia de trabalho', async () => {
    const s = await resolveProject(hostAt(join(repo, 'web')), '/nao/e/casa');
    expect(s).toEqual(projectScope(repo, [wt]));
  });

  test('de dentro da cópia de trabalho: o mesmo projeto', async () => {
    const s = await resolveProject(hostAt(wt), '/nao/e/casa');
    expect(s?.kind === 'project' && s.id).toBe(projectIdOf(repo));
  });

  test('sem git: a própria pasta; na pasta pessoal: não é projeto', async () => {
    expect(await resolveProject(hostAt(plain), '/nao/e/casa')).toEqual(projectScope(plain));
    expect(await resolveProject(hostAt(plain), plain)).toBeNull();
  });
});

describe('relatório do projeto no histórico projects (valores calculados à mão)', async () => {
  const home = fixtureHome('projects');
  const roots = ['/work/shop', '/work/shop-wt'];
  const proj = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', projectRoots: roots });
  const glob = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
  const p7 = (r: typeof proj) => r.bundle?.periods.find((x) => x.id === '7d');

  test('projeto: raiz (2), subpasta (1) e cópia de trabalho (1); global: as 6', () => {
    expect([p7(proj)?.calls, p7(proj)?.sessions]).toEqual([4, 3]);
    expect(p7(proj)?.spend.costUsd.total).toBeCloseTo(0.028, 10);
    expect([p7(glob)?.calls, p7(glob)?.sessions]).toEqual([6, 5]);
    expect(p7(glob)?.spend.costUsd.total).toBeCloseTo(0.042, 10);
  });

  test('o pacote diz o escopo sem caminho; o resumo diz o nome da pasta', () => {
    expect(proj.bundle?.scope).toEqual({ kind: 'project', id: projectIdOf('/work/shop'), name: 'shop' });
    expect(glob.bundle?.scope).toEqual({ kind: 'global' });
    expect(proj.text.split('\n')[0]).toMatch(/^Projeto shop · /);
    expect(glob.text.split('\n')[0]).toMatch(/todos os projetos desta máquina$/);
  });

  test('arquivos do projeto em ~/.claudin/projects/<id>/, sem caminho dentro', () => {
    const dir = `${home}/.claudin/projects/${projectIdOf('/work/shop')}/`;
    expect(proj.writes).toContain(`${dir}report.html`);
    expect(proj.writes).toContain(`${dir}last.json`);
    for (const f of [`${dir}report.html`, `${dir}last.json`]) expect(readFileSync(f, 'utf8')).not.toMatch(/\/work\/|\/home\/u/);
  });

  test('projeto sem conversas: só o aviso, sem relatório', async () => {
    const r = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', projectRoots: ['/work/vazio'] });
    expect(r.bundle).toBeNull();
    expect(r.text).toMatch(/^Não encontrei conversas com o Claude neste projeto/);
    expect(r.writes.some((w) => w.includes('/projects/') && w.endsWith('report.html'))).toBe(false);
  });

  test('na pasta pessoal: avisa que não é projeto e não grava nada', async () => {
    const h2 = fixtureHome('projects');
    const r = await runNode({ home: h2, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', cwd: h2 });
    expect(r.bundle).toBeNull();
    expect(r.text).toMatch(/^Esta pasta não é de um projeto/);
    expect(r.writes).toHaveLength(0);
  });
});
