// Linha de comando de desenvolvimento (docs/02, seção 9). No Marco 0 só existe `probe`.
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { probe } from './probe.ts';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };

if (cmd === 'probe') {
  const home = opt('--home') ?? homedir();
  const out = opt('--out') ?? '../docs/formato-observado/claude-code.md';
  let version = '?';
  try { version = execFileSync('claude', ['--version'], { encoding: 'utf8' }).split(' ')[0] ?? '?'; } catch { /* sem claude */ }
  const md = await probe(home, version);
  writeFileSync(out, md);
  console.error(`sondagem gravada em ${out} (${md.split('\n').length} linhas). Leia antes de commitar.`);
} else {
  console.error('uso: tsx node-host/main.ts probe [--home <pasta>] [--out <arquivo>]');
  process.exit(2);
}
