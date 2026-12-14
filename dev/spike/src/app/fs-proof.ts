import type { EngineInterface } from 'claude-code';
import { spikeDir } from '../io/json-file';
import { shapeOf } from '../pure/shape';

function codes(s: string): string {
  return [...s].map((c) => c.codePointAt(0)!.toString(16)).join(' ');
}

async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await fn() };
  } catch (err) {
    return { ok: false, error: String(err).slice(0, 160) };
  }
}

/** Q27: comportamento de $.fs. Só com arquivos inventados em ~/.claudin/spike/fs. */
export async function fsProof($: EngineInterface): Promise<Record<string, unknown>> {
  const base = `${await spikeDir($)}/fs`;
  const out: Record<string, unknown> = {};
  const nested = `${base}/a/b/c/novo.txt`;
  out['writeCreatesDirs'] = await attempt(async () => { await $.fs.write(nested, 'x'); return await $.fs.exists(nested); });
  // "aç" = 61 | c3 a7 ; "ão" = c3 a3 6f
  const acc = `${base}/acentos.txt`;
  await $.fs.write(acc, 'açãoé');
  out['readOffset0Len2'] = await attempt(async () => codes(await $.fs.read(acc, { offset: 0, length: 2 })));
  out['readOffset2Len3'] = await attempt(async () => codes(await $.fs.read(acc, { offset: 2, length: 3 })));
  out['readPastEnd'] = await attempt(async () => (await $.fs.read(acc, { offset: 100, length: 10 })).length);
  out['statShape'] = await attempt(async () => shapeOf(await $.fs.stat(acc)));
  out['listShape'] = await attempt(async () => shapeOf(await $.fs.list(base)));
  const tmp = `${base}/rename.tmp`;
  const fin = `${base}/rename.json`;
  out['renameReplaces'] = await attempt(async () => {
    await $.fs.write(fin, 'velho');
    await $.fs.write(tmp, 'novo');
    await $.fs.rename(tmp, fin);
    return { tmpExists: await $.fs.exists(tmp), finalIsNew: (await $.fs.read(fin)) === 'novo' };
  });
  out['removeFile'] = await attempt(async () => { await $.fs.remove(fin); return { existsAfter: await $.fs.exists(fin) }; });
  out['removeEmptyDir'] = await attempt(async () => {
    await $.fs.remove(nested);
    await $.fs.remove(`${base}/a/b/c`);
    return { existsAfter: await $.fs.exists(`${base}/a/b/c`) };
  });
  out['readOver4MiBLength'] = await attempt(async () => (await $.fs.read(acc, { offset: 0, length: 4 * 1024 * 1024 + 1 })).length);
  out['writeOutsideHomeRejected'] = 'não testado de propósito: o produto só escreve em ~/.claudin';
  return out;
}
