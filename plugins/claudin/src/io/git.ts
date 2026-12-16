// The only place that runs `git` (docs/08, section 4). Read-only, no network, no external program.
//
// Running git inside a repository executes whatever its settings say. That is why every call:
// - only uses subcommands from the list (`ALLOWED`); `worktree` only with `list`;
// - `--no-pager` and `--no-optional-locks` (does not write the index or lock anything);
// - `-c` turning off what the repository settings could trigger: file monitor,
//   hooks (a folder that does not exist), pager, external diff, signing (gpg), ssh and network protocols;
// - `--no-ext-diff` and `--no-textconv` in `log`;
// - arguments as a list (never through an interpreter), 5 s timeout.
// The mod does not set environment variables: everything goes through command-line options.
import type { Host } from '../host/types';

export const GIT_TIMEOUT_MS = 5000;

/** Allowed subcommands. Any other is refused before running. */
export const ALLOWED = new Set(['rev-parse', 'symbolic-ref', 'log', 'ls-files', 'check-ignore', 'worktree']);

/** Hooks folder that does not exist: no repository hook runs. */
const NO_HOOKS = '/nonexistent/claudin-no-hooks';

export const SAFE_CONFIG: readonly string[] = [
  '-c', 'core.fsmonitor=false',
  '-c', `core.hooksPath=${NO_HOOKS}`,
  '-c', 'core.pager=cat',
  '-c', 'core.sshCommand=false',
  '-c', 'diff.external=',
  '-c', 'log.showSignature=false',
  '-c', 'gpg.program=false',
  '-c', 'protocol.allow=never',
  '-c', 'credential.helper=',
  '-c', 'core.untrackedCache=false',
];

export class GitRefused extends Error {}

/** Full argv of a call. Pure: the tests check the list. */
export function gitArgv(sub: string, args: readonly string[]): string[] {
  if (!ALLOWED.has(sub)) throw new GitRefused(`subcommand not allowed: ${sub}`);
  if (sub === 'worktree' && args[0] !== 'list') throw new GitRefused('worktree só com list');
  const extra = sub === 'log' ? ['--no-ext-diff', '--no-textconv'] : [];
  return ['git', '--no-pager', '--no-optional-locks', ...SAFE_CONFIG, sub, ...extra, ...args];
}

/** git output, or null if it failed, took too long, is not a repository or git does not exist. */
export async function gitRead($: Host, cwd: string, sub: string, args: readonly string[]): Promise<string | null> {
  const argv = gitArgv(sub, args);
  try {
    const r = await $.process.run(argv, { cwd, timeoutMs: GIT_TIMEOUT_MS });
    return r.exitCode === 0 ? r.stdout : null;
  } catch {
    return null;
  }
}

/** Like `gitRead`, but returns the exit code (for `check-ignore`, which exits with 1 when nothing matches). */
export async function gitExit($: Host, cwd: string, sub: string, args: readonly string[]): Promise<number | null> {
  const argv = gitArgv(sub, args);
  try {
    return (await $.process.run(argv, { cwd, timeoutMs: GIT_TIMEOUT_MS })).exitCode;
  } catch {
    return null;
  }
}
