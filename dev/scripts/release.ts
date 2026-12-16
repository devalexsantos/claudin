// Monta a pasta publicável (docs/06, seção 8): o que vai para o repositório público do catálogo.
// Só entram o catálogo, o README (com as imagens de assets/), a licença do código e o plugin sem testes e sem tipos gerados.
// Uso: npm run release [-- --out <pasta>] [-- --dry-run]
//   --dry-run: monta mesmo com bloqueios (para conferir o caminho) e marca a pasta como "NÃO PUBLICAR".
// Este script não publica nada: enviar para o repositório remoto é tarefa do dono.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLUGIN = join(ROOT, 'plugins', 'claudin');
const MAX_PLUGIN_BYTES = 2 * 1024 * 1024;

/** Do plugin, só isto vai para quem instala. */
const PLUGIN_PARTS = ['.claude-plugin/plugin.json', 'hooks', 'src'];

export interface ReleaseResult {
  blockers: string[];
  problems: string[];
  out: string | null;
}

/** O que impede publicar. Cada um é tarefa do dono ou da sessão, com o motivo por extenso. */
export function releaseBlockers(root = ROOT): string[] {
  const out: string[] = [];
  const plugin = join(root, 'plugins', 'claudin');
  const manifest = JSON.parse(readFileSync(join(plugin, '.claude-plugin/plugin.json'), 'utf8')) as { author?: { name?: string } };
  if (!manifest.author?.name || manifest.author.name === 'A DEFINIR') out.push('falta o autor no plugin.json (D2)');
  const catalog = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8')) as { owner?: { name?: string } };
  if (!catalog.owner?.name || catalog.owner.name === 'A DEFINIR') out.push('falta o dono no marketplace.json (D2)');
  if (!existsSync(join(root, 'LICENSE'))) out.push('falta o arquivo LICENSE (MIT, docs/15)');
  if (!existsSync(join(root, 'README.md'))) out.push('falta o README.md');
  return out;
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

/** Confere a pasta montada: nada de teste, de pacote nem de tipo gerado. */
export function checkRelease(out: string, dryRun: boolean, validate = true): string[] {
  const problems: string[] = [];
  const plugin = join(out, 'plugins', 'claudin');
  const files = filesUnder(out).map((f) => relative(out, f));
  for (const bad of ['plugins/claudin/package.json', 'plugins/claudin/CLAUDE.md', 'plugins/claudin/bin', 'plugins/claudin/tests', 'plugins/claudin/tsconfig.json', 'plugins/claudin/.claude-plugin/types']) {
    if (files.some((f) => f === bad || f.startsWith(bad + '/'))) problems.push(`não devia ir junto: ${bad}`);
  }
  const size = filesUnder(plugin).reduce((s, f) => s + statSync(f).size, 0);
  if (size > MAX_PLUGIN_BYTES) problems.push(`pasta do plugin com ${size} bytes (limite ${MAX_PLUGIN_BYTES})`);
  for (const target of validate ? [out, plugin] : []) {
    try {
      execFileSync('claude', ['plugin', 'validate', target, '--strict'], { stdio: 'pipe' });
    } catch (err) {
      const e = err as { stdout?: Buffer; stderr?: Buffer };
      problems.push(`claude plugin validate ${relative(out, target) || '.'} --strict falhou: ${String(e.stdout ?? '') + String(e.stderr ?? '')}`.slice(0, 2000));
    }
  }
  return problems;
}

export function buildRelease(opts: { out: string; dryRun: boolean; root?: string; validate?: boolean }): ReleaseResult {
  const root = opts.root ?? ROOT;
  const blockers = releaseBlockers(root);
  if (blockers.length > 0 && !opts.dryRun) return { blockers, problems: [], out: null };
  const out = resolve(opts.out);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, '.claude-plugin'), { recursive: true });
  cpSync(join(root, '.claude-plugin/marketplace.json'), join(out, '.claude-plugin/marketplace.json'));
  for (const f of ['README.md', 'README.en.md', 'LICENSE', 'CHANGELOG.md', 'assets']) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
  const plugin = join(root, 'plugins', 'claudin');
  for (const part of PLUGIN_PARTS) cpSync(join(plugin, part), join(out, 'plugins', 'claudin', part), { recursive: true });
  if (opts.dryRun) writeFileSync(join(out, 'NAO-PUBLICAR.txt'), 'Ensaio do lançamento (npm run release -- --dry-run). Não publique esta pasta.\n');
  return { blockers, problems: checkRelease(out, opts.dryRun, opts.validate ?? true), out };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const i = args.indexOf('--out');
  const out = i >= 0 && args[i + 1] ? args[i + 1] as string : join(ROOT, 'release');
  const r = buildRelease({ out, dryRun });
  if (r.blockers.length > 0) {
    console.log(dryRun ? 'Bloqueios (ensaio: montado mesmo assim):' : 'Não dá para publicar ainda:');
    for (const b of r.blockers) console.log(`  - ${b}`);
  }
  if (r.out) {
    for (const p of r.problems) console.log(`  ✘ ${p}`);
    if (r.problems.length === 0) console.log(`✔ pasta montada e conferida: ${r.out}${dryRun ? ' (ensaio, NÃO PUBLICAR)' : ''}`);
  }
  process.exit(r.problems.length > 0 || (r.blockers.length > 0 && !dryRun) ? 1 : 0);
}
