// Abre o relatório com o abridor do sistema (docs/02, seção 8, passo 13).
import type { Host } from '../host/types';
import type { Platform } from './platform';

export function openerArgv(platform: Platform, file: string): string[] {
  if (platform === 'darwin') return ['open', file];
  if (platform === 'win32') return ['cmd', '/c', 'start', '', file];
  return ['xdg-open', file];
}

/** true se o abridor saiu com 0. */
export async function openReport($: Host, platform: Platform, file: string): Promise<boolean> {
  try {
    const r = await $.process.run(openerArgv(platform, file), { timeoutMs: 10000 });
    return r.exitCode === 0;
  } catch {
    return false;
  }
}
