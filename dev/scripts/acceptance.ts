// Aceite contra o Teste 2 (plan.md, M1, tarefa 11). Só imprime números; nunca conteúdo.
// Usa uma pasta de dados temporária: nunca o ~/.claudin de verdade.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { recordsFromText } from '../../plugins/claudin/src/parse/file-records';
import { assemble, sessionsIn } from '../../plugins/claudin/src/parse/assemble';
import { runNode } from '../node-host/run';
import { parseInstant } from '../../plugins/claudin/src/util/time';
import type { PeriodReport } from '../../plugins/claudin/src/report/bundle';

type Row = { item: string; got: string; want: string; verdict: 'ok' | 'FALHA' | 'pendente' };
const rows: Row[] = [];
const fmt = (n: number) => (Math.abs(n) >= 1e5 ? `${(n / 1e6).toFixed(2)} mi` : String(Math.round(n * 10) / 10));
function near(item: string, got: number, want: number, tolPct: number) {
  const ok = want === 0 ? got === 0 : Math.abs(got - want) / want <= tolPct / 100;
  rows.push({ item, got: fmt(got), want: `${fmt(want)} ±${tolPct}%`, verdict: ok ? 'ok' : 'FALHA' });
}
function points(item: string, got: number, want: number, tol: number) {
  rows.push({ item, got: `${got}`, want: `${want} ±${tol}`, verdict: Math.abs(got - want) <= tol ? 'ok' : 'FALHA' });
}
function eq(item: string, got: number | string, want: number | string) {
  rows.push({ item, got: String(got), want: String(want), verdict: got === want ? 'ok' : 'FALHA' });
}
const pending = (item: string, want: string) => rows.push({ item, got: '-', want, verdict: 'pendente' });

const argHome = process.argv.indexOf('--home');
const home = argHome > 0 ? (process.argv[argHome + 1] as string) : join(homedir(), '.claudin-dev', 'amostras', 'teste2');
const spec = JSON.parse(readFileSync(new URL('../test/acceptance/teste2.expected.json', import.meta.url), 'utf8'));
const e = spec.expected;
const from = parseInstant(spec.window.from) as number;
const to = parseInstant(spec.window.to) as number;
const data = mkdtempSync(join(tmpdir(), 'claudin-aceite-'));

const t0 = performance.now();
const r = await runNode({ home, dataDir: data, customFrom: from, customTo: to, utcOffsetMinutes: -180, now: Date.parse('2026-12-14T12:00:00Z'), quiet: true });
const seconds = (performance.now() - t0) / 1000;
rmSync(data, { recursive: true, force: true });
const p = r.bundle?.periods.find((x) => x.id === 'custom') as PeriodReport | undefined;
if (!p) { console.error('sem período personalizado no pacote'); process.exit(1); }
const s = p.spend;

const calls = p.calls;
rows.push({ item: 'chamadas', got: String(calls), want: `${e.calls.min} a ${e.calls.max}`, verdict: calls >= e.calls.min && calls <= e.calls.max ? 'ok' : 'FALHA' });
eq('conversas principais', p.sessions, e.mainSessions.equals);
eq('dias com uso', p.window.activeDays, e.activeDays.equals);
eq('modelo único', s.byModel.length === 1 ? (s.byModel[0]?.model ?? '') : `${s.byModel.length} modelos`, 'claude-opus-5-5');
near('tokens no total', s.tokens.total, e.tokens.total.value, e.tokens.total.tolerancePct);
near('leitura do cache', s.tokens.cacheRead, e.tokens.cacheRead.value, e.tokens.cacheRead.tolerancePct);
near('escrita no cache', s.tokens.cacheWrite5m + s.tokens.cacheWrite1h, e.tokens.cacheWrite.value, e.tokens.cacheWrite.tolerancePct);
near('saída', s.tokens.output, e.tokens.output.value, e.tokens.output.tolerancePct);
near('entrada', s.tokens.input, e.tokens.input.value, e.tokens.input.tolerancePct);
for (const d of e.tokensByDay) near(`tokens em ${d.day}`, s.byDay.find((x) => x.day === d.day)?.tokens ?? 0, d.value, d.tolerancePct);
points('parcela de agentes auxiliares (pontos)', s.subagentShare.tokensPct, e.subagentShare.tokensPct, e.subagentShare.tolerancePoints);
near('chamadas acima de 150 mil', s.above150k.calls, e.above150k.calls, 0);
points('tokens acima de 150 mil (%)', s.above150k.tokensPct, e.above150k.tokensPct, e.above150k.tolerancePoints);
near('chamadas acima de 200 mil', s.above200k.calls, e.above200k.calls, 0);
points('tokens acima de 200 mil (%)', s.above200k.tokensPct, e.above200k.tokensPct, e.above200k.tolerancePoints);
near('maior contexto', s.maxContextTokens, e.maxContextTokens.value, e.maxContextTokens.tolerancePct);
const cost = s.costUsd.total;
const cmin = e.costUsd.min * (1 - e.costUsd.tolerancePct / 100);
const cmax = e.costUsd.max * (1 + e.costUsd.tolerancePct / 100);
rows.push({ item: 'custo equivalente (US$)', got: cost === null ? 'sem preço' : cost.toFixed(2), want: `${e.costUsd.min} a ${e.costUsd.max}`, verdict: cost !== null && cost >= cmin && cost <= cmax ? 'ok' : 'FALHA' });
rows.push({ item: 'tempo no substituto em Node (s)', got: seconds.toFixed(1), want: `< ${e.limits.runtimeSecondsBelow}`, verdict: seconds < e.limits.runtimeSecondsBelow ? 'ok' : 'FALHA' });
eq('compactações', p.counters.compactions, e.compactions.equals);
eq('conversas em mais de um dia', p.counters.multiDaySessions, e.multiDaySessions.equals);
const other = s.byActivity.find((a) => a.activity === 'other')?.costPct ?? 0;
rows.push({ item: 'atividade "outro" no custo (%)', got: String(other), want: `< ${e.limits.otherActivityCostPctBelow}`, verdict: other < e.limits.otherActivityCostPctBelow ? 'ok' : 'FALHA' });
const a1 = s.whereItWent;
const a1sum = a1 ? Math.round((a1.rereadAfterPausePct + a1.helpersPct + a1.longConversationsPct + a1.restPct) * 10) / 10 : null;
rows.push({ item: 'A1 soma 100', got: String(a1sum), want: '100', verdict: a1sum === 100 ? 'ok' : 'FALHA' });
// Segurança (Marco 4): S1 a S7 no período do Teste 2. Só contagens e o tipo de cada extensão; nunca nome nem valor.
{
  const sf = p.safety;
  const es = e.safety;
  eq('regras de liberar', sf.rules.allow, es.rules.allow);
  eq('regras de perguntar', sf.rules.ask, es.rules.ask);
  eq('regras de negar', sf.rules.deny, es.rules.deny);
  points('regras amplas', sf.rules.broadRules, es.broadRules.value, es.broadRules.toleranceAbs);
  const modes = Object.entries(sf.permissionModes);
  eq('todas as conversas no modo', modes.length === 1 ? (modes[0]?.[0] ?? '') : modes.map(([m, n]) => `${m} ${n}`).join(', '), es.allSessionsInMode);
  eq('travas', sf.guards, es.guards.equals);
  eq('comandos remotos', sf.remote.read + sf.remote.change + sf.remote.unknown, es.remoteCommands.equals);
  eq('pedidos à web', sf.webRequests, es.webRequests.total);
  eq('pedidos que enviam dados', sf.dataSendingRequests, es.webRequests.sendingData);
  eq('comandos destrutivos', sf.destructiveCommands.total, es.destructiveCommands.total);
  eq('destrutivos: rm', sf.destructiveCommands.byProgram['rm'] ?? 0, es.destructiveCommands.byProgram.rm);
  eq('destrutivos: git', sf.destructiveCommands.byProgram['git'] ?? 0, es.destructiveCommands.byProgram.git);
  const ext = sf.thirdPartyExtensions;
  rows.push({ item: 'extensões de terceiros', got: `${ext.total} (${Object.entries(ext.byKind).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ')})`, want: `${es.thirdPartyExtensions.min} a ${es.thirdPartyExtensions.max}`, verdict: ext.total >= es.thirdPartyExtensions.min && ext.total <= es.thirdPartyExtensions.max ? 'ok' : 'FALHA' });
  console.log(`informativo: extensões que veem os dados das ferramentas ${ext.seeingToolData}; ClaudIn listado à parte: ${sf.selfListed ? 'sim' : 'não'}; arquivos de configuração lidos ${sf.configFiles}`);
  console.log(`informativo: N11 ${p.insights.highImpact.byKind.map((k) => `${k.kind} ${k.count} (sem perguntar ${k.inUnattendedMode}, com regra de perguntar ${k.coveredByAskRule})`).join('; ')}`);
  console.log(`informativo: N12 ${p.insights.sensitiveFiles.byKind.filter((k) => k.edits > 0).map((k) => `${k.kind} ${k.edits} em ${k.sessions} conversa(s)`).join('; ') || 'nenhum'}`);
}
// Projeto (Marco 5): S8 e S9 somados nos projetos do período; P7 informativo. Só contagens.
{
  const ep = e.projects;
  const env = p.projects.reduce((a, x) => a + x.envFiles.tracked.length, 0);
  eq('arquivos .env versionados (soma)', env, ep.trackedEnvFilesTotal.equals);
  const withEnv = p.projects.filter((x) => x.envFiles.tracked.length > 0);
  eq('.gitignore cobre .env (projetos com .env versionado)', withEnv.length > 0 && withEnv.every((x) => x.envFiles.gitignoreCoversEnv === true) ? 'true' : 'false', String(ep.gitignoreCoversEnv));
  const likelyFiles = p.projects.reduce((a, x) => a + (x.secrets?.likely ?? 0), 0);
  const dismissedFiles = p.projects.reduce((a, x) => a + (x.secrets?.dismissed ?? 0), 0);
  eq('segredos prováveis nos arquivos versionados', likelyFiles, ep.secretsLikelyInTrackedFiles.equals);
  near('segredos descartados nos arquivos versionados', dismissedFiles, ep.secretsDismissedInTrackedFiles.value, ep.secretsDismissedInTrackedFiles.tolerancePct);
  points('segredos prováveis no histórico (S8)', p.safety.historySecrets.likely, e.safety.historySecretsLikely.value, e.safety.historySecretsLikely.toleranceAbs);
  console.log(`informativo: projetos ${p.projects.length}; com git ${p.projects.filter((x) => x.git.available).length}; entregas ${p.performance.deliveries} (retrabalho ${p.performance.reworkPct ?? '-'}%); descartados no histórico ${p.safety.historySecrets.dismissed}; motivos nos arquivos ${JSON.stringify(Object.assign({}, ...p.projects.map((x) => x.secrets?.dismissedBy ?? {})))}`);
}
// Régua (Marco 7): as três notas do período do Teste 2. Achados e primeiras ações só como informação (ids, sem conteúdo).
for (const pillar of ['spend', 'performance', 'safety'] as const) eq(`nota de ${pillar}`, p.ratings[pillar].rating, e.ratings[pillar]);
console.log(`informativo: achados ${JSON.stringify(Object.fromEntries((['spend', 'performance', 'safety'] as const).map((x) => [x, p.ratings[x].findings])))}; ações ${p.actions.filter((a) => !a.following).map((a) => `${a.n}:${a.id}${a.gain ? `(${a.gain.kind} ${a.gain.pct}%)` : ''}`).join(', ')}`);

const perf = p.performance;
const toolMin = perf.split?.toolMinutes ?? null;
console.log(`informativo: tempo de ferramenta ${toolMin ?? 'sem divisão'} min (medição manual: ${spec.informative.toolMinutesInWeek}; mesma ordem de grandeza)`);
console.log(`informativo: tempo ativo ${perf.activeMinutes} min; modelo ${perf.split?.modelMinutes ?? '-'}; usuário ${perf.split?.userMinutes ?? '-'}; pausas longas ${perf.longPauses}; conversas de vários dias ${perf.multiDaySessions}`);
console.log(`informativo: tempo de resposta por faixa: ${perf.modelSecondsByBand.map((b) => `${b.band} ${b.medianSeconds}s (${b.calls})`).join(', ') || '-'}`);
console.log(`informativo: ferramentas sem resultado obtido ${p.counters.unpairedToolUses} (medição manual: ${spec.informative.unpairedToolUsesManual.value}; fora do aceite)`);
// Escopo por projeto (docs/13, seção 4): agrupa as conversas da janela por repositório, roda o relatório de cada
// projeto e confere que as conversas do Teste 2 se encaixam neles. Só números; projetos sem nome (projeto-1, -2...).
{
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (f.endsWith('.jsonl') && statSync(f).mtimeMs >= from) files.push(f);
    }
  };
  walk(join(home, '.claude', 'projects'));
  const records = files.map((f) => {
    const isSub = f.includes('/subagents/');
    return recordsFromText({ sessionId: isSub ? basename(join(f, '..', '..')) : basename(f, '.jsonl'), isSubagentFile: isSub }, readFileSync(f, 'utf8'));
  });
  const paths = [...new Set(sessionsIn(assemble(records), { from, to }).map((x) => x.projectPath).filter((x) => x.length > 0))];
  const mainRootOf = (dir: string): string => {
    try {
      const list = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return list.split('\n').find((l) => l.startsWith('worktree '))?.slice(9).trim() || dir;
    } catch {
      return dir;
    }
  };
  const groups = new Map<string, Set<string>>();
  for (const dir of paths) {
    const root = mainRootOf(dir);
    const g = groups.get(root) ?? new Set<string>();
    g.add(dir);
    groups.set(root, g);
  }
  const projects: { calls: number; tokens: number }[] = [];
  for (const [root, dirs] of groups) {
    const d2 = mkdtempSync(join(tmpdir(), 'claudin-aceite-'));
    const rp = await runNode({ home, dataDir: d2, args: '', projectRoots: [root, ...[...dirs].filter((x) => x !== root && !x.startsWith(root + '/'))], customFrom: from, customTo: to, utcOffsetMinutes: -180, now: Date.parse('2026-12-14T12:00:00Z'), quiet: true });
    rmSync(d2, { recursive: true, force: true });
    const pc = rp.bundle?.periods.find((x) => x.id === 'custom');
    if (pc && pc.calls > 0) projects.push({ calls: pc.calls, tokens: pc.spend.tokens.total });
  }
  projects.sort((a, b) => b.calls - a.calls);
  projects.forEach((x, i) => console.log(`informativo: projeto-${i + 1}: ${x.calls} chamadas, ${(x.tokens / 1e6).toFixed(2)} mi`));
  const convs: { ref: string; calls: number; tokens: number }[] = e.sessions.map((x: { ref: string; calls: number; tokens: number }) => ({ ref: x.ref, calls: x.calls, tokens: x.tokens }));
  // Procura um jeito de pôr cada conversa do Teste 2 num projeto tal que cada projeto bata (chamadas exatas, tokens ±1%).
  let fit: number[] | null = null;
  const assign = (i: number, acc: number[]): void => {
    if (fit) return;
    if (i === convs.length) {
      const ok = projects.every((p, k) => {
        const mine = convs.filter((_, j) => acc[j] === k);
        const calls = mine.reduce((s2, x) => s2 + x.calls, 0);
        const tok = mine.reduce((s2, x) => s2 + x.tokens, 0);
        return calls === p.calls && (tok === 0 ? p.tokens === 0 : Math.abs(p.tokens - tok) / tok <= 0.01);
      });
      if (ok) fit = [...acc];
      return;
    }
    for (let k = 0; k < projects.length; k++) assign(i + 1, [...acc, k]);
  };
  assign(0, []);
  const found = fit as number[] | null;
  rows.push({ item: 'projetos batem com as conversas', got: found ? convs.map((c, j) => `${c.ref.split(' ')[0]}${c.ref.includes('medição') ? '(medição)' : c.ref.split(' ')[1] ?? ''}→projeto-${(found[j] as number) + 1}`).join(', ') : `${projects.length} projetos sem encaixe`, want: 'cada projeto = soma das suas conversas', verdict: found ? 'ok' : 'FALHA' });
}
const w = Math.max(...rows.map((x) => x.item.length));
for (const x of rows) console.log(`${x.verdict.padEnd(8)} ${x.item.padEnd(w)}  obtido ${x.got.padEnd(12)} esperado ${x.want}`);
const fails = rows.filter((x) => x.verdict === 'FALHA').length;
console.log(`\n${rows.filter((x) => x.verdict === 'ok').length} ok, ${fails} falha(s), ${rows.filter((x) => x.verdict === 'pendente').length} pendente(s).`);
process.exit(fails > 0 ? 1 : 0);
