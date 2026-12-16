// Stopwatch check (docs/ROADMAP.md, M3, task 4). Shows the most recent conversations of the last 24 hours,
// with times and minutes only: never project, path or content. The owner times a short conversation
// and compares the stopwatch with that conversation's active time (P1) and split (P2).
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
if (rows.length === 0) console.log('no conversations in the last 24 hours');
for (const [i, r] of rows.entries()) {
  const p = performanceOf([r.s], w, offsetAt, false).metrics;
  const split = p.split ? `model ${p.split.modelMinutes} · tool ${p.split.toolMinutes} · you ${p.split.userMinutes}` : 'split: not enough data';
  console.log(`${i + 1}. from ${hhmmss(r.start)} to ${hhmmss(r.end)} (clock ${((r.end - r.start) / 60_000).toFixed(1)} min) · ${r.s.calls.length} calls · active ${p.activeMinutes} min · ${split}`);
}
