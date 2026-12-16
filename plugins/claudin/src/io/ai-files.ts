// `~/.claudin/ai/` (docs/12, section 9). Derived content lives here: what the AI wrote about the work.
// Never goes to anonymous mode; `/claudin ai delete` deletes everything except usage.json.
import type { Host } from '../host/types';
import type { ConversationLabel } from '../ai/types';
import { LABEL_TTL_DAYS, labelMonth, parseLabelsFile } from '../ai/labels';
import type { TopicsFile } from '../ai/topics';
import { parseTopics } from '../ai/topics';
import type { HiddenFile } from '../ai/findings';
import { parseHidden } from '../ai/findings';
import type { UsageFile } from '../ai/usage';
import { parseUsage } from '../ai/usage';
import type { TopicDays } from '../ai/topic-days';
import { parseTopicDays } from '../ai/topic-days';
import { readJson, removeFile, writeJsonAtomic } from './data-dir';
import { dataFile } from './paths';
import type { ProductPaths } from './paths';

export const MAX_RESULTS = 60;
const MONTH_FILE = /^(\d{4}-\d{2})\.json(?![\s\S])/;
const RESULT_FILE = /^[0-9a-f]{16}\.json(?![\s\S])/;

const aiFile = (paths: ProductPaths, ...rest: string[]) => dataFile(paths, 'ai', ...rest);

async function namesIn($: Host, dir: string, re: RegExp): Promise<string[]> {
  try {
    if (!(await $.fs.exists(dir))) return [];
    return (await $.fs.list(dir)).filter((e) => e.kind === 'file' && re.test(e.name)).map((e) => e.name).sort();
  } catch {
    return [];
  }
}

export async function loadLabels($: Host, paths: ProductPaths): Promise<Map<string, ConversationLabel>> {
  const out = new Map<string, ConversationLabel>();
  for (const name of await namesIn($, aiFile(paths, 'labels'), MONTH_FILE)) {
    for (const l of parseLabelsFile(await readJson($, aiFile(paths, 'labels', name)))) out.set(l.sessionId, l);
  }
  return out;
}

/** Writes the months that changed; drops labels older than 90 days and deletes empty months. */
export async function saveLabels($: Host, paths: ProductPaths, labels: ReadonlyMap<string, ConversationLabel>, now: number): Promise<void> {
  const byMonth = new Map<string, ConversationLabel[]>();
  for (const l of labels.values()) {
    if (now - l.startedAt > LABEL_TTL_DAYS * 86_400_000) continue;
    const m = labelMonth(l.startedAt);
    byMonth.set(m, [...(byMonth.get(m) ?? []), l]);
  }
  for (const [m, list] of byMonth) {
    list.sort((a, b) => a.startedAt - b.startedAt || a.sessionId.localeCompare(b.sessionId));
    await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'labels', `${m}.json`), { schemaVersion: 1, labels: list });
  }
  for (const name of await namesIn($, aiFile(paths, 'labels'), MONTH_FILE)) {
    if (!byMonth.has(name.slice(0, 7))) await removeFile($, paths.dataDir, aiFile(paths, 'labels', name));
  }
}

export async function loadTopics($: Host, paths: ProductPaths): Promise<TopicsFile> {
  return parseTopics(await readJson($, aiFile(paths, 'topics.json')));
}
export async function saveTopics($: Host, paths: ProductPaths, f: TopicsFile): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'topics.json'), f);
}

export async function loadHidden($: Host, paths: ProductPaths): Promise<HiddenFile> {
  return parseHidden(await readJson($, aiFile(paths, 'hidden.json')));
}
export async function saveHidden($: Host, paths: ProductPaths, f: HiddenFile): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'hidden.json'), f);
}

export async function loadUsage($: Host, paths: ProductPaths): Promise<UsageFile> {
  return parseUsage(await readJson($, aiFile(paths, 'usage.json')));
}
export async function saveUsage($: Host, paths: ProductPaths, f: UsageFile): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'usage.json'), f);
}

/** Translations of /insights, by the hash of the original text (the original is not kept). */
export async function loadTranslations($: Host, paths: ProductPaths): Promise<Record<string, string>> {
  const raw = await readJson($, aiFile(paths, 'translations.json'));
  const out: Record<string, string> = {};
  const by = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['byHash'] : null;
  if (typeof by === 'object' && by !== null) {
    for (const [k, v] of Object.entries(by as Record<string, unknown>)) if (/^[0-9a-f]{16}(?![\s\S])/.test(k) && typeof v === 'string' && v.length <= 400) out[k] = v;
  }
  return out;
}
export async function saveTranslations($: Host, paths: ProductPaths, byHash: Record<string, string>): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'translations.json'), { schemaVersion: 1, byHash });
}

export async function loadTopicDays($: Host, paths: ProductPaths): Promise<TopicDays> {
  const out: TopicDays = {};
  for (const name of await namesIn($, aiFile(paths, 'topic-days'), MONTH_FILE)) Object.assign(out, parseTopicDays(await readJson($, aiFile(paths, 'topic-days', name))));
  return out;
}
export async function saveTopicDays($: Host, paths: ProductPaths, td: TopicDays): Promise<void> {
  const byMonth = new Map<string, TopicDays>();
  for (const [d, list] of Object.entries(td)) {
    const m = d.slice(0, 7);
    byMonth.set(m, { ...(byMonth.get(m) ?? {}), [d]: list });
  }
  for (const [m, days] of byMonth) await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'topic-days', `${m}.json`), { schemaVersion: 1, days });
  for (const name of await namesIn($, aiFile(paths, 'topic-days'), MONTH_FILE)) if (!byMonth.has(name.slice(0, 7))) await removeFile($, paths.dataDir, aiFile(paths, 'topic-days', name));
}

/** Stage 2 result stored under the key hash(input + version + model). */
export async function loadResult($: Host, paths: ProductPaths, key: string): Promise<unknown> {
  if (!/^[0-9a-f]{16}(?![\s\S])/.test(key)) return null;
  const raw = await readJson($, aiFile(paths, 'results', `${key}.json`));
  return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['value'] ?? null : null;
}
export async function saveResult($: Host, paths: ProductPaths, key: string, value: unknown, now: number): Promise<void> {
  await writeJsonAtomic($, paths.dataDir, aiFile(paths, 'results', `${key}.json`), { schemaVersion: 1, savedAt: now, value });
  const names = await namesIn($, aiFile(paths, 'results'), RESULT_FILE);
  if (names.length <= MAX_RESULTS) return;
  const dated: { name: string; at: number }[] = [];
  for (const name of names) {
    const raw = await readJson($, aiFile(paths, 'results', name));
    const at = typeof raw === 'object' && raw !== null && typeof (raw as Record<string, unknown>)['savedAt'] === 'number' ? (raw as Record<string, number>)['savedAt'] as number : 0;
    dated.push({ name, at });
  }
  dated.sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
  for (const d of dated.slice(MAX_RESULTS)) await removeFile($, paths.dataDir, aiFile(paths, 'results', d.name));
}

/** /claudin ai delete: deletes each file in ai/, except usage.json. Returns how many were deleted. */
export async function deleteAiWritings($: Host, paths: ProductPaths): Promise<number> {
  let n = 0;
  const walk = async (dir: string): Promise<void> => {
    let entries: { name: string; kind: string }[] = [];
    try {
      if (!(await $.fs.exists(dir))) return;
      entries = await $.fs.list(dir);
    } catch {
      return;
    }
    for (const e of entries) {
      const p = `${dir}/${e.name}`;
      if (e.kind === 'dir') await walk(p);
      else if (e.kind === 'file' && !(dir === aiFile(paths) && e.name === 'usage.json')) { await removeFile($, paths.dataDir, p); n += 1; }
    }
  };
  await walk(aiFile(paths));
  return n;
}
