import { describe, expect, test } from 'vitest';
import { clipTo, coveredMs, coveredMsByDay, intersectWith, minutesOf, unionOf } from '../../../plugins/claudin/src/util/intervals';

const H = 3_600_000;
const brt = () => -180;

describe('intervalos', () => {
  test('união junta sobrepostos e encostados, descarta vazios', () => {
    expect(unionOf([[5, 10], [0, 3], [3, 4], [8, 12], [20, 20], [30, 25]])).toEqual([[0, 4], [5, 12]]);
    expect(coveredMs([[0, 10], [5, 15], [20, 30]])).toBe(25);
  });

  test('ferramentas em paralelo não contam em dobro', () => {
    expect(coveredMs([[0, 60_000], [0, 60_000], [30_000, 90_000]])).toBe(90_000);
  });

  test('corte na janela', () => {
    expect(clipTo([[0, 10], [15, 25], [30, 40]], 5, 20)).toEqual([[5, 10], [15, 20]]);
  });

  test('divisão por dia local atravessando a meia-noite de Brasília', () => {
    const midnightBrt = Date.parse('2026-12-10T03:00:00Z');
    const m = coveredMsByDay([[midnightBrt - H, midnightBrt + 2 * H]], brt);
    expect(Object.fromEntries(m)).toEqual({ '2026-12-09': H, '2026-12-10': 2 * H });
  });

  test('minutos com uma casa', () => {
    expect(minutesOf(620_000)).toBe(10.3);
    expect(minutesOf(0)).toBe(0);
  });
});

describe('interseção', () => {
  test('só o que cai dentro', () => {
    expect(intersectWith([[0, 10], [20, 40]], [[5, 25], [30, 35]])).toEqual([[5, 10], [20, 25], [30, 35]]);
    expect(intersectWith([[0, 10]], [])).toEqual([]);
  });
});
