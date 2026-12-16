// Canary (docs/07, section 5.1). Markers everywhere there is content; every command runs; afterwards,
// no marker in command output or in ~/.claudin. M8: with the analyses on, the request to the model
// carries only what the person typed and the /insights texts, cleaned; those two may come back inside ai/,
// last.json and report.html (AI blocks), never in the anonymous report.
import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixtureHome, NOW, BRT } from '../unit/helpers';
import { runNode } from '../../node-host/run';
import { CANARY, fakeSecret } from '../../scripts/gen-fixtures';
import { createFakeModel } from '../../node-host/fake-model';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? filesUnder(p) : [p]; });
}

/** Project repository: file, `.env`, file name and commit subject marked. */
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

describe('canary: no content in any output', async () => {
  const home = fixtureHome('canary');
  const project = join(home, 'work', CANARY.folder);
  makeRepo(project);
  const model = createFakeModel();
  const base = { home, now: NOW, utcOffsetMinutes: BRT, quiet: true, model } as const;
  const content = Object.entries(CANARY).filter(([k]) => k !== 'folder').map(([, v]) => v);
  /** What may go to the model and come back in the AI blocks: the typed text and /insights. */
  const toModel = new Set<string>([CANARY.prompt, CANARY.insights]);
  const outputs: { args: string; text: string }[] = [];
  const run = async (args: string) => { const r = await runNode({ ...base, args, cwd: project }); outputs.push({ args, text: r.text }); };
  for (const args of ['', 'global', 'period 2026-12-08 2026-12-14', 'config', 'help', 'hide H1', 'ai off I4', 'anon']) await run(args);
  const callsBeforeConsent = model.calls.length;
  for (const args of ['ai on', '', 'global', 'period 2026-12-08 2026-12-14', 'global period 2026-12-01 2026-12-14', 'done 1', 'done x', 'done', 'config', 'help', 'xyz',
    'hide', 'hide H1', 'hide H99', 'ai off I4', 'ai on I4', 'ai', 'global anon', 'anon']) await run(args);
  const lastWithAi = JSON.parse(readFileSync(join(home, '.claudin', 'last.json'), 'utf8')) as { ai: { state: string; analyses: unknown[] } };
  /** Files in ~/.claudin with any marker outside what is allowed. */
  const leaks = (stage: string): string[] => {
    const bad: string[] = [];
    for (const f of filesUnder(join(home, '.claudin'))) {
      const rel = f.slice(home.length);
      const t = readFileSync(f, 'utf8');
      const aiPlace = rel.startsWith('/.claudin/ai/') || rel.endsWith('/last.json') || rel.endsWith('/report.html');
      for (const m of [...content, ...SECRET_PARTS()]) if (t.includes(m) && !(aiPlace && toModel.has(m))) bad.push(`${stage} ${rel}: ${m}`);
      if (f.endsWith('report-anonimo.html') && t.includes(CANARY.folder)) bad.push(`${stage} ${rel}: pasta do projeto`);
    }
    return bad;
  };
  const leaksWithAi = leaks('com IA');
  const anonWithAi = readFileSync(join(home, '.claudin', 'report-anonimo.html'), 'utf8');
  for (const args of ['ai off', 'global', 'ai delete']) await run(args);
  // Forced error: the conversation file becomes unreadable and the cache is deleted; the error goes to errors.log and to the text.
  const conv = join(home, '.claude', 'projects', `-work-${CANARY.folder}`, 'sess-canario.jsonl');
  const cache = join(home, '.claudin', 'cache');
  chmodSync(conv, 0o000);
  execFileSync('rm', ['-rf', cache]);
  const broken = await runNode({ ...base, args: 'global' });
  chmodSync(conv, 0o644);
  outputs.push({ args: 'erro forçado', text: broken.text });

  test('the report was built and found what it should (the test does not pass by being empty)', () => {
    const last = JSON.parse(readFileSync(join(home, '.claudin', 'last.json'), 'utf8')) as { periods: { id: string; calls: number; ratings: { safety: { findings: string[] } } }[] };
    const p7 = last.periods.find((p) => p.id === '7d');
    expect(p7?.calls).toBe(48);
    expect(p7?.ratings.safety.findings).toEqual(expect.arrayContaining(['bypass-mode', 'secret-in-repo', 'env-in-git', 'secret-in-history', 'data-sent']));
  });
  test('the forced error happened and was logged', () => {
    expect(readFileSync(join(home, '.claudin', 'errors.log'), 'utf8').length).toBeGreaterThan(0);
  });
  test('text returned by each command: no marker, no part of a secret', () => {
    for (const o of outputs) {
      for (const m of [...content, ...SECRET_PARTS()]) expect(o.text.includes(m) ? `${o.args}: ${m}` : null).toBeNull();
    }
  });
  test('~/.claudin: no content marker; the project folder only outside the anonymous report', () => {
    expect(filesUnder(join(home, '.claudin')).some((f) => f.endsWith('report-anonimo.html'))).toBe(true);
    expect(leaksWithAi).toEqual([]);
    expect(leaks('depois de ai delete')).toEqual([]);
    // After deleting, neither the typed text nor /insights is left anywhere.
    for (const f of filesUnder(join(home, '.claudin'))) for (const m of toModel) expect(readFileSync(f, 'utf8').includes(m) ? `${f.slice(home.length)}: ${m}` : null).toBeNull();
  });
  test('model: no call before consent; afterwards, the analyses ran (the test does not pass by being empty)', () => {
    expect(callsBeforeConsent).toBe(0);
    expect(model.calls.length).toBeGreaterThan(0);
    expect(lastWithAi.ai.state).toBe('ready');
    expect(lastWithAi.ai.analyses.length).toBeGreaterThan(0);
  });
  test('request to the model: only the typed text and /insights; no replies, reasoning, tools, files, commands, settings or secrets', () => {
    const sent = model.calls.map((c) => `${c.system}\n${c.prompt}`).join('\n');
    expect(sent).toContain(CANARY.prompt);
    expect(sent).toContain(CANARY.insights);
    for (const m of [...content.filter((c) => !toModel.has(c)), ...SECRET_PARTS(), CANARY.folder]) expect(sent.includes(m) ? m : null).toBeNull();
  });
  test('anonymous with the analyses on: neither the typed text nor /insights', () => {
    for (const m of toModel) expect(anonWithAi.includes(m) ? m : null).toBeNull();
  });
});
