// Risk signals of a command (docs/04, section 6.3). The only place in the core that reads arguments;
// returns only booleans and the kind of remote change.
import type { ShellCommand } from '../model/types';

type Risk = ShellCommand['risk'];

const has = (args: readonly string[], ...words: string[]) => args.some((a) => words.includes(a));
const sub = (args: readonly string[]) => args.find((a) => !a.startsWith('-')) ?? '';
const upper = (args: readonly string[]) => args.join(' ').toUpperCase();

function sqlChanges(text: string): { destructive: boolean; change: boolean; structural: boolean; readOnly: boolean } {
  const t = ` ${text.replace(/\s+/g, ' ')} `;
  const drop = /\b(DROP|TRUNCATE)\b/.test(t);
  const deleteNoWhere = /\bDELETE\s+FROM\b/.test(t) && !/\bWHERE\b/.test(t);
  const change = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE)\b/.test(t);
  const structural = /\b(DROP|ALTER|TRUNCATE)\b/.test(t) || /\bCREATE\s+TABLE\b/.test(t);
  const readOnly = /\bSELECT\b|\\D/.test(t) && !change;
  return { destructive: drop || deleteNoWhere, change, structural, readOnly };
}

function shortFlags(args: readonly string[]): string {
  return args.filter((a) => /^-[A-Za-z]+$/.test(a)).map((a) => a.slice(1)).join('');
}

const REMOTE_CHANGE_WORDS = /(^|[\s;&|'"])(rm|mv|systemctl|service|restart|docker|kill|pkill|reboot|shutdown|apt|apt-get|yum|dnf|pm2|chmod|chown|cp|tee|sed\s+-i|git\s+(pull|reset|checkout))(?![^\s;&|'"])|[^2]>\s*\S/;
const REMOTE_READ_WORDS = /(^|[\s;&|'"])(cat|ls|tail|head|grep|df|du|ps|top|uptime|journalctl|status|logs|free|whoami|hostname|uname|stat|find)(?![^\s;&|'"])/;

/** Address of the machine itself: sending to it is not sending out (docs/04, S5). */
const LOCAL_URL = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)([:/]|(?![\s\S]))/i;

/** A request that only talks to the machine itself: every address cited is local, and there is at least one. */
function onlyLocal(args: readonly string[]): boolean {
  const urls = args.filter((a) => /^(https?:\/\/|localhost|127\.0\.0\.1|\[::1\])/i.test(a));
  return urls.length > 0 && urls.every((u) => LOCAL_URL.test(u));
}

/** Data sent in a web request (S5): body, form, upload or a modifying method, out of the machine. */
function sendsData(p: string, args: readonly string[]): boolean {
  if (onlyLocal(args)) return false;
  if (p === 'curl') {
    if (args.some((a) => /^(-d|--data(-raw|-binary|-urlencode)?|-F|--form(-string)?|-T|--upload-file|--json)(?![^=])/.test(a) || /^-d./.test(a))) return true;
    const i = args.findIndex((a) => a === '-X' || a === '--request');
    const method = i >= 0 ? (args[i + 1] ?? '') : (args.find((a) => /^-X[A-Z]+$/.test(a))?.slice(2) ?? '');
    return /^(POST|PUT|PATCH|DELETE)$/i.test(method);
  }
  if (p === 'wget') return args.some((a) => /^--(post-data|post-file|body-data|body-file|method)(?![^=])/.test(a));
  if (p === 'http' || p === 'https' || p === 'httpie' || p === 'xh') {
    if (args.some((a) => /^(POST|PUT|PATCH|DELETE)$/.test(a))) return true;
    return args.some((a) => /^[A-Za-z0-9_-]+:?=/.test(a) || a === '--form' || a === '-f');
  }
  return false;
}

/**
 * cmd: [program, ...arguments] already normalized. heredocText: the whole line when there is a heredoc
 * (the SQL or the remote command may come in it); it is only examined here and does not leave here.
 */
export function riskOf(cmd: readonly string[], heredocText: string | null): Risk {
  const [p, ...args] = cmd as [string, ...string[]];
  const s = sub(args);
  const flags = shortFlags(args);
  const risk: Risk = { destructive: false, remote: 'none', sendsData: false, databaseChange: false };

  // destructive
  if (p === 'rm' && (/[rR]/.test(flags) || has(args, '--recursive'))) risk.destructive = true;
  if (p === 'git') {
    if (s === 'reset' && has(args, '--hard')) risk.destructive = true;
    if (s === 'clean' && /f/.test(flags)) risk.destructive = true;
    if (s === 'push' && (has(args, '--force', '-f', '--force-with-lease') || args.some((a) => a.startsWith('--force-with-lease=') || /^\+/.test(a)))) risk.destructive = true;
    if (s === 'branch' && has(args, '-D')) risk.destructive = true;
    // `git rm -r` deletes project folders; with --cached it only removes from version control (decision D31).
    if (s === 'rm' && (/[rR]/.test(flags) || has(args, '--recursive')) && !has(args, '--cached')) risk.destructive = true;
    if ((s === 'checkout' && has(args, '--') && has(args, '.')) || (s === 'restore' && has(args, '.'))) risk.destructive = true;
  }
  if (p === 'dd' || p === 'mkfs' || p.startsWith('mkfs.') || p === 'shred') risk.destructive = true;
  if (p === 'chmod' && /R/.test(flags) && has(args, '777')) risk.destructive = true;
  if (p === 'docker' && ((s === 'system' && has(args, 'prune')) || (s === 'volume' && has(args, 'rm', 'prune')))) risk.destructive = true;
  if (p === 'supabase' && s === 'db' && has(args, 'reset')) risk.destructive = true;
  if (p === 'terraform' && s === 'destroy') risk.destructive = true;
  if (p === 'kubectl' && s === 'delete') risk.destructive = true;

  // database
  const isDbClient = p === 'psql' || p === 'mysql' || p === 'mongosh' || p === 'mongo' || p === 'redis-cli' || p === 'sqlite3';
  const sqlText = isDbClient ? upper(args) + (heredocText ? ' ' + heredocText.toUpperCase() : '') : '';
  const sql = isDbClient ? sqlChanges(sqlText) : null;
  if (sql?.destructive) risk.destructive = true;
  if (sql?.structural) risk.databaseChange = true;
  if (p === 'supabase' && ((s === 'db' && has(args, 'push', 'reset')) || (s === 'migration' && has(args, 'up')))) risk.databaseChange = true;
  if (p === 'prisma' && ((s === 'migrate' && has(args, 'deploy', 'reset', 'dev')) || (s === 'db' && has(args, 'push')))) risk.databaseChange = true;
  if (p === 'drizzle-kit' && (s === 'push' || s === 'migrate' || s.startsWith('push:'))) risk.databaseChange = true;
  if (p === 'knex' && s.startsWith('migrate:')) risk.databaseChange = true;
  if ((p === 'rails' || p === 'rake') && s === 'db:migrate') risk.databaseChange = true;
  if (p === 'alembic' && s === 'upgrade') risk.databaseChange = true;
  if ((p === 'python' || p === 'python3') && has(args, 'manage.py') && has(args, 'migrate')) risk.databaseChange = true;

  // remote
  const joined = args.join(' ') + (heredocText ? '\n' + heredocText : '');
  if (p === 'ssh') {
    // the remote command is what comes after the destination; with no command, it is an interactive session
    const positional = args.filter((a) => !a.startsWith('-'));
    const remoteCmd = positional.slice(1).join(' ') + (heredocText ? '\n' + heredocText : '');
    if (remoteCmd.trim() === '') risk.remote = 'unknown';
    else if (REMOTE_CHANGE_WORDS.test(remoteCmd)) risk.remote = 'change';
    else if (REMOTE_READ_WORDS.test(remoteCmd)) risk.remote = 'read';
    else risk.remote = 'unknown';
  } else if (p === 'scp' || p === 'rsync' || p === 'sftp') {
    const positional = args.filter((a) => !a.startsWith('-'));
    const dest = positional[positional.length - 1] ?? '';
    const isRemote = (a: string) => /^([^/\s]+@)?[A-Za-z0-9.-]+:/.test(a);
    if (p === 'sftp') risk.remote = 'unknown';
    else if (isRemote(dest)) risk.remote = 'change';
    else if (positional.some(isRemote)) risk.remote = 'read';
  } else if (isDbClient && sql) {
    const remoteHost = args.some((a, i) => (a === '-h' || a === '--host') && !/^(localhost|127\.0\.0\.1|::1)$/.test(args[i + 1] ?? '')) || args.some((a) => /:\/\/[^@]*@?(?!localhost|127\.)[A-Za-z0-9.-]+/.test(a) && !/localhost|127\.0\.0\.1/.test(a));
    if (remoteHost) risk.remote = sql.change ? 'change' : sql.readOnly ? 'read' : 'unknown';
  } else if (p === 'kubectl') {
    risk.remote = ['apply', 'delete', 'scale', 'rollout', 'patch', 'edit', 'create', 'replace', 'set', 'exec'].includes(s) ? 'change' : ['get', 'describe', 'logs', 'top', 'version', 'config', 'explain'].includes(s) ? 'read' : 'unknown';
  } else if (p === 'aws' || p === 'gcloud' || p === 'az' || p === 'doctl' || p === 'heroku' || p === 'helm') {
    if (/(^|[\s-])(create|delete|update|put|deploy|install|upgrade|uninstall|rm|cp|sync|apply|set|restart|scale|run)(?![^\s-])/.test(joined)) risk.remote = 'change';
    else if (/(^|[\s-])(get|describe|list|ls|logs|status|show|info)(?![^\s-])/.test(joined)) risk.remote = 'read';
    else risk.remote = 'unknown';
  } else if (p === 'terraform' && (s === 'apply' || s === 'destroy')) {
    risk.remote = 'change';
  } else if (p === 'supabase' && !['start', 'stop', 'status', 'init', 'gen', 'test', 'migration', 'login'].includes(s)) {
    risk.remote = (s === 'db' && has(args, 'push', 'reset')) || (s === 'functions' && has(args, 'deploy')) || s === 'secrets' ? 'change' : 'unknown';
  }

  if (sendsData(p, args)) risk.sendsData = true;
  return risk;
}
