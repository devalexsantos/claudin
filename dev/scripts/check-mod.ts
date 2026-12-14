// npm run validate: roda `claude plugin validate --strict` no plugin e confere
// ganchos, chamadas e variáveis de ambiente contra dev/mod-allowlist.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pluginDir = join(here, '..', '..', 'plugins', 'claudin');
const allow = JSON.parse(readFileSync(join(here, '..', 'mod-allowlist.json'), 'utf8')) as {
  hooks: string[]; calls: string[]; envReads: string[]; envWrites: string[]; exact: boolean;
};

/** Itens de uma nota "x: a, b (via f, g), c" sem o "(via …)". */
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
  if (strict.code !== 0) problems.push('claude plugin validate --strict falhou');
  const json = run(['plugin', 'validate', pluginDir, '--json']);
  const report = JSON.parse(json.out) as { success: boolean; contents: { file: string; errors: unknown[]; warnings: { message: string }[]; notes: string[] }[] };
  if (!report.success) problems.push('validação sem sucesso');
  const found = { hooks: new Set<string>(), calls: new Set<string>(), envReads: new Set<string>(), envWrites: new Set<string>() };
  for (const c of report.contents) {
    for (const e of c.errors) problems.push(`erro em ${c.file}: ${JSON.stringify(e)}`);
    for (const w of c.warnings) problems.push(`aviso em ${c.file}: ${w.message}`);
    for (const n of c.notes) {
      for (const [label, key] of [['hooks', 'hooks'], ['calls', 'calls'], ['env reads', 'envReads'], ['env writes', 'envWrites']] as const) {
        const items = parseNoteList(n, label);
        if (items) for (const x of items) found[key].add(x);
      }
    }
  }
  if (found.hooks.size === 0) problems.push('a validação não listou nenhum gancho: algo está errado na leitura');
  for (const key of ['hooks', 'calls', 'envReads', 'envWrites'] as const) {
    const allowed = new Set(allow[key]);
    for (const x of found[key]) if (!allowed.has(x)) problems.push(`${key}: ${x} não está na lista permitida`);
    if (allow.exact) for (const x of allowed) if (!found[key].has(x)) problems.push(`${key}: ${x} está na lista mas não no código`);
  }
  const summary = (k: keyof typeof found) => [...found[k]].sort().join(', ') || '(nada)';
  console.log(`ganchos: ${summary('hooks')}\nchamadas: ${summary('calls')}\nvariáveis lidas: ${summary('envReads')}\nvariáveis escritas: ${summary('envWrites')}`);
  if (problems.length) {
    console.error(problems.map((p) => `✘ ${p}`).join('\n'));
    process.exit(1);
  }
  console.log('✔ lista permitida conferida');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
