// ~/.claudin/license.json: a chave fica só aqui (docs/10, seção 5). Nunca no relatório, em last.json ou em errors.log.
import type { Host } from '../host/types';
import type { LicenseFile } from '../license/types';
import { parseLicenseFile } from '../license/state';
import type { ProductPaths } from './paths';
import { dataFile } from './paths';
import { readJson, removeFile, writeJsonAtomic } from './data-dir';

export function licensePath(paths: ProductPaths): string {
  return dataFile(paths, 'license.json');
}

/** Arquivo ausente, ilegível ou fora do contrato: null, sem erro. */
export async function loadLicense($: Host, paths: ProductPaths): Promise<LicenseFile | null> {
  return parseLicenseFile(await readJson($, licensePath(paths)));
}

export async function saveLicense($: Host, paths: ProductPaths, file: LicenseFile): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, licensePath(paths), file);
}

export async function removeLicense($: Host, paths: ProductPaths): Promise<void> {
  await removeFile($, paths.dataDir, licensePath(paths));
}
