// Linha de comando de desenvolvimento (docs/02, seção 9), pelo substituto em Node.
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { probe } from './probe.ts';
import { runNode } from './run.ts';
import { parseInstant, parseDay } from '../../plugins/claudin/src/util/time.ts';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const has = (name: string) => rest.includes(name);

function usage(): never {
  console.error(`uso: tsx node-host/main.ts <comando> [opções]
  report   gera o relatório             --from <data>  --to <data>  --no-open
  json     imprime o ReportBundle        --exclude-session <id>
  sync     só sincroniza
  probe    inventário do formato real, sem conteúdo
  --home <pasta>  --data <pasta>  --utc-offset <minutos>  --now <instante>  --profile`);
  process.exit(2);
}

/** Data (AAAA-MM-DD) ou instante com fuso. Data em --to é o fim daquele dia. */
function edge(text: string | undefined, isEnd: boolean, offsetMin: number): number | undefined {
  if (!text) return undefined;
  const inst = parseInstant(text);
  if (inst !== null) return inst;
  const day = parseDay(text);
  if (day === null) { console.error(`data inválida: ${text}`); process.exit(2); }
  return day - offsetMin * 60_000 + (isEnd ? 86_400_000 : 0);
}

if (cmd === 'probe') {
  const home = opt('--home') ?? homedir();
  const out = opt('--out') ?? '../docs/formato-observado/claude-code.md';
  let version = '?';
  try { version = execFileSync('claude', ['--version'], { encoding: 'utf8' }).split(' ')[0] ?? '?'; } catch { /* sem claude */ }
  const md = await probe(home, version);
  writeFileSync(out, md);
  console.error(`sondagem gravada em ${out} (${md.split('\n').length} linhas). Leia antes de commitar.`);
} else if (cmd === 'json' || cmd === 'report' || cmd === 'sync') {
  const home = opt('--home') ?? homedir();
  const offsetText = opt('--utc-offset');
  const utcOffsetMinutes = offsetText !== undefined ? Number(offsetText) : undefined;
  const off = utcOffsetMinutes ?? -new Date().getTimezoneOffset();
  const nowText = opt('--now');
  const now = nowText ? parseInstant(nowText) ?? undefined : undefined;
  const from = edge(opt('--from'), false, off);
  const to = edge(opt('--to'), true, off);
  const t0 = performance.now();
  const r = await runNode({
    home,
    ...(opt('--data') ? { dataDir: opt('--data') as string } : {}),
    ...(utcOffsetMinutes !== undefined ? { utcOffsetMinutes } : {}),
    ...(now !== undefined ? { now } : {}),
    ...(from !== undefined && to !== undefined ? { customFrom: from, customTo: to } : {}),
    ...(opt('--exclude-session') ? { excludeSession: opt('--exclude-session') as string } : {}),
    open: cmd === 'report' && !has('--no-open'),
  });
  const ms = Math.round(performance.now() - t0);
  if (cmd === 'json') process.stdout.write(JSON.stringify(r.bundle, null, 2) + '\n');
  else process.stdout.write(r.text + '\n');
  if (has('--profile')) console.error(`tempo: ${ms} ms`);
} else {
  usage();
}
