// Canário (docs/07, seção 5.1). Marcadores em todo lugar onde há conteúdo; todos os comandos rodam; depois,
// nenhum marcador em saída de comando nem em ~/.claudin. Sem análises com IA até o Marco 8: last.json e
// report.html seguem a regra de fora da pasta ai/. A chave de licença entra quando a licença existir.
import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixtureHome, NOW, BRT } from '../unit/helpers';
import { runNode } from '../../node-host/run';
import { CANARY, fakeSecret } from '../../scripts/gen-fixtures';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? filesUnder(p) : [p]; });
}

/** Repositório do projeto: arquivo, `.env`, nome de arquivo e assunto de commit marcados. */
function makeRepo(root: string) {
  const put = (rel: string, text: string) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
  put('src/app.ts', `// ${CANARY.file}\nexport const x = 1;\n`);
  put(`src/${CANARY.gitName}.ts`, 'export const y = 2;\n');
  put('.env', `SEGREDO=${CANARY.env}\nSTRIPE=${fakeSecret('stripe')}\n`);
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, env: { ...process.env, GIT_AUTHOR_DATE: '2026-12-12T12:00:00Z', GIT_COMMITTER_DATE: '2026-12-12T12:00:00Z' }, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.email=t@example.test', '-c', 'user.name=t', 'add', '-A');
  git('-c', 'user.email=t@example.test', '-c', 'user.name=t', 'commit', '-q', '-m', `fix: ${CANARY.commit}`);
}

const SECRET_PARTS = () => ['stripe', 'aws', 'github'].map((k) => fakeSecret(k as never));

describe('canário: nenhum conteúdo em saída nenhuma', async () => {
  const home = fixtureHome('canary');
  const project = join(home, 'work', CANARY.folder);
  makeRepo(project);
  const base = { home, now: NOW, utcOffsetMinutes: BRT, quiet: true } as const;
  const commands = ['', 'global', 'period 2026-12-08 2026-12-14', 'global period 2026-12-01 2026-12-14', 'done 1', 'done x', 'done', 'config', 'help', 'xyz',
    'activate', 'deactivate', 'license', 'hide', 'ai on', 'ai off', 'ai delete', 'global anon', 'anon'];
  const outputs: { args: string; text: string }[] = [];
  for (const args of commands) {
    const r = await runNode({ ...base, args, cwd: project });
    outputs.push({ args, text: r.text });
  }
  // Erro forçado: o arquivo de conversa fica ilegível e o cache é apagado; o erro vai para errors.log e para o texto.
  const conv = join(home, '.claude', 'projects', `-work-${CANARY.folder}`, 'sess-canario.jsonl');
  const cache = join(home, '.claudin', 'cache');
  chmodSync(conv, 0o000);
  execFileSync('rm', ['-rf', cache]);
  const broken = await runNode({ ...base, args: 'global' });
  chmodSync(conv, 0o644);
  outputs.push({ args: 'erro forçado', text: broken.text });
  const content = Object.entries(CANARY).filter(([k]) => k !== 'folder').map(([, v]) => v);

  test('o relatório foi gerado e achou o que devia (o teste não passa por estar vazio)', () => {
    const last = JSON.parse(readFileSync(join(home, '.claudin', 'last.json'), 'utf8')) as { periods: { id: string; calls: number; ratings: { safety: { findings: string[] } } }[] };
    const p7 = last.periods.find((p) => p.id === '7d');
    expect(p7?.calls).toBe(48);
    expect(p7?.ratings.safety.findings).toEqual(expect.arrayContaining(['bypass-mode', 'secret-in-repo', 'env-in-git', 'secret-in-history', 'data-sent']));
  });
  test('o erro forçado aconteceu e foi registrado', () => {
    expect(readFileSync(join(home, '.claudin', 'errors.log'), 'utf8').length).toBeGreaterThan(0);
  });
  test('texto devolvido por cada comando: nenhum marcador, nenhuma parte de segredo', () => {
    for (const o of outputs) {
      for (const m of [...content, ...SECRET_PARTS()]) expect(o.text.includes(m) ? `${o.args}: ${m}` : null).toBeNull();
    }
  });
  test('~/.claudin: nenhum marcador de conteúdo; a pasta do projeto só fora do anônimo', () => {
    const files = filesUnder(join(home, '.claudin'));
    expect(files.some((f) => f.endsWith('report-anonimo.html'))).toBe(true);
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const m of [...content, ...SECRET_PARTS()]) expect(t.includes(m) ? `${f.slice(home.length)}: ${m}` : null).toBeNull();
      if (f.endsWith('report-anonimo.html')) expect(t.includes(CANARY.folder)).toBe(false);
    }
  });
});
