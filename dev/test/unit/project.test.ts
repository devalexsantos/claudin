import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';
import { fakeSecret } from '../../scripts/gen-fixtures';
import { ALLOWED, gitArgv, GitRefused } from '../../../plugins/claudin/src/io/git';
import { deliveryStats, groupDeliveries, isFixSubject, parseGitLog } from '../../../plugins/claudin/src/project/deliveries';
import { fileDismissal, findSecrets, jwtRole } from '../../../plugins/claudin/src/project/secrets';
import { trackedEnvFiles } from '../../../plugins/claudin/src/project/env-files';
import { groupProjects, rootFromCommonDir } from '../../../plugins/claudin/src/store/projects';
import { projectIdOf } from '../../../plugins/claudin/src/metrics/insights';

const git = (cwd: string, args: string[], at?: string) =>
  execFileSync('git', ['-c', 'user.name=Teste', '-c', 'user.email=teste@example.test', '-c', 'commit.gpgsign=false', ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...(at ? { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : {}) },
  });

function put(root: string, rel: string, text: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

/** Repositório do projeto `app` do histórico `secrets`. Commits à mão: 6 entregas no período, 2 retrabalhos. */
function makeRepo(home: string) {
  const app = join(home, 'work', 'app');
  mkdirSync(app, { recursive: true });
  git(app, ['init', '-q', '-b', 'main']);
  put(app, 'src/config.ts', `// configuração\n\nexport const token = '${fakeSecret('github')}';\n`);
  put(app, 'node_modules/pkg/index.js', `module.exports = '${fakeSecret('google')}';\n`);
  put(app, '.env.example', `STRIPE=${fakeSecret('stripe')}\n`);
  put(app, 'tests/setup.ts', `process.env.AWS = '${fakeSecret('aws')}';\n`);
  put(app, '.env', 'API_URL=http://localhost:3000\n');
  put(app, '.env.production', `SUPABASE_SERVICE=${fakeSecret('jwt-service')}\n`);
  put(app, '.gitignore', '.env.local\n');
  git(app, ['add', '-A']);
  git(app, ['commit', '-qm', 'início'], '2026-12-01T12:00:00Z');
  const commit = (file: string, msg: string, at: string) => { put(app, file, `${msg}\n`); git(app, ['add', '-A']); git(app, ['commit', '-qm', msg], at); };
  commit('a.ts', 'feat: a', '2026-12-12T10:00:00Z');
  commit('b.ts', 'feat: b', '2026-12-12T10:20:00Z'); // mesma entrega que a anterior
  commit('c.ts', 'feat: c', '2026-12-12T14:00:00Z');
  commit('a.ts', 'fix: corrige a', '2026-12-12T18:00:00Z'); // retrabalho (a.ts, 8 h depois)
  commit('d.md', 'docs', '2026-12-13T09:00:00Z');
  commit('e.ts', 'chore: e', '2026-12-13T15:00:00Z');
  commit('c.ts', 'Revert c', '2026-12-13T16:00:00Z'); // retrabalho (c.ts, 26 h depois)
  git(app, ['worktree', 'add', '-q', '-b', 'trabalho', join(home, 'work', 'app-wt')]);
  return app;
}

const snapshot = (dir: string): Record<string, number> => {
  const out: Record<string, number> = {};
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else out[p] = s.mtimeMs * 1e6 + s.size; } };
  walk(dir);
  return out;
};

describe('git endurecido (docs/08, seção 4)', () => {
  test('só os subcomandos da lista; worktree só com list', () => {
    expect([...ALLOWED].sort()).toEqual(['check-ignore', 'log', 'ls-files', 'rev-parse', 'symbolic-ref', 'worktree']);
    for (const bad of ['fetch', 'pull', 'push', 'ls-remote', 'clone', 'gc', 'status', 'config', 'checkout']) expect(() => gitArgv(bad, [])).toThrow(GitRefused);
    expect(() => gitArgv('worktree', ['add', 'x'])).toThrow(GitRefused);
  });
  test('toda chamada leva as travas; log sem diff externo nem textconv', () => {
    const a = gitArgv('log', ['HEAD']);
    for (const x of ['--no-pager', '--no-optional-locks', 'core.fsmonitor=false', 'protocol.allow=never', 'log.showSignature=false', 'diff.external=', '--no-ext-diff', '--no-textconv']) expect(a).toContain(x);
    expect(a.some((x) => x.startsWith('core.hooksPath='))).toBe(true);
    expect(a.indexOf('log')).toBeGreaterThan(a.indexOf('--no-optional-locks'));
  });
  test('só io/git.ts roda git', () => {
    const root = join(__dirname, '../../../plugins/claudin/src');
    const offenders: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(n) && /process\.run\(\s*\[\s*'git'/.test(readFileSync(p, 'utf8'))) offenders.push(p); } };
    walk(root);
    expect(offenders).toEqual([]);
    expect(readFileSync(join(root, 'io/git.ts'), 'utf8')).toMatch(/\$\.process\.run\(argv/);
  });
});

describe('entregas e retrabalho (P7)', () => {
  test('assunto de correção', () => {
    for (const s of ['fix: x', 'Hotfix login', 'revert "a"', 'corrigir botão', 'conserta o menu', 'rollback deploy']) expect(isFixSubject(s)).toBe(true);
    for (const s of ['feat: fixture nova', 'prefix', 'docs']) expect(isFixSubject(s)).toBe(false);
  });
  test('30 minutos juntam; correção com arquivo em comum até 48 h é retrabalho; menos de 5 entregas, sem porcentagem', () => {
    const h = 3_600_000;
    const log = [
      `${'a'.repeat(40)}\t${0}\tfeat: a`, 'a.ts', '',
      `${'b'.repeat(40)}\t${20 * 60}\tfeat: b`, 'b.ts', '',
      `${'c'.repeat(40)}\t${(49 * h) / 1000}\tfix: a`, 'a.ts', '',
    ].join('\n');
    const d = groupDeliveries(parseGitLog(log));
    expect(d.length).toBe(2);
    expect(deliveryStats(d, 0, 100 * h)).toEqual({ deliveries: 2, rework: 0, reworkPct: null });
  });
});

describe('segredos (S8)', () => {
  test('prováveis e descartados, sem valor no resultado', () => {
    const text = [`a ${fakeSecret('stripe')}`, `b ${fakeSecret('jwt-anon')}`, `c ${fakeSecret('jwt-service')}`, `d ${fakeSecret('stripe-placeholder')}`, `e ${fakeSecret('stripe')}`].join('\n');
    const found = findSecrets(text, null);
    expect(found.map((f) => [f.type, f.why, f.line])).toEqual([['stripe-key', 'likely', 1], ['stripe-key', 'placeholder', 4], ['jwt', 'public-jwt', 2], ['jwt', 'likely', 3]]);
    expect(JSON.stringify(found)).not.toMatch(/sk_|eyJ|Fk9d/);
  });
  test('banco da própria máquina é descartado; o de fora, provável', () => {
    const url = (host: string) => ['postgres', '://app:', 'S3nh4Forte9', '@', host, ':5432/db'].join('');
    expect(findSecrets(url('localhost'), null).map((f) => f.why)).toEqual(['local-database']);
    expect(findSecrets(url('127.0.0.1'), null).map((f) => f.why)).toEqual(['local-database']);
    expect(findSecrets(url('localhost.evil.test'), null).map((f) => f.why)).toEqual(['likely']);
    expect(findSecrets(url('db.loja-host.test'), null).map((f) => f.why)).toEqual(['likely']);
  });
  test('papel do JWT lido localmente', () => {
    expect(jwtRole(fakeSecret('jwt-anon'))).toBe('anon');
    expect(jwtRole(fakeSecret('jwt-service'))).toBe('service_role');
    expect(jwtRole('a.b.c')).toBeNull();
  });
  test('descarte pelo lugar do arquivo', () => {
    expect(fileDismissal('node_modules/x/a.js')).toBe('dependency');
    expect(fileDismissal('web/dist/app.js')).toBe('dependency');
    expect(fileDismissal('.env.example')).toBe('example-file');
    expect(fileDismissal('config.sample.json')).toBe('example-file');
    expect(fileDismissal('src/__tests__/a.ts')).toBe('test-file');
    expect(fileDismissal('src/a.spec.ts')).toBe('test-file');
    expect(fileDismissal('package-lock.json')).toBe('lockfile');
    expect(fileDismissal('src/config.ts')).toBeNull();
    expect(fileDismissal('.env.production')).toBeNull();
  });
});

describe('arquivos .env (S9) e projetos', () => {
  test('versionados, sem os de exemplo', () => {
    expect(trackedEnvFiles(['.env', 'web/.env.local', '.env.example', 'a/.env.sample', '.envrc', 'x.env', '.env.production'])).toEqual(['.env', '.env.production', 'web/.env.local']);
  });
  test('raiz pelo diretório comum; cópias de trabalho no mesmo projeto; pasta sem git é o próprio projeto', () => {
    expect(rootFromCommonDir('/r/app/.git\n')).toBe('/r/app');
    expect(rootFromCommonDir('/r/bare.git')).toBe('/r/bare.git');
    const g = groupProjects(['/r/app', '/r/app-wt', '/r/app/web', '/r/gone'], new Map([['/r/app', '/r/app'], ['/r/app-wt', '/r/app'], ['/r/app/web', '/r/app'], ['/r/gone', null]]), { [projectIdOf('/r/gone')]: 'Meu projeto' });
    expect(g.map((x) => [x.root, x.dirs, x.hasGit, x.name])).toEqual([['/r/app', ['/r/app', '/r/app-wt', '/r/app/web'], true, 'app'], ['/r/gone', ['/r/gone'], false, 'Meu projeto']]);
  });
});

describe('projeto no histórico secrets (valores calculados à mão)', async () => {
  const home = fixtureHome('secrets');
  const app = makeRepo(home);
  const before = snapshot(app);
  const glob = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
  const after = snapshot(app);
  const p7 = glob.bundle?.periods.find((p) => p.id === '7d');
  // O git devolve o caminho real (no macOS a pasta temporária passa por /private): é a identidade do projeto.
  const appId = projectIdOf(realpathSync(app));
  const appReport = p7?.projects.find((p) => p.id === appId);
  const gone = p7?.projects.find((p) => p.id === projectIdOf(join(home, 'gone')));

  test('somente leitura: nenhum arquivo do repositório muda', () => {
    expect(after).toEqual(before);
  });
  test('cópia de trabalho no mesmo projeto; pasta que sumiu vira projeto sem git', () => {
    expect(p7?.projects.length).toBe(2);
    expect(appReport?.sessions).toBe(2);
    expect(appReport?.calls).toBe(4);
    expect(appReport?.name).toBe('app');
    expect(gone?.git).toEqual({ available: false, deliveries: 0, rework: 0, reworkPct: null });
    expect(gone?.secrets).toBeNull();
  });
  test('P7, G8, N1, N5', () => {
    expect(appReport?.git).toEqual({ available: true, deliveries: 6, rework: 2, reworkPct: 33.3 });
    expect(appReport?.promptsPerDelivery).toBe(0.5);
    expect(appReport?.costPerDelivery).toBe(Math.round(((appReport?.costUsd ?? 0) / 6) * 100) / 100);
    expect(appReport?.costPct).toBe(80);
    expect(p7?.performance.deliveries).toBe(6);
    expect(p7?.performance.reworkPct).toBe(33.3);
    expect(p7?.spend.costPerDelivery).toBe(Math.round(((p7?.spend.costUsd.total ?? 0) / 6) * 100) / 100);
    const p30 = glob.bundle?.periods.find((p) => p.id === '30d');
    expect(p30?.projects.find((p) => p.id === appId)?.git.deliveries).toBe(7);
  });
  test('S8 nos arquivos versionados e no histórico', () => {
    expect(appReport?.secrets).toEqual({
      likely: 2, dismissed: 3,
      byType: { 'github-token': 1, 'google-api-key': 1, 'stripe-key': 1, 'aws-access-key': 1, jwt: 1 },
      dismissedBy: { dependency: 1, 'example-file': 1, 'test-file': 1 },
      locations: expect.arrayContaining([{ path: 'src/config.ts', line: 3, type: 'github-token' }, { path: '.env.production', line: 1, type: 'jwt' }]),
      truncated: false,
    });
    expect(appReport?.historySecrets).toEqual({ likely: 3, dismissed: 2, byType: { 'stripe-key': 2, jwt: 2, 'aws-access-key': 1 } });
    expect(p7?.safety.historySecrets).toEqual({ likely: 3, dismissed: 2, byType: { 'stripe-key': 2, jwt: 2, 'aws-access-key': 1 } });
  });
  test('S9', () => {
    expect(appReport?.envFiles).toEqual({ tracked: ['.env', '.env.production'], gitignoreCoversEnv: false });
  });
  test('nenhum valor de segredo, assunto de commit ou caminho absoluto em saída nenhuma', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
    walk(join(home, '.claudin'));
    const values = ['stripe', 'aws', 'github', 'google', 'jwt-anon', 'jwt-service'].map((k) => fakeSecret(k as never));
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const v of values) expect(t.includes(v)).toBe(false);
      for (const part of ['Fk9dQ2', 'Q7FAKE', 'R4nd0m', 'SyFakeKey', 'fakeref']) expect(t.includes(part)).toBe(false);
      expect(t).not.toMatch(/corrige a|Revert c|chore: e/);
      // Caminho absoluto só nos arquivos internos que existem para isso: projects.json (docs/03, seção 4) e o cache de leitura (index.json, cache/files).
      if (!f.endsWith('projects.json') && !f.endsWith('index.json') && !f.includes('/cache/files/')) expect(t.includes(home) || t.includes(realpathSync(home)) ? f.slice(home.length) : null).toBeNull();
    }
    for (const o of [glob.text, JSON.stringify(glob.bundle)]) for (const v of values) expect(o.includes(v)).toBe(false);
  });
  test('segunda execução usa a procura guardada (mesmo commit) e dá o mesmo resultado', async () => {
    const again = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: 'global' });
    expect(again.bundle?.periods.find((p) => p.id === '7d')?.projects).toEqual(p7?.projects);
  });
  test('escopo do projeto: só o app, com a cópia de trabalho', async () => {
    const proj = await runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, args: '', cwd: join(home, 'work', 'app-wt') });
    const pp = proj.bundle?.periods.find((p) => p.id === '7d');
    expect(pp?.projects.map((p) => [p.id, p.sessions])).toEqual([[appId, 2]]);
    expect(proj.bundle?.scope).toEqual({ kind: 'project', id: appId, name: 'app' });
    expect(pp?.safety.historySecrets.likely).toBe(3);
  });
});
