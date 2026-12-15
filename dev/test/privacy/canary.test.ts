// Canário (docs/07, seção 5.1). Marcadores em todo lugar onde há conteúdo; todos os comandos rodam; depois,
// nenhum marcador em saída de comando nem em ~/.claudin. Marco 8: com as análises ligadas, o pedido ao modelo
// leva só o que a pessoa digitou e os textos do /insights, limpos; esses dois podem voltar dentro de ai/, de
// last.json e de report.html (blocos de IA), nunca no anônimo. Marco 11: a chave de licença só em license.json.
import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fixtureHome, NOW, BRT } from '../unit/helpers';
import { runNode } from '../../node-host/run';
import { CANARY, fakeSecret } from '../../scripts/gen-fixtures';
import { createFakeModel } from '../../node-host/fake-model';
import { STUB_TEST_KEY } from '../../../plugins/claudin/src/license/providers/stub';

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
  const model = createFakeModel();
  const base = { home, now: NOW, utcOffsetMinutes: BRT, quiet: true, model } as const;
  const content = Object.entries(CANARY).filter(([k]) => k !== 'folder').map(([, v]) => v);
  /** O que pode ir ao modelo e voltar nos blocos de IA: o digitado e o /insights. */
  const toModel = new Set<string>([CANARY.prompt, CANARY.insights]);
  const outputs: { args: string; text: string }[] = [];
  const run = async (args: string) => { const r = await runNode({ ...base, args, cwd: project }); outputs.push({ args, text: r.text }); };
  for (const args of ['', 'global', 'period 2026-12-08 2026-12-14', 'config', 'help', 'hide H1', 'ai off I4', 'anon']) await run(args);
  const callsBeforeConsent = model.calls.length;
  for (const args of ['ai on', '', 'global', 'period 2026-12-08 2026-12-14', 'global period 2026-12-01 2026-12-14', 'done 1', 'done x', 'done', 'config', 'help', 'xyz',
    'activate', 'deactivate', 'license', `activate ${STUB_TEST_KEY}`, 'license', `activate ${STUB_TEST_KEY}`, 'activate CLAUDIN-TESTE-OUTRO', 'hide', 'hide H1', 'hide H99', 'ai off I4', 'ai on I4', 'ai', 'global anon', 'anon']) await run(args);
  const lastWithAi = JSON.parse(readFileSync(join(home, '.claudin', 'last.json'), 'utf8')) as { ai: { state: string; analyses: unknown[] } };
  /** Arquivos de ~/.claudin com algum marcador fora do permitido. */
  const leaks = (stage: string): string[] => {
    const bad: string[] = [];
    for (const f of filesUnder(join(home, '.claudin'))) {
      const rel = f.slice(home.length);
      const t = readFileSync(f, 'utf8');
      const aiPlace = rel.startsWith('/.claudin/ai/') || rel.endsWith('/last.json') || rel.endsWith('/report.html');
      for (const m of [...content, ...SECRET_PARTS()]) if (t.includes(m) && !(aiPlace && toModel.has(m))) bad.push(`${stage} ${rel}: ${m}`);
      if (f.endsWith('report-anonimo.html') && t.includes(CANARY.folder)) bad.push(`${stage} ${rel}: pasta do projeto`);
      if (t.includes(STUB_TEST_KEY) && !rel.endsWith('/.claudin/license.json')) bad.push(`${stage} ${rel}: chave da licença`);
    }
    return bad;
  };
  const leaksWithAi = leaks('com IA');
  const anonWithAi = readFileSync(join(home, '.claudin', 'report-anonimo.html'), 'utf8');
  for (const args of ['ai off', 'global', 'ai delete']) await run(args);
  // Erro forçado: o arquivo de conversa fica ilegível e o cache é apagado; o erro vai para errors.log e para o texto.
  const conv = join(home, '.claude', 'projects', `-work-${CANARY.folder}`, 'sess-canario.jsonl');
  const cache = join(home, '.claudin', 'cache');
  chmodSync(conv, 0o000);
  execFileSync('rm', ['-rf', cache]);
  const broken = await runNode({ ...base, args: 'global' });
  chmodSync(conv, 0o644);
  outputs.push({ args: 'erro forçado', text: broken.text });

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
      expect(o.text.includes(STUB_TEST_KEY) ? `${o.args}: chave da licença` : null).toBeNull();
    }
    // A chave mascarada aparece em /claudin license, e o teste não passa por estar vazio.
    expect(outputs.some((o) => o.args === 'license' && o.text.includes('XXXX…0000'))).toBe(true);
  });
  test('~/.claudin: nenhum marcador de conteúdo; a pasta do projeto só fora do anônimo', () => {
    expect(filesUnder(join(home, '.claudin')).some((f) => f.endsWith('report-anonimo.html'))).toBe(true);
    expect(leaksWithAi).toEqual([]);
    expect(leaks('depois de ai delete')).toEqual([]);
    // Depois de apagar, nem o digitado nem o /insights sobram em lugar nenhum.
    for (const f of filesUnder(join(home, '.claudin'))) for (const m of toModel) expect(readFileSync(f, 'utf8').includes(m) ? `${f.slice(home.length)}: ${m}` : null).toBeNull();
  });
  test('modelo: nenhuma chamada antes do consentimento; depois, as análises rodaram (o teste não passa por estar vazio)', () => {
    expect(callsBeforeConsent).toBe(0);
    expect(model.calls.length).toBeGreaterThan(0);
    expect(lastWithAi.ai.state).toBe('ready');
    expect(lastWithAi.ai.analyses.length).toBeGreaterThan(0);
  });
  test('pedido ao modelo: só o digitado e o /insights; nada de resposta, raciocínio, ferramenta, arquivo, comando, configuração ou segredo', () => {
    const sent = model.calls.map((c) => `${c.system}\n${c.prompt}`).join('\n');
    expect(sent).toContain(CANARY.prompt);
    expect(sent).toContain(CANARY.insights);
    for (const m of [...content.filter((c) => !toModel.has(c)), ...SECRET_PARTS(), CANARY.folder, STUB_TEST_KEY]) expect(sent.includes(m) ? m : null).toBeNull();
  });
  test('anônimo com as análises ligadas: nem o digitado nem o /insights', () => {
    for (const m of toModel) expect(anonWithAi.includes(m) ? m : null).toBeNull();
  });
});
