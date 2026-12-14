import { describe, expect, test } from 'vitest';
import { runFixture } from './helpers';

describe('leitura em partes', () => {
  test('o histórico chunks lido com trechos de 64 bytes dá o mesmo pacote que lido de uma vez', async () => {
    const whole = await runFixture('chunks');
    const small = await runFixture('chunks', { chunkSize: 64 });
    const strip = (b: unknown) => JSON.parse(JSON.stringify(b, (k, v) => (k === 'generatedAt' ? undefined : v)));
    expect(strip(small.bundle)).toEqual(strip(whole.bundle));
    const s = whole.bundle?.periods.find((p) => p.id === '30d');
    expect(s?.calls).toBe(13);
    expect(whole.bundle?.diagnostics.invalidLines).toBe(0);
  });

  test('histórico broken: inválidas contadas, linha cortada no fim ignorada, nada quebra', async () => {
    const r = await runFixture('broken', { chunkSize: 1024 * 1024 });
    expect(r.bundle?.periods.find((p) => p.id === '30d')?.calls).toBe(1);
    expect(r.bundle?.diagnostics.invalidLines).toBe(2);
    expect(r.bundle?.diagnostics.unknownLineTypes).toEqual({ 'mystery-type': 1 });
  });
});
