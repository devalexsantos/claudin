// Q35: uma página aberta do disco, com a política de isolamento do relatório,
// se recarrega sozinha depois que o arquivo é regravado? E se recupera de um
// arquivo lido pela metade? Roda num Chromium sem tela, com rede bloqueada.
//
//   npx tsx spike/reload/q35.ts <caminho do chrome-headless-shell>
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const SCRIPT = `document.addEventListener('DOMContentLoaded', function(){
  var end = document.lastChild;
  var ok = end && end.nodeType === 8 && end.data === 'CLAUDIN_END';
  if (!ok) { document.title = 'incompleto'; return; }
  clearTimeout(window.__claudinGuard);
  var data = JSON.parse(document.getElementById('data').textContent);
  document.title = 'v' + data.version + ':' + data.state;
  if (data.state === 'running') {
    var m = /r=(\\d+)/.exec(location.hash); var n = m ? Number(m[1]) : 0;
    if (n < 36) { setTimeout(function(){ location.hash = 'r=' + (n + 1); location.reload(); }, 5000); }
  }
});`;
const GUARD = "window.__claudinGuard = setTimeout(function(){ location.reload(); }, 1000);";
const STYLE = 'body{font-family:sans-serif}';
const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const CSP = `default-src 'none'; script-src ${sha(GUARD)} ${sha(SCRIPT)}; style-src ${sha(STYLE)}; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'`;

function page(version: number, state: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>${GUARD}</script><style>${STYLE}</style></head>` +
    `<body><script type="application/json" id="data">${JSON.stringify({ version, state })}</script><p>prova</p>` +
    `<script>${SCRIPT}</script></body></html><!--CLAUDIN_END-->`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const exe = process.argv[2];
  if (!exe) throw new Error('informe o caminho do navegador');
  const dir = mkdtempSync(join(tmpdir(), 'claudin-q35-'));
  const file = join(dir, 'report.html');
  writeFileSync(file, page(1, 'running'));

  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ offline: true });
  const p = await ctx.newPage();
  const requests: string[] = [];
  const violations: string[] = [];
  p.on('request', (r) => { if (!r.url().startsWith('file://')) requests.push(r.url().slice(0, 40)); });
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violations.push(m.text().slice(0, 120)); });
  await p.goto(`file://${file}`);
  await sleep(500);
  const r: Record<string, unknown> = { inicial: await p.title() };

  writeFileSync(file, page(2, 'ready'));
  await sleep(6500);
  r['depoisDeRegravarPronto'] = await p.title();

  // Volta a "running" para testar a leitura pela metade.
  writeFileSync(file, page(3, 'running'));
  await p.reload();
  await sleep(300);
  const full = page(4, 'ready');
  for (const frac of [0.15, 0.5, 0.85, 0.999]) {
    writeFileSync(file, full.slice(0, Math.floor(full.length * frac)));
    await sleep(5300);
    const seen = await p.title();
    writeFileSync(file, full);
    await sleep(2200);
    r[`corte${Math.round(frac * 100)}`] = { viu: seen, depois: await p.title() };
    writeFileSync(file, page(3, 'running'));
    await p.reload();
    await sleep(300);
  }
  r['pedidosForaDoDisco'] = requests.length;
  r['violacoesDaPolitica'] = violations;
  await browser.close();
  console.log(JSON.stringify(r));
}

main().catch((e) => { console.error(String(e)); process.exit(1); });
