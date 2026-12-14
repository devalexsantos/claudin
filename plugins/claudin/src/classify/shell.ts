// Comandos de terminal → programa, atividade e sinais de risco (docs/04, seção 6.2 e 6.3).
// A linha é lida aqui e descartada: o resultado guarda só programa, atividade e sinais.
import type { Activity, ShellCommand } from '../model/types';
import { DOC_EXTENSIONS, activityRank, extensionOf } from './tables';
import { riskOf } from './risk';

/** Separa a linha em comandos por &&, ||, ;, |, & e quebra de linha, respeitando aspas, escapes e $( ). */
export function splitCommands(line: string): string[][] {
  const commands: string[][] = [];
  let tokens: string[] = [];
  let cur = '';
  let hasCur = false;
  let quote: '"' | "'" | null = null;
  let depth = 0;
  const pushToken = () => {
    if (hasCur) tokens.push(cur);
    cur = '';
    hasCur = false;
  };
  const pushCommand = () => {
    pushToken();
    if (tokens.length > 0) commands.push(tokens);
    tokens = [];
  };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
      continue;
    }
    if (depth > 0) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      cur += ch;
      continue;
    }
    if (ch === '\\' && i + 1 < line.length) {
      const next = line[i + 1];
      i += 1;
      if (next !== '\n') { cur += next; hasCur = true; }
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; hasCur = true; continue; }
    if (ch === '$' && line[i + 1] === '(') { depth = 1; cur += '$('; hasCur = true; i += 1; continue; }
    if (ch === ' ' || ch === '\t') { pushToken(); continue; }
    if (ch === '\n' || ch === ';' || ch === '|' || ch === '&') {
      // "2>&1", ">&2": redirecionamento, não separador
      if (ch === '&' && (cur.endsWith('>') || line[i - 1] === '>')) { cur += ch; hasCur = true; continue; }
      if (ch === '&' && line[i + 1] === '>') { cur += ch; hasCur = true; continue; }
      pushCommand();
      if ((ch === '|' || ch === '&') && line[i + 1] === ch) i += 1;
      continue;
    }
    if (ch === '(' || ch === ')' || ch === '{' || ch === '}') {
      if (!hasCur) { pushToken(); continue; }
    }
    cur += ch;
    hasCur = true;
  }
  pushCommand();
  return commands;
}

const PREFIXES = new Set(['sudo', 'time', 'nohup', 'env', 'command', 'exec', 'nice', 'timeout', 'xargs', 'then', 'do', 'else', '!']);
const IGNORED = new Set(['cd', 'echo', 'export', 'set', 'true', 'false', 'pwd', 'source', '.', 'printf', 'fi', 'done', 'if', 'for', 'while', 'unset', 'local', 'read', 'test', '[', '[[', 'exit', 'return', 'shift', 'trap', 'esac', 'case', 'alias', 'pushd', 'popd', 'clear', 'type', 'which']);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

function baseName(tok: string): string {
  const i = Math.max(tok.lastIndexOf('/'), tok.lastIndexOf('\\'));
  const b = i >= 0 ? tok.slice(i + 1) : tok;
  return b.replace(/\.exe$/i, '');
}

/** Tira atribuições, prefixos e executores de pacote. Devolve [programa, ...argumentos] ou null se o comando é ignorado. */
export function normalizeCommand(tokens: readonly string[]): string[] | null {
  let t = [...tokens];
  for (;;) {
    while (t.length > 0 && ASSIGNMENT.test(t[0] as string)) t.shift();
    if (t.length === 0) return null;
    const first = baseName(t[0] as string);
    if (PREFIXES.has(first)) {
      t.shift();
      // opções do prefixo: `sudo -u x`, `timeout 30`, `env -i`
      while (t.length > 0 && ((t[0] as string).startsWith('-') || /^\d+[smh]?$/.test(t[0] as string))) {
        const opt = t.shift() as string;
        if ((first === 'sudo' && (opt === '-u' || opt === '-g')) || (first === 'nice' && opt === '-n')) t.shift();
      }
      continue;
    }
    break;
  }
  let program = baseName(t[0] as string);
  if (IGNORED.has(program)) return null;
  // Executores de pacote: o programa é o pacote executado.
  const runnerSkip = (n: number) => {
    t = t.slice(n);
    while (t.length > 0 && (t[0] as string).startsWith('-')) t.shift();
  };
  if (program === 'npx' || program === 'bunx' || program === 'uvx' || program === 'pipx') runnerSkip(1);
  else if ((program === 'pnpm' || program === 'yarn') && (t[1] === 'dlx' || t[1] === 'exec')) runnerSkip(2);
  else if (program === 'npm' && t[1] === 'exec') runnerSkip(2);
  else if (program === 'uv' && t[1] === 'run') runnerSkip(2);
  if (t.length === 0) return null;
  program = baseName(t[0] as string).replace(/@[^/]*$/, ''); // pacote@versão → pacote
  if (program.startsWith('@') && t[0]?.includes('/')) program = baseName(t[0] as string);
  return [program.toLowerCase(), ...t.slice(1)];
}

const has = (args: readonly string[], ...words: string[]) => args.some((a) => words.includes(a));
const sub = (args: readonly string[]) => args.find((a) => !a.startsWith('-')) ?? '';

function isRemoteDbHost(args: readonly string[]): boolean {
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    let host: string | null = null;
    if (a === '-h' || a === '--host') host = args[i + 1] ?? null;
    else if (a.startsWith('--host=')) host = a.slice(7);
    else if (a.startsWith('-h') && a.length > 2) host = a.slice(2);
    else if (/^[a-z]+(\+[a-z]+)?:\/\//i.test(a)) host = a.replace(/^[a-z+]+:\/\/([^@/]*@)?/i, '').split(/[:/?]/)[0] ?? null;
    if (host !== null && !/^(localhost|127\.0\.0\.1|::1|0\.0\.0\.0|db|postgres|mysql|redis)$/i.test(host)) return true;
  }
  return false;
}

const DB_CLIENTS = new Set(['psql', 'mysql', 'mongosh', 'mongo', 'redis-cli']);
const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const TEST_WORDS = new Set(['test', 'build', 'lint', 'typecheck', 'check', 'tsc', 'vitest', 'jest', 'test:unit', 'test:e2e', 'type-check', 'format:check', 'validate']);

function isRsyncRemote(args: readonly string[]): boolean {
  return args.some((a) => !a.startsWith('-') && /^([^/\s]+@)?[A-Za-z0-9.-]+:/.test(a) && !/^[A-Za-z]:\\/.test(a));
}

/** Atividade de um comando normalizado (docs/04, seção 6.2). A primeira linha que casar vence. */
export function commandActivity(cmd: readonly string[]): Activity {
  const [p, ...args] = cmd as [string, ...string[]];
  const s = sub(args);
  // 1. publicação
  if (p === 'git' && s === 'push') return 'publish';
  if (p === 'gh' && ((s === 'pr' && has(args, 'create', 'merge')) || s === 'release')) return 'publish';
  if (p === 'vercel' && (s === '' || s === 'deploy' || has(args, '--prod'))) return 'publish';
  if ((p === 'netlify' || p === 'firebase' || p === 'fly' || p === 'flyctl') && s === 'deploy') return 'publish';
  if (p === 'railway' && s === 'up') return 'publish';
  if (p === 'wrangler' && (s === 'deploy' || s === 'publish')) return 'publish';
  if (p === 'supabase' && ((s === 'db' && has(args, 'push')) || (s === 'functions' && has(args, 'deploy')))) return 'publish';
  if (p === 'npm' && s === 'publish') return 'publish';
  if (p === 'docker' && s === 'push') return 'publish';
  if (p === 'eas' && (s === 'submit' || s === 'update')) return 'publish';
  // 2. servidor remoto
  if (p === 'ssh' || p === 'scp' || p === 'sftp') return 'remote';
  if (p === 'rsync' && isRsyncRemote(args)) return 'remote';
  if (DB_CLIENTS.has(p) && isRemoteDbHost(args)) return 'remote';
  if (['aws', 'gcloud', 'az', 'kubectl', 'helm', 'doctl', 'heroku'].includes(p)) return 'remote';
  if (p === 'supabase' && !['start', 'stop', 'status', 'init', 'gen', 'test', 'migration', 'login'].includes(s)) return 'remote';
  if (p === 'terraform' && (s === 'apply' || s === 'destroy')) return 'remote';
  // 3. web
  if (p === 'curl' || p === 'wget' || p === 'http' || p === 'https' || p === 'httpie' || p === 'xh') return 'web';
  // 4. teste e build
  if (PACKAGE_MANAGERS.has(p) && (TEST_WORDS.has(s) || (s === 'run' && TEST_WORDS.has(args[args.indexOf('run') + 1] ?? '')))) return 'test-build';
  if (['tsc', 'vitest', 'jest', 'eslint', 'biome', 'pytest', 'ruff', 'mypy', 'make', 'gradle', 'gradlew', 'mvn', 'vue-tsc', 'mocha', 'tsx-test'].includes(p)) return 'test-build';
  if (p === 'playwright' && s === 'test') return 'test-build';
  if (p === 'cypress' && s === 'run') return 'test-build';
  if (p === 'prettier' && has(args, '--check', '-c')) return 'test-build';
  if (p === 'go' && ['test', 'build', 'vet'].includes(s)) return 'test-build';
  if (p === 'cargo' && ['test', 'build', 'check', 'clippy'].includes(s)) return 'test-build';
  if (p === 'claude' && s === 'plugin' && has(args, 'test', 'validate')) return 'test-build';
  if ((p === 'docker' || p === 'docker-compose') && (s === 'build' || (s === 'compose' && has(args, 'build')) || (p === 'docker-compose' && s === 'build'))) return 'test-build';
  if (['vite', 'next', 'webpack', 'turbo', 'nx', 'expo'].includes(p) && has(args, 'build', 'lint', 'test')) return 'test-build';
  // 5. espera
  if (p === 'sleep' || p === 'wait' || p === 'watch') return 'wait';
  if (p === 'gh' && s === 'run' && has(args, 'watch')) return 'wait';
  if (p === 'tail' && has(args, '-f', '-F', '--follow')) return 'wait';
  // 6. navegador
  if (p === 'playwright' || p === 'puppeteer' || p === 'chromium' || p === 'chromium-browser' || p === 'google-chrome') return 'browser';
  if ((p === 'open' || p === 'start' || p === 'xdg-open') && args.some((a) => /^https?:/.test(a))) return 'browser';
  // 7. documentos
  if (p === 'pandoc' || p === 'pdftotext' || p === 'libreoffice' || p === 'soffice') return 'docs';
  if (['cat', 'less', 'head', 'tail', 'more', 'bat'].includes(p) && args.some((a) => DOC_EXTENSIONS.has(extensionOf(a)))) return 'docs';
  // 8. código
  if (['git', 'ls', 'cat', 'head', 'tail', 'grep', 'rg', 'find', 'fd', 'sed', 'awk', 'wc', 'diff', 'tree', 'mkdir', 'cp', 'mv', 'touch', 'rm', 'chmod', 'jq', 'sort', 'uniq', 'cut', 'tr', 'ln', 'stat', 'file', 'du', 'df', 'less', 'more', 'tee', 'xxd', 'od', 'basename', 'dirname', 'realpath', 'readlink', 'rmdir', 'tar', 'unzip', 'zip', 'gzip', 'md5sum', 'sha256sum', 'shasum', 'comm', 'paste', 'column', 'nl', 'rev', 'patch', 'gh'].includes(p)) return 'code';
  if (PACKAGE_MANAGERS.has(p) && (s === 'install' || s === 'i' || s === 'add' || s === 'ci' || s === 'remove' || s === 'uninstall' || s === 'ls' || s === 'list' || s === 'outdated' || s === 'view' || s === '')) return 'code';
  if (p === 'pip' || p === 'pip3' || p === 'brew' || p === 'rsync' || (p === 'npm' && !['run', 'start', 'dev', 'exec', 'run-script'].includes(s))) return 'code';
  // utilitários de sistema e de processo (acréscimo de 14/12/2026, amostra do homelab)
  if (['ps', 'kill', 'pkill', 'lsof', 'date', 'hostname', 'uname', 'whoami', 'dig', 'nslookup', 'ping', 'openssl', 'base64', 'gunzip', 'systemctl', 'service', 'journalctl', 'printenv', 'which', 'nc'].includes(p)) return 'code';
  // 9. script
  if (['node', 'python', 'python3', 'bash', 'sh', 'zsh', 'deno', 'ruby', 'php', 'perl', 'tsx', 'ts-node', 'osascript', 'pwsh', 'powershell'].includes(p)) return 'script';
  if (p === 'bun' && (args.length > 0)) return 'script';
  // programas que rodam algo: contêiner, servidor de desenvolvimento, conversão de mídia, ORM, o próprio Claude
  if (['docker', 'docker-compose', 'vite', 'next', 'webpack', 'turbo', 'nx', 'expo', 'ffmpeg', 'magick', 'convert', 'prisma', 'drizzle-kit', 'knex', 'rails', 'rake', 'alembic', 'claude', 'pm2', 'java', 'dotnet', 'flutter', 'dart'].includes(p)) return 'script';
  if (PACKAGE_MANAGERS.has(p) && (s === 'run' || s === 'start' || s === 'dev' || s === 'exec')) return 'script';
  return 'other';
}

/** Tira redirecionamentos: `> a`, `2>&1`, `>>log`, `< in`. O alvo solto depois do operador também sai. */
export function withoutRedirections(tokens: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as string;
    const m = /^(\d?|&)(>>?|<<?<?)(&?\d*)(.*)$/.exec(t);
    if (!m) { out.push(t); continue; }
    if ((m[4] ?? '') === '' && (m[3] ?? '') === '') i += 1; // operador solto: o próximo token é o alvo
  }
  return out;
}

/**
 * Tira o corpo de cada heredoc: as linhas entre `<<FIM` e a linha `FIM`. O corpo é texto entregue
 * a um programa, não comando; o que vem depois do fim do bloco é comando de novo e é lido.
 */
export function withoutHeredocBodies(line: string): string {
  const out: string[] = [];
  const pending: string[] = [];
  for (const l of line.split('\n')) {
    if (pending.length > 0) {
      if (l.trim() === pending[0]) pending.shift();
      continue;
    }
    out.push(l);
    for (const m of l.matchAll(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g)) pending.push(m[2] as string);
  }
  return out.join('\n');
}

/** Linha inteira de terminal → comandos classificados. Heredoc conta como script; o corpo dele não é lido como comando. */
export function classifyShellLine(line: string): ShellCommand[] {
  const out: ShellCommand[] = [];
  const heredoc = /<<-?\s*['"]?[A-Za-z_]+/.test(line);
  const commands = heredoc ? withoutHeredocBodies(line) : line;
  for (const raw of splitCommands(commands)) {
    const cmd = normalizeCommand(withoutRedirections(raw));
    if (!cmd) continue;
    const activity = commandActivity(cmd);
    const program = safeProgram(cmd[0] as string, raw.find((t) => !ASSIGNMENT.test(t)) ?? '');
    out.push({ program, activity: program === '(script)' ? 'script' : activity, risk: riskOf(cmd, heredoc ? line : null) });
  }
  if (heredoc && out.every((c) => c.activity === 'other' || c.activity === 'code')) {
    if (out.length === 0) out.push({ program: 'heredoc', activity: 'script', risk: { destructive: false, remote: 'none', sendsData: false, databaseChange: false } });
  }
  return out;
}

/**
 * Nome de programa guardado. Só nomes da lista de conhecidos: um script local ou um programa próprio
 * pode ter nome de cliente ou de projeto. Script local vira "(script)"; o resto, "(outro)".
 */
export function safeProgram(p: string, raw = p): string {
  if (KNOWN_PROGRAMS.has(p)) return p;
  if (/[/\\]/.test(raw) || /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|ps1|bat|cmd)$/i.test(p)) return '(script)';
  return '(outro)';
}

export const KNOWN_PROGRAMS = new Set([
  'git', 'gh', 'vercel', 'netlify', 'firebase', 'fly', 'flyctl', 'railway', 'wrangler', 'supabase', 'npm', 'pnpm', 'yarn', 'bun', 'docker', 'docker-compose', 'eas',
  'ssh', 'scp', 'sftp', 'rsync', 'psql', 'mysql', 'mongosh', 'mongo', 'redis-cli', 'sqlite3', 'aws', 'gcloud', 'az', 'kubectl', 'helm', 'doctl', 'heroku', 'terraform',
  'curl', 'wget', 'http', 'https', 'httpie', 'xh', 'tsc', 'vitest', 'jest', 'eslint', 'biome', 'pytest', 'ruff', 'mypy', 'make', 'gradle', 'gradlew', 'mvn', 'vue-tsc', 'mocha',
  'playwright', 'cypress', 'prettier', 'go', 'cargo', 'rustc', 'claude', 'sleep', 'wait', 'watch', 'tail', 'puppeteer', 'chromium', 'chromium-browser', 'google-chrome', 'open', 'start', 'xdg-open',
  'pandoc', 'pdftotext', 'libreoffice', 'soffice', 'cat', 'less', 'head', 'more', 'bat', 'ls', 'grep', 'rg', 'find', 'fd', 'sed', 'awk', 'wc', 'diff', 'tree', 'mkdir', 'cp', 'mv', 'touch', 'rm', 'chmod', 'chown',
  'jq', 'sort', 'uniq', 'cut', 'tr', 'ln', 'stat', 'file', 'du', 'df', 'tee', 'xxd', 'od', 'basename', 'dirname', 'realpath', 'readlink', 'rmdir', 'tar', 'unzip', 'zip', 'gzip', 'gunzip',
  'md5sum', 'sha256sum', 'shasum', 'comm', 'paste', 'column', 'nl', 'rev', 'patch', 'pip', 'pip3', 'node', 'python', 'python3', 'bash', 'sh', 'zsh', 'deno', 'ruby', 'php', 'perl', 'tsx', 'ts-node',
  'osascript', 'pwsh', 'powershell', 'prisma', 'drizzle-kit', 'knex', 'rails', 'rake', 'alembic', 'dd', 'mkfs', 'shred', 'kill', 'pkill', 'ps', 'lsof', 'top', 'htop', 'systemctl', 'service',
  'journalctl', 'date', 'whoami', 'hostname', 'uname', 'env', 'printenv', 'xargs', 'nc', 'ping', 'dig', 'nslookup', 'openssl', 'base64', 'sqlite', 'brew', 'apt', 'apt-get', 'dnf', 'yum',
  'pm2', 'nvm', 'uv', 'poetry', 'pipenv', 'java', 'javac', 'dotnet', 'swift', 'xcodebuild', 'flutter', 'dart', 'expo', 'next', 'vite', 'webpack', 'turbo', 'nx', 'lerna', 'tmux', 'screen',
  'ffmpeg', 'convert', 'magick', 'sips', 'pbcopy', 'pbpaste', 'code', 'cursor', 'vim', 'nano', 'emacs', 'heredoc', 'ollama', 'stripe', 'twilio', 'ngrok', 'cloudflared', 'certbot', 'nginx', 'caddy',
]);

/** Atividade de uma linha: a do comando de maior prioridade. Sem comando: `code` (cd, echo e parecidos). */
export function lineActivity(commands: readonly ShellCommand[]): Activity {
  let best: Activity | null = null;
  for (const c of commands) if (best === null || activityRank(c.activity) < activityRank(best)) best = c.activity;
  return best ?? 'code';
}
