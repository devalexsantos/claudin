// O único lugar que roda `git` (docs/08, seção 4). Só leitura, sem rede, sem programa externo.
//
// Rodar git dentro de um repositório executa o que a configuração dele mandar. Por isso toda chamada:
// - só com os subcomandos da lista (`ALLOWED`); `worktree` só com `list`;
// - `--no-pager` e `--no-optional-locks` (não grava o índice nem trava nada);
// - `-c` desligando o que a configuração do repositório poderia disparar: monitor de arquivos,
//   ganchos (pasta que não existe), paginador, diff externo, assinatura (gpg), ssh e protocolos de rede;
// - `--no-ext-diff` e `--no-textconv` no `log`;
// - argumentos em lista (nunca por interpretador), tempo limite de 5 s.
// O mod não define variável de ambiente: tudo vai por opção de linha de comando.
import type { Host } from '../host/types';

export const GIT_TIMEOUT_MS = 5000;

/** Subcomandos permitidos. Qualquer outro é recusado antes de rodar. */
export const ALLOWED = new Set(['rev-parse', 'symbolic-ref', 'log', 'ls-files', 'check-ignore', 'worktree']);

/** Pasta de ganchos que não existe: nenhum gancho do repositório roda. */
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

/** argv completo de uma chamada. Pura: os testes conferem a lista. */
export function gitArgv(sub: string, args: readonly string[]): string[] {
  if (!ALLOWED.has(sub)) throw new GitRefused(`subcomando não permitido: ${sub}`);
  if (sub === 'worktree' && args[0] !== 'list') throw new GitRefused('worktree só com list');
  const extra = sub === 'log' ? ['--no-ext-diff', '--no-textconv'] : [];
  return ['git', '--no-pager', '--no-optional-locks', ...SAFE_CONFIG, sub, ...extra, ...args];
}

/** Saída do git, ou null se falhou, demorou, não é repositório ou o git não existe. */
export async function gitRead($: Host, cwd: string, sub: string, args: readonly string[]): Promise<string | null> {
  const argv = gitArgv(sub, args);
  try {
    const r = await $.process.run(argv, { cwd, timeoutMs: GIT_TIMEOUT_MS });
    return r.exitCode === 0 ? r.stdout : null;
  } catch {
    return null;
  }
}

/** Como `gitRead`, mas devolve o código de saída (para `check-ignore`, que sai com 1 quando nada casa). */
export async function gitExit($: Host, cwd: string, sub: string, args: readonly string[]): Promise<number | null> {
  const argv = gitArgv(sub, args);
  try {
    return (await $.process.run(argv, { cwd, timeoutMs: GIT_TIMEOUT_MS })).exitCode;
  } catch {
    return null;
  }
}
