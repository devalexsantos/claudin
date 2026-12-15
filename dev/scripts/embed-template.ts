// docs/09, seção 9.2: compila report-ui, junta script e estilo num HTML só, calcula a política de isolamento sobre o
// conteúdo exato de cada script e do estilo, e grava plugins/claudin/src/report/template.generated.ts.
//
//   npx tsx scripts/embed-template.ts            (compila e gera)
//   npx tsx scripts/embed-template.ts --no-build (só gera, a partir de report-ui/dist)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const UI = join(ROOT, 'report-ui');
const OUT = join(ROOT, 'plugins/claudin/src/report/template.generated.ts');
/** Limite do modelo (docs/09, seção 9.1). */
export const TEMPLATE_MAX_BYTES = 250 * 1024;

const sha = (s: string) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

/** Impressão das fontes da interface: o teste confere que o modelo gerado está em dia sem precisar compilar. */
export function uiSourceHash(): string {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (!/(^|\/)(reference|dev)[.-]/.test(relative(UI, p))) files.push(p);
    }
  };
  walk(join(UI, 'src'));
  files.push(join(UI, 'index.html'), join(UI, 'vite.config.ts'), join(UI, 'package-lock.json'), fileURLToPath(import.meta.url));
  // O catálogo, os formatadores e os tipos do núcleo entram no build da interface.
  for (const d of ['plugins/claudin/src/report/messages', 'plugins/claudin/src/report/text.ts', 'plugins/claudin/src/util/format.ts', 'plugins/claudin/src/metrics/billing.ts']) {
    const p = join(ROOT, d);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
  const h = createHash('sha256');
  for (const f of files) h.update(relative(ROOT, f)).update('\0').update(readFileSync(f)).update('\0');
  return h.digest('hex').slice(0, 16);
}

export function buildTemplate(build = true): string {
  if (build) execFileSync('npm', ['run', 'build', '--silent'], { cwd: UI, stdio: 'inherit' });
  let html = readFileSync(join(UI, 'dist/index.html'), 'utf8');
  const assets = join(UI, 'dist');
  // Script do módulo e folha de estilo viram blocos embutidos.
  const scripts: string[] = [];
  html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>\s*/g, (_m, src: string) => {
    scripts.push(readFileSync(join(assets, src), 'utf8').replace(/<\/script/gi, '<\\/script'));
    return '';
  });
  let css = '';
  html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">\s*/g, (_m, href: string) => {
    css += readFileSync(join(assets, href), 'utf8');
    return '';
  });
  if (scripts.length !== 1) throw new Error(`esperava 1 script do build, achei ${scripts.length}`);
  if (/<link|src=|href="\//.test(html)) throw new Error('sobrou referência externa no HTML do build');
  const app = scripts[0]!;
  html = html.replace('</head>', () => `<style>${css}</style>\n</head>`);
  html = html.replace('</body>', () => `<script type="module">${app}</script>\n</body>`);
  const guard = /<script>([^<]*)<\/script>/.exec(html)?.[1];
  if (!guard) throw new Error('script de guarda não encontrado');
  const csp = `default-src 'none'; script-src ${sha(guard)} ${sha(app)}; style-src ${sha(css)}; img-src data:; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'`;
  html = html.replace('<!--CLAUDIN_CSP-->', () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  html = html.trimEnd() + '\n<!--CLAUDIN_END-->';
  if (html.split('<!--CLAUDIN_DATA-->').length !== 2) throw new Error('marcador de dados ausente ou repetido');
  return html;
}

export function renderTemplateModule(html: string, sourceHash: string): string {
  return `// Gerado por dev/scripts/embed-template.ts a partir de report-ui/. Não edite à mão.\n` +
    `// Fontes: ${sourceHash} · ${Buffer.byteLength(html, 'utf8')} bytes\n` +
    `export const TEMPLATE_SOURCE_HASH = ${JSON.stringify(sourceHash)};\n` +
    `export const TEMPLATE = ${JSON.stringify(html)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = buildTemplate(!process.argv.includes('--no-build'));
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > TEMPLATE_MAX_BYTES) throw new Error(`modelo com ${bytes} bytes, acima de ${TEMPLATE_MAX_BYTES}`);
  writeFileSync(OUT, renderTemplateModule(html, uiSourceHash()));
  console.log(`template.generated.ts: ${bytes} bytes`);
}
