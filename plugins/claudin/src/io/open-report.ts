// Opens the report with the system opener (docs/02, section 8, step 13).
import type { Host } from '../host/types';
import type { Platform } from './platform';

export function openerArgv(platform: Platform, file: string): string[] {
  if (platform === 'darwin') return ['open', file];
  if (platform === 'win32') return ['cmd', '/c', 'start', '', file];
  return ['xdg-open', file];
}

/** true if the opener exited with 0. */
export async function openReport($: Host, platform: Platform, file: string): Promise<boolean> {
  try {
    const r = await $.process.run(openerArgv(platform, file), { timeoutMs: 10000 });
    return r.exitCode === 0;
  } catch {
    return false;
  }
}
