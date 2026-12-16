// Operating system without process.platform (docs/02, section 7.3).
import type { Host } from '../host/types';

export type Platform = 'darwin' | 'win32' | 'linux';

export async function detectPlatform($: Host): Promise<Platform> {
  if ((await $.env.get('OS')) === 'Windows_NT') return 'win32';
  try {
    const r = await $.process.run(['uname', '-s'], { timeoutMs: 5000 });
    if (r.exitCode === 0 && r.stdout.trim() === 'Darwin') return 'darwin';
  } catch {
    // no uname: stays as Linux
  }
  return 'linux';
}
