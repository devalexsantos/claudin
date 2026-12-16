// Acceptance against Test 2 (docs/ROADMAP.md, M1, task 11). Prints numbers only; never content.
// Uses a temporary data folder: never the real ~/.claudin.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { recordsFromText } from '../../plugins/claudin/src/parse/file-records';
import { assemble, sessionsIn } from '../../plugins/claudin/src/parse/assemble';
import { runNode } from '../node-host/run';
import { parseInstant } from '../../plugins/claudin/src/util/time';
import type { PeriodReport } from '../../plugins/claudin/src/report/bundle';

type Row = { item: string; got: string; want: string; verdict: 'ok' | 'FAIL' | 'pending' };
const rows: Row[] = [];
const fmt = (n: number) => (Math.abs(n) >= 1e5 ? `${(n / 1e6).toFixed(2)} M` : String(Math.round(n * 10) / 10));
function near(item: string, got: number, want: number, tolPct: number) {
  const ok = want === 0 ? got === 0 : Math.abs(got - want) / want <= tolPct / 100;
  rows.push({ item, got: fmt(got), want: `${fmt(want)} ±${tolPct}%`, verdict: ok ? 'ok' : 'FAIL' });
}
function points(item: string, got: number, want: number, tol: number) {
  rows.push({ item, got: `${got}`, want: `${want} ±${tol}`, verdict: Math.abs(got - want) <= tol ? 'ok' : 'FAIL' });
}
function eq(item: string, got: number | string, want: number | string) {
  rows.push({ item, got: String(got), want: String(want), verdict: got === want ? 'ok' : 'FAIL' });
}
const pending = (item: string, want: string) => rows.push({ item, got: '-', want, verdict: 'pending' });

const argHome = process.argv.indexOf('--home');
const home = argHome > 0 ? (process.argv[argHome + 1] as string) : join(homedir(), '.claudin-dev', 'amostras', 'teste2');
// The expected numbers describe the maintainer's own usage, so they stay outside the repository,
// next to the sample: ~/.claudin-dev/amostras/teste2.expected.json, or --spec <file>.
const argSpec = process.argv.indexOf('--spec');
const specPath = argSpec > 0 ? (process.argv[argSpec + 1] as string) : join(homedir(), '.claudin-dev', 'amostras', 'teste2.expected.json');
if (!existsSync(specPath)) { console.error(`acceptance needs the maintainer's local file of expected numbers: ${specPath}`); process.exit(1); }
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const e = spec.expected;
const from = parseInstant(spec.window.from) as number;
const to = parseInstant(spec.window.to) as number;
const data = mkdtempSync(join(tmpdir(), 'claudin-aceite-'));

const t0 = performance.now();
const r = await runNode({ home, dataDir: data, customFrom: from, customTo: to, utcOffsetMinutes: -180, now: Date.parse('2026-12-14T12:00:00Z'), quiet: true });
const seconds = (performance.now() - t0) / 1000;
rmSync(data, { recursive: true, force: true });
const p = r.bundle?.periods.find((x) => x.id === 'custom') as PeriodReport | undefined;
if (!p) { console.error('no custom period in the bundle'); process.exit(1); }
const s = p.spend;

const calls = p.calls;
rows.push({ item: 'calls', got: String(calls), want: `${e.calls.min} to ${e.calls.max}`, verdict: calls >= e.calls.min && calls <= e.calls.max ? 'ok' : 'FAIL' });
eq('main conversations', p.sessions, e.mainSessions.equals);
eq('days with usage', p.window.activeDays, e.activeDays.equals);
eq('single model', s.byModel.length === 1 ? (s.byModel[0]?.model ?? '') : `${s.byModel.length} models`, 'claude-opus-5-5');
near('total tokens', s.tokens.total, e.tokens.total.value, e.tokens.total.tolerancePct);
near('cache read', s.tokens.cacheRead, e.tokens.cacheRead.value, e.tokens.cacheRead.tolerancePct);
near('cache write', s.tokens.cacheWrite5m + s.tokens.cacheWrite1h, e.tokens.cacheWrite.value, e.tokens.cacheWrite.tolerancePct);
near('output', s.tokens.output, e.tokens.output.value, e.tokens.output.tolerancePct);
near('input', s.tokens.input, e.tokens.input.value, e.tokens.input.tolerancePct);
for (const d of e.tokensByDay) near(`tokens on ${d.day}`, s.byDay.find((x) => x.day === d.day)?.tokens ?? 0, d.value, d.tolerancePct);
points('helper agents share (points)', s.subagentShare.tokensPct, e.subagentShare.tokensPct, e.subagentShare.tolerancePoints);
near('calls above 150k', s.above150k.calls, e.above150k.calls, 0);
points('tokens above 150k (%)', s.above150k.tokensPct, e.above150k.tokensPct, e.above150k.tolerancePoints);
near('calls above 200k', s.above200k.calls, e.above200k.calls, 0);
points('tokens above 200k (%)', s.above200k.tokensPct, e.above200k.tokensPct, e.above200k.tolerancePoints);
near('largest context', s.maxContextTokens, e.maxContextTokens.value, e.maxContextTokens.tolerancePct);
const cost = s.costUsd.total;
const cmin = e.costUsd.min * (1 - e.costUsd.tolerancePct / 100);
const cmax = e.costUsd.max * (1 + e.costUsd.tolerancePct / 100);
rows.push({ item: 'equivalent cost (US$)', got: cost === null ? 'no price' : cost.toFixed(2), want: `${e.costUsd.min} to ${e.costUsd.max}`, verdict: cost !== null && cost >= cmin && cost <= cmax ? 'ok' : 'FAIL' });
rows.push({ item: 'time in the Node stand-in (s)', got: seconds.toFixed(1), want: `< ${e.limits.runtimeSecondsBelow}`, verdict: seconds < e.limits.runtimeSecondsBelow ? 'ok' : 'FAIL' });
eq('compactions', p.counters.compactions, e.compactions.equals);
eq('conversations over more than one day', p.counters.multiDaySessions, e.multiDaySessions.equals);
const other = s.byActivity.find((a) => a.activity === 'other')?.costPct ?? 0;
rows.push({ item: '"other" activity in cost (%)', got: String(other), want: `< ${e.limits.otherActivityCostPctBelow}`, verdict: other < e.limits.otherActivityCostPctBelow ? 'ok' : 'FAIL' });
const a1 = s.whereItWent;
const a1sum = a1 ? Math.round((a1.rereadAfterPausePct + a1.helpersPct + a1.longConversationsPct + a1.restPct) * 10) / 10 : null;
rows.push({ item: 'A1 sums to 100', got: String(a1sum), want: '100', verdict: a1sum === 100 ? 'ok' : 'FAIL' });
// Safety (M4): S1 to S7 in the Test 2 period. Counts and each extension's kind only; never a name or a value.
{
  const sf = p.safety;
  const es = e.safety;
  eq('allow rules', sf.rules.allow, es.rules.allow);
  eq('ask rules', sf.rules.ask, es.rules.ask);
  eq('deny rules', sf.rules.deny, es.rules.deny);
  points('broad rules', sf.rules.broadRules, es.broadRules.value, es.broadRules.toleranceAbs);
  const modes = Object.entries(sf.permissionModes);
  eq('all conversations in mode', modes.length === 1 ? (modes[0]?.[0] ?? '') : modes.map(([m, n]) => `${m} ${n}`).join(', '), es.allSessionsInMode);
  eq('guards', sf.guards, es.guards.equals);
  eq('remote commands', sf.remote.read + sf.remote.change + sf.remote.unknown, es.remoteCommands.equals);
  eq('web requests', sf.webRequests, es.webRequests.total);
  eq('requests that send data', sf.dataSendingRequests, es.webRequests.sendingData);
  eq('destructive commands', sf.destructiveCommands.total, es.destructiveCommands.total);
  eq('destructive: rm', sf.destructiveCommands.byProgram['rm'] ?? 0, es.destructiveCommands.byProgram.rm);
  eq('destructive: git', sf.destructiveCommands.byProgram['git'] ?? 0, es.destructiveCommands.byProgram.git);
  const ext = sf.thirdPartyExtensions;
  rows.push({ item: 'third-party extensions', got: `${ext.total} (${Object.entries(ext.byKind).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ')})`, want: `${es.thirdPartyExtensions.min} to ${es.thirdPartyExtensions.max}`, verdict: ext.total >= es.thirdPartyExtensions.min && ext.total <= es.thirdPartyExtensions.max ? 'ok' : 'FAIL' });
  console.log(`info: extensions that see tool data ${ext.seeingToolData}; ClaudIn listed separately: ${sf.selfListed ? 'yes' : 'no'}; settings files read ${sf.configFiles}`);
  console.log(`info: N11 ${p.insights.highImpact.byKind.map((k) => `${k.kind} ${k.count} (without asking ${k.inUnattendedMode}, with an ask rule ${k.coveredByAskRule})`).join('; ')}`);
  console.log(`info: N12 ${p.insights.sensitiveFiles.byKind.filter((k) => k.edits > 0).map((k) => `${k.kind} ${k.edits} in ${k.sessions} conversation(s)`).join('; ') || 'none'}`);
}
// Project (M5): S8 and S9 summed over the period's projects; P7 is informative. Counts only.
{
  const ep = e.projects;
  const env = p.projects.reduce((a, x) => a + x.envFiles.tracked.length, 0);
  eq('tracked .env files (sum)', env, ep.trackedEnvFilesTotal.equals);
  const withEnv = p.projects.filter((x) => x.envFiles.tracked.length > 0);
  eq('.gitignore covers .env (projects with a tracked .env)', withEnv.length > 0 && withEnv.every((x) => x.envFiles.gitignoreCoversEnv === true) ? 'true' : 'false', String(ep.gitignoreCoversEnv));
  const likelyFiles = p.projects.reduce((a, x) => a + (x.secrets?.likely ?? 0), 0);
  const dismissedFiles = p.projects.reduce((a, x) => a + (x.secrets?.dismissed ?? 0), 0);
  eq('likely secrets in tracked files', likelyFiles, ep.secretsLikelyInTrackedFiles.equals);
  near('dismissed secrets in tracked files', dismissedFiles, ep.secretsDismissedInTrackedFiles.value, ep.secretsDismissedInTrackedFiles.tolerancePct);
  points('likely secrets in history (S8)', p.safety.historySecrets.likely, e.safety.historySecretsLikely.value, e.safety.historySecretsLikely.toleranceAbs);
  console.log(`info: projects ${p.projects.length}; with git ${p.projects.filter((x) => x.git.available).length}; deliveries ${p.performance.deliveries} (rework ${p.performance.reworkPct ?? '-'}%); dismissed in history ${p.safety.historySecrets.dismissed}; reasons in files ${JSON.stringify(Object.assign({}, ...p.projects.map((x) => x.secrets?.dismissedBy ?? {})))}`);
}
// Scale (M7): the three ratings for the Test 2 period. Findings and first actions as information only (ids, no content).
for (const pillar of ['spend', 'performance', 'safety'] as const) eq(`${pillar} rating`, p.ratings[pillar].rating, e.ratings[pillar]);
console.log(`info: findings ${JSON.stringify(Object.fromEntries((['spend', 'performance', 'safety'] as const).map((x) => [x, p.ratings[x].findings])))}; actions ${p.actions.filter((a) => !a.following).map((a) => `${a.n}:${a.id}${a.gain ? `(${a.gain.kind} ${a.gain.pct}%)` : ''}`).join(', ')}`);

const perf = p.performance;
const toolMin = perf.split?.toolMinutes ?? null;
console.log(`info: tool time ${toolMin ?? 'no split'} min (manual measurement: ${spec.informative.toolMinutesInWeek}; same order of magnitude)`);
console.log(`info: active time ${perf.activeMinutes} min; model ${perf.split?.modelMinutes ?? '-'}; user ${perf.split?.userMinutes ?? '-'}; long pauses ${perf.longPauses}; multi-day conversations ${perf.multiDaySessions}`);
console.log(`info: response time by tier: ${perf.modelSecondsByBand.map((b) => `${b.band} ${b.medianSeconds}s (${b.calls})`).join(', ') || '-'}`);
console.log(`info: tools with no result received ${p.counters.unpairedToolUses} (manual measurement: ${spec.informative.unpairedToolUsesManual.value}; outside acceptance)`);
// Project scope (docs/13, section 4): groups the window's conversations by repository, runs the report for each
// project and checks that the Test 2 conversations fit into them. Numbers only; projects are unnamed (project-1, -2...).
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
  projects.forEach((x, i) => console.log(`info: project-${i + 1}: ${x.calls} calls, ${(x.tokens / 1e6).toFixed(2)} M`));
  const convs: { ref: string; calls: number; tokens: number }[] = e.sessions.map((x: { ref: string; calls: number; tokens: number }) => ({ ref: x.ref, calls: x.calls, tokens: x.tokens }));
  // Looks for a way to put each Test 2 conversation into a project so that every project matches (exact calls, tokens ±1%).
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
  rows.push({ item: 'projects match the conversations', got: found ? convs.map((c, j) => `${c.ref.split(' ')[0]}${c.ref.includes('medição') ? '(measurement)' : c.ref.split(' ')[1] ?? ''}→project-${(found[j] as number) + 1}`).join(', ') : `${projects.length} projects with no fit`, want: 'each project = sum of its conversations', verdict: found ? 'ok' : 'FAIL' });
}
const w = Math.max(...rows.map((x) => x.item.length));
for (const x of rows) console.log(`${x.verdict.padEnd(8)} ${x.item.padEnd(w)}  got ${x.got.padEnd(12)} expected ${x.want}`);
const fails = rows.filter((x) => x.verdict === 'FAIL').length;
console.log(`\n${rows.filter((x) => x.verdict === 'ok').length} ok, ${fails} failure(s), ${rows.filter((x) => x.verdict === 'pending').length} pending.`);
process.exit(fails > 0 ? 1 : 0);
