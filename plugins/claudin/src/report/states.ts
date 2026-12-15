// Faixas dos estados especiais (docs/05, seção 8) que dependem da leitura do histórico. Função pura: a página só mostra.
import type { Headline } from '../scale/ratings';
import type { ReportBundle } from './bundle';

/** Acima de 1% de arquivos pulados ou de linhas inválidas, a contagem e "atualize o ClaudIn". */
export const UNREAD_SHARE = 0.01;

export function readingStates(b: ReportBundle): Headline[] {
  const d = b.diagnostics;
  const out: Headline[] = [];
  const longest = [...b.periods].sort((x, y) => y.window.days - x.window.days)[0] ?? null;
  const calls = longest?.calls ?? 0;
  const files = d.filesRead + d.filesFromCache + d.filesSkipped;
  if (files > 0 && calls === 0 && Object.keys(d.unknownLineTypes).length > 0) out.push({ id: 'state.unknownFormat', values: {} });
  const unread = d.filesSkipped + d.invalidLines;
  if (unread > 0 && ((files > 0 && d.filesSkipped / files > UNREAD_SHARE) || (calls > 0 && d.invalidLines / calls > UNREAD_SHARE))) out.push({ id: 'state.unreadFiles', values: { count: unread } });
  const models = [...new Set(b.periods.flatMap((p) => p.spend.byModel.filter((m) => m.costUsd === null).map((m) => m.model)))].sort();
  if (models.length > 0) out.push({ id: 'state.unpriced', values: { models: models.join(', ') } });
  return out;
}
