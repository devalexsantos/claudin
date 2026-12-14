import type { EngineInterface } from 'claude-code';

/** Q27: o que existe no ambiente do mod. Só sim/não e números. */
export async function envProof($: EngineInterface): Promise<Record<string, unknown>> {
  const g = globalThis as Record<string, unknown>;
  const U = Uint8Array as unknown as Record<string, unknown>;
  const clockNow = await $.clock.now();
  const dateNow = typeof Date.now === 'function' ? Date.now() : null;
  const uname = await $.process.run(['uname', '-s'], { timeoutMs: 5000 }).then(
    (r) => ({ exitCode: r.exitCode, stdout: r.stdout.trim() }),
    (err: unknown) => ({ error: String(err).slice(0, 120) }),
  );
  let tz: string | null = null;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = null; }
  return {
    dateNow: dateNow !== null,
    clockMinusDateMs: dateNow === null ? null : clockNow - dateNow,
    getTimezoneOffset: new Date(Date.UTC(2026, 11, 10)).getTimezoneOffset(),
    intlTimeZone: tz,
    TextEncoder: typeof g['TextEncoder'] === 'function',
    TextDecoder: typeof g['TextDecoder'] === 'function',
    cryptoSubtle: typeof (g['crypto'] as { subtle?: unknown } | undefined)?.subtle === 'object',
    Uint8ArrayFromBase64: typeof U['fromBase64'] === 'function',
    atob: typeof g['atob'] === 'function',
    setTimeout: typeof g['setTimeout'],
    homeSet: typeof (await $.env.get('HOME')) === 'string',
    osVar: (await $.env.get('OS')) ?? null,
    uname,
  };
}
