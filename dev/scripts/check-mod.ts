// npm run validate: runs `claude plugin validate --strict` on the plugin and checks
// hooks, calls and environment variables against dev/mod-allowlist.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pluginDir = join(here, '..', '..', 'plugins', 'claudin');
const allow = JSON.parse(readFileSync(join(here, '..', 'mod-allowlist.json'), 'utf8')) as {
  hooks: string[]; calls: string[]; envReads: string[]; envWrites: string[]; exact: boolean;
};

/** Items of a note "x: a, b (via f, g), c" without the "(via …)". */
export function parseNoteList(note: string, label: string): string[] | null {
  const i = note.indexOf(` ${label}: `);
  if (i < 0) return null;
  const body = note.slice(i + label.length + 3).replace(/\s*\([^)]*\)/g, '');
  if (body.trim() === 'nothing') return [];
  return body.split(',').map((s) => s.trim()).filter(Boolean);
}

function run(args: string[]): { code: number; out: string } {
  try {
    return { code: 0, out: execFileSync('claude', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    return { code: e.status ?? 1, out: e.stdout ?? '' };
  }
}

function main(): void {
  const problems: string[] = [];
  const strict = run(['plugin', 'validate', pluginDir, '--strict']);
  if (strict.code !== 0) problems.push('claude plugin validate --strict failed');
  const json = run(['plugin', 'validate', pluginDir, '--json']);
  const report = JSON.parse(json.out) as { success: boolean; contents: { file: string; errors: unknown[]; warnings: { message: string }[]; notes: string[] }[] };
  if (!report.success) problems.push('validation did not succeed');
  const found = { hooks: new Set<string>(), calls: new Set<string>(), envReads: new Set<string>(), envWrites: new Set<string>() };
  for (const c of report.contents) {
    for (const e of c.errors) problems.push(`error in ${c.file}: ${JSON.stringify(e)}`);
    for (const w of c.warnings) problems.push(`warning in ${c.file}: ${w.message}`);
    for (const n of c.notes) {
      for (const [label, key] of [['hooks', 'hooks'], ['calls', 'calls'], ['env reads', 'envReads'], ['env writes', 'envWrites']] as const) {
        const items = parseNoteList(n, label);
        if (items) for (const x of items) found[key].add(x);
      }
    }
  }
  if (found.hooks.size === 0) problems.push('validation listed no hooks: something is wrong with the parsing');
  for (const key of ['hooks', 'calls', 'envReads', 'envWrites'] as const) {
    const allowed = new Set(allow[key]);
    for (const x of found[key]) if (!allowed.has(x)) problems.push(`${key}: ${x} is not in the allowlist`);
    if (allow.exact) for (const x of allowed) if (!found[key].has(x)) problems.push(`${key}: ${x} is in the allowlist but not in the code`);
  }
  const summary = (k: keyof typeof found) => [...found[k]].sort().join(', ') || '(none)';
  console.log(`hooks: ${summary('hooks')}\ncalls: ${summary('calls')}\nenv reads: ${summary('envReads')}\nenv writes: ${summary('envWrites')}`);
  if (problems.length) {
    console.error(problems.map((p) => `✘ ${p}`).join('\n'));
    process.exit(1);
  }
  console.log('✔ allowlist checked');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
