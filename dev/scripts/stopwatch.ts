// Conferência com relógio (plan.md, M3, tarefa 4). Mostra as conversas mais recentes das últimas 24 horas,
// só com horários e minutos: nunca projeto, caminho ou conteúdo. O dono cronometra uma conversa curta
// e compara o cronômetro com o tempo ativo (P1) e a divisão (P2) daquela conversa.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { recordsFromText } from '../../plugins/claudin/src/parse/file-records';
import { assemble, sessionsIn } from '../../plugins/claudin/src/parse/assemble';
import { performanceOf } from '../../plugins/claudin/src/metrics/performance';

const argHome = process.argv.indexOf('--home');
const home = argHome > 0 ? (process.argv[argHome + 1] as string) : homedir();
const root = join(home, '.claude', 'projects');
const now = Date.now();
const from = now - 24 * 3_600_000;
const offsetAt = (at: number) => -new Date(at).getTimezoneOffset();

const files: string[] = [];
(function walk(d: string) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.jsonl') && statSync(p).mtimeMs >= from) files.push(p);
  }
})(root);

const records = files.map((f) => {
  const isSub = f.includes('/subagents/');
  const sessionId = isSub ? basename(join(f, '..', '..')) : basename(f, '.jsonl');
  return recordsFromText({ sessionId, isSubagentFile: isSub }, readFileSync(f, 'utf8'));
});
const w = { from, to: now + 1 };
const sessions = sessionsIn(assemble(records), w).filter((s) => s.calls.some((c) => !c.isSubagent));
const hhmmss = (at: number) => new Date(at).toTimeString().slice(0, 8);
const rows = sessions
  .map((s) => {
    const ats = [...s.timeline.map((e) => e.at), ...s.calls.map((c) => c.at)];
    return { s, start: Math.min(...ats), end: Math.max(...ats) };
  })
  .sort((a, b) => b.end - a.end)
  .slice(0, 5);
if (rows.length === 0) console.log('nenhuma conversa nas últimas 24 horas');
for (const [i, r] of rows.entries()) {
  const p = performanceOf([r.s], w, offsetAt, false).metrics;
  const split = p.split ? `modelo ${p.split.modelMinutes} · ferramenta ${p.split.toolMinutes} · você ${p.split.userMinutes}` : 'divisão: sem dado suficiente';
  console.log(`${i + 1}. de ${hhmmss(r.start)} a ${hhmmss(r.end)} (relógio ${((r.end - r.start) / 60_000).toFixed(1)} min) · ${r.s.calls.length} chamadas · ativo ${p.activeMinutes} min · ${split}`);
}
