// Texts of a comparison (D40), shared by the conversation summary and the Compare tab.
import { fill, formatInt, formatShortDay } from '../util/format';
import type { Messages } from './messages/index';
import type { Locale } from '../model/locale';
import type { CompareRow, DayRange } from './compare';

/** Above 10 times, a percentage stops meaning anything to readers ("9.781.300%"): words instead. */
export const MANY_PCT = 900;

/** A range as people read it: one day, or "from … to …". */
export function rangeText(M: Messages, r: DayRange, L: Locale): string {
  return r.from === r.to ? formatShortDay(r.from, L) : fill(M['compare.range'], { from: formatShortDay(r.from, L), to: formatShortDay(r.to, L) });
}

/** "went down 27%", in words: the direction is never only a color or an arrow (D40). */
export function tokensChangeText(M: Messages, row: CompareRow, L: Locale): string {
  if (row.direction === null) return M['compare.tokens.none'];
  if (row.direction === 'same') return M['compare.tokens.same'];
  if (row.change === null) return M['compare.tokens.upNoBase'];
  if (row.change > MANY_PCT) return M['compare.tokens.upMany'];
  return fill(M[row.direction === 'down' ? 'compare.tokens.down' : 'compare.tokens.up'], { pct: `${formatInt(Math.abs(row.change), L)}%` });
}
