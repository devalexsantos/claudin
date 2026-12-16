// /claudin ai on|off|delete, ai on|off <I…> and hide <code> (docs/12, sections 3, 8 and 9; docs/14, section 3.1).
// The answers come from the catalog: no text written by the AI goes back to the conversation.
import type { Host } from '../host/types';
import type { Settings } from '../model/settings';
import type { Messages } from '../report/messages/index';
import type { ReportBundle } from '../report/bundle';
import { reportHtml } from '../report/html';
import { fill } from '../util/format';
import type { AiAnalysisId } from '../ai/types';
import { emptyAiBundle } from '../ai/types';
import { hide, isFindingKey } from '../ai/findings';
import type { ProductPaths } from '../io/paths';
import { dataFile, joinPath } from '../io/paths';
import { readJson, writeAtomic, writeJsonAtomic } from '../io/data-dir';
import { saveSettings } from '../io/settings-file';
import { deleteAiWritings, loadHidden, saveHidden } from '../io/ai-files';

export async function aiCommand($: Host, paths: ProductPaths, settings: Settings, action: 'on' | 'off' | 'delete' | 'bad', analysis: AiAnalysisId | null, M: Messages, now: number): Promise<string> {
  if (action === 'bad') return M['ai.reply.usage'];
  if (action === 'delete') return deleteAi($, paths, settings, M, now);
  if (analysis !== null) {
    const disabled = new Set(settings.ai.disabled);
    if (action === 'on') disabled.delete(analysis); else disabled.add(analysis);
    await saveSettings($, paths, { ...settings, ai: { ...settings.ai, disabled: [...disabled].sort() } });
    const name = M[`ai.name.${analysis}`];
    return action === 'on' ? fill(M['ai.reply.typeOn'], { name }) : fill(M['ai.reply.typeOff'], { name, id: analysis.toUpperCase() });
  }
  // Typing `/claudin ai on` counts as consent (docs/12, section 3).
  const consent = action === 'on' ? 'granted' : 'declined';
  await saveSettings($, paths, { ...settings, ai: { ...settings.ai, consent, decidedAt: new Date(now).toISOString() } });
  return action === 'on' ? M['ai.reply.on'] : M['ai.reply.off'];
}

/** The product's last.json files: the global one and each project's. */
export async function lastFiles($: Host, paths: ProductPaths): Promise<string[]> {
  const out = [dataFile(paths, 'last.json')];
  const dir = dataFile(paths, 'projects');
  try {
    if (await $.fs.exists(dir)) for (const e of await $.fs.list(dir)) if (e.kind === 'dir' && /^[A-Za-z0-9_-]{1,64}(?![\s\S])/.test(e.name)) out.push(joinPath(dir, e.name, 'last.json'));
  } catch {
    // no projects folder: only the global one
  }
  return out;
}

function isBundle(v: unknown): v is ReportBundle {
  return typeof v === 'object' && v !== null && (v as { schemaVersion?: unknown }).schemaVersion === 1 && Array.isArray((v as { periods?: unknown }).periods);
}

/**
 * Deletes everything the AI wrote (except usage.json, numbers only), turns the analyses off and rewrites each
 * last.json and report.html without those texts. Touches nothing else.
 */
export async function deleteAi($: Host, paths: ProductPaths, settings: Settings, M: Messages, now: number): Promise<string> {
  const count = await deleteAiWritings($, paths);
  await saveSettings($, paths, { ...settings, ai: { ...settings.ai, consent: 'declined', decidedAt: new Date(now).toISOString() } });
  for (const f of await lastFiles($, paths)) {
    const raw = await readJson($, f);
    if (!isBundle(raw)) continue;
    const clean: ReportBundle = { ...raw, ai: emptyAiBundle('declined', settings.ai.tier) };
    try {
      await writeJsonAtomic($, paths.dataDir, f, clean);
      await writeAtomic($, paths.dataDir, f.replace(/last\.json(?![\s\S])/, 'report.html'), reportHtml(clean));
    } catch {
      // bundle from an old version that the placeholder page cannot draw: last.json has already come out clean
    }
  }
  return fill(M['ai.reply.delete'], { count });
}

/** Hides a finding by its code from the last report (global or project, the most recent). */
export async function hideCommand($: Host, paths: ProductPaths, candidates: readonly string[], code: string, M: Messages, now: number): Promise<string> {
  if (code === '') return M['hide.usage'];
  let latest: { generatedAt: string; codes: Record<string, unknown> } | null = null;
  for (const f of candidates) {
    const raw = await readJson($, f);
    if (!isBundle(raw)) continue;
    const codes = (raw as { ai?: { codes?: unknown } }).ai?.codes;
    if (typeof raw.generatedAt !== 'string' || typeof codes !== 'object' || codes === null) continue;
    if (latest === null || raw.generatedAt > latest.generatedAt) latest = { generatedAt: raw.generatedAt, codes: codes as Record<string, unknown> };
  }
  const key = latest?.codes[code];
  if (!isFindingKey(key)) return fill(M['hide.unknown'], { code });
  await saveHidden($, paths, hide(await loadHidden($, paths), key, now));
  return M['hide.reply'];
}

/** "Show again what I hid": empties hidden.json. */
export async function showHiddenAgain($: Host, paths: ProductPaths): Promise<void> {
  await saveHidden($, paths, { schemaVersion: 1, hidden: [] });
}
