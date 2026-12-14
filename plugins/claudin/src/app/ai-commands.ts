// /claudin ai on|off|delete, ai on|off <I…> e hide <código> (docs/12, seções 3, 8 e 9; docs/14, seção 3.1).
// As respostas são do catálogo: nenhum texto escrito pela IA volta para a conversa.
import type { Host } from '../host/types';
import type { Settings } from '../model/settings';
import type { Messages } from '../report/messages/index';
import type { ReportBundle } from '../report/bundle';
import { debugHtml } from '../report/debug-html';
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
  // Digitar `/claudin ai on` vale como consentimento (docs/12, seção 3).
  const consent = action === 'on' ? 'granted' : 'declined';
  await saveSettings($, paths, { ...settings, ai: { ...settings.ai, consent, decidedAt: new Date(now).toISOString() } });
  return action === 'on' ? M['ai.reply.on'] : M['ai.reply.off'];
}

/** Os last.json do produto: o global e o de cada projeto. */
export async function lastFiles($: Host, paths: ProductPaths): Promise<string[]> {
  const out = [dataFile(paths, 'last.json')];
  const dir = dataFile(paths, 'projects');
  try {
    if (await $.fs.exists(dir)) for (const e of await $.fs.list(dir)) if (e.kind === 'dir' && /^[A-Za-z0-9_-]{1,64}(?![\s\S])/.test(e.name)) out.push(joinPath(dir, e.name, 'last.json'));
  } catch {
    // sem pasta de projetos: só o global
  }
  return out;
}

function isBundle(v: unknown): v is ReportBundle {
  return typeof v === 'object' && v !== null && (v as { schemaVersion?: unknown }).schemaVersion === 1 && Array.isArray((v as { periods?: unknown }).periods);
}

/**
 * Apaga tudo que a IA escreveu (menos usage.json, só números), desliga as análises e regrava cada
 * last.json e report.html sem esses textos. Não toca em mais nada.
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
      await writeAtomic($, paths.dataDir, f.replace(/last\.json(?![\s\S])/, 'report.html'), debugHtml(clean));
    } catch {
      // pacote de versão antiga que a página provisória não sabe desenhar: o last.json já saiu limpo
    }
  }
  return fill(M['ai.reply.delete'], { count });
}

/** Esconde um achado pelo código do último relatório (global ou do projeto, o mais recente). */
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

/** "Mostrar de novo o que escondi": esvazia hidden.json. */
export async function showHiddenAgain($: Host, paths: ProductPaths): Promise<void> {
  await saveHidden($, paths, { schemaVersion: 1, hidden: [] });
}
