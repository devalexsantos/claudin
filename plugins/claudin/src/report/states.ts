// Bands of the special states (docs/05, section 8) that depend on reading the history. Pure function: the page only shows.
import type { Headline } from '../scale/ratings';
import type { ReportBundle } from './bundle';

/** Above 1% of skipped files or invalid lines, the count and "update ClaudIn". */
export const UNREAD_SHARE = 0.01;
/** Model name of a call whose record does not say the model (parse/file-records.ts). */
const UNKNOWN_MODEL = 'unknown';

export function readingStates(b: ReportBundle): Headline[] {
  const d = b.diagnostics;
  const out: Headline[] = [];
  const longest = [...b.periods].sort((x, y) => y.window.days - x.window.days)[0] ?? null;
  const calls = longest?.calls ?? 0;
  const files = d.filesRead + d.filesFromCache + d.filesSkipped;
  if (files > 0 && calls === 0 && Object.keys(d.unknownLineTypes).length > 0) out.push({ id: 'state.unknownFormat', values: {} });
  const unread = d.filesSkipped + d.invalidLines;
  if (unread > 0 && ((files > 0 && d.filesSkipped / files > UNREAD_SHARE) || (calls > 0 && d.invalidLines / calls > UNREAD_SHARE))) out.push({ id: 'state.unreadFiles', values: { count: unread } });
  const unpriced = [...new Set(b.periods.flatMap((p) => p.spend.byModel.filter((m) => m.costUsd === null).map((m) => m.model)))].sort();
  // `unknown` is not a model: the record did not say which one. Updating would not help, so it gets its own notice.
  const models = unpriced.filter((m) => m !== UNKNOWN_MODEL);
  if (models.length > 0) out.push({ id: 'state.unpriced', values: { models: models.join(', ') } });
  if (unpriced.includes(UNKNOWN_MODEL) && b.periods.some((p) => p.spend.costUsd.total === null)) out.push({ id: 'state.unknownModel', values: {} });
  return out;
}
