// Reading and writing `~/.claudin/actions.json`. Only action ids and dates.
import type { Host } from '../host/types';
import type { ActionsLog } from '../store/actions-log';
import { parseActionsLog } from '../store/actions-log';
import { readJson, writeJsonAtomic } from './data-dir';
import { dataFile } from './paths';
import type { ProductPaths } from './paths';

export async function loadActionsLog($: Host, paths: ProductPaths): Promise<ActionsLog> {
  return parseActionsLog(await readJson($, dataFile(paths, 'actions.json')));
}

export async function saveActionsLog($: Host, paths: ProductPaths, log: ActionsLog): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, dataFile(paths, 'actions.json'), log);
}
