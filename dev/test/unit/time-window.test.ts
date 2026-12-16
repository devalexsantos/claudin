import { describe, expect, test } from 'vitest';
import { dayString, parseDay, parseInstant, startOfLocalDayFromString } from '../../../plugins/claudin/src/util/time';
import { dayRangeWindow, daysOf, inWindow, lastDays } from '../../../plugins/claudin/src/model/window';

const brt = () => -180;
const utc = () => 0;
const NOW = Date.parse('2026-12-14T12:00:00Z'); // 09:00 in Brasília

describe('window and local day', () => {
  test('local day with negative offset and day rollover', () => {
    const at = Date.parse('2026-12-12T02:00:00Z');
    expect(dayString(at, -180)).toBe('2026-12-11');
    expect(dayString(at, 0)).toBe('2026-12-12');
    expect(dayString(Date.parse('2026-12-12T03:00:00Z'), -180)).toBe('2026-12-12');
  });

  test('local midnight', () => {
    expect(startOfLocalDayFromString('2026-12-07', brt)).toBe(Date.parse('2026-12-07T03:00:00Z'));
    expect(startOfLocalDayFromString('2026-02-30', brt)).toBeNull();
  });

  test('last 7 days: from the start of today − 6 until now', () => {
    const w = lastDays(NOW, 7, brt);
    expect(w.from).toBe(Date.parse('2026-12-08T03:00:00Z'));
    expect(w.to).toBe(NOW);
    expect(daysOf(w, brt)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(daysOf(lastDays(NOW, 30, utc), utc)).toHaveLength(30);
  });

  test('start bound included, end bound not', () => {
    const w = { from: 1000, to: 2000 };
    expect(inWindow(1000, w)).toBe(true);
    expect(inWindow(1999, w)).toBe(true);
    expect(inWindow(2000, w)).toBe(false);
    expect(inWindow(999, w)).toBe(false);
  });

  test('a date period runs to the end of the second day', () => {
    const w = dayRangeWindow('2026-12-07', '2026-12-12', brt);
    expect(w).toEqual({ from: Date.parse('2026-12-07T03:00:00Z'), to: Date.parse('2026-12-13T03:00:00Z') });
    expect(dayRangeWindow('2026-12-12', '2026-12-07', brt)).toBeNull();
  });

  test('instant with time zone', () => {
    expect(parseInstant('2026-12-13T15:41:00-03:00')).toBe(Date.parse('2026-12-13T18:41:00Z'));
    expect(parseInstant('2026-12-13')).toBeNull();
    expect(parseDay('2026-13-01')).toBeNull();
  });
});
