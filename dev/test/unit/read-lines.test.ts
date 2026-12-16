import { describe, expect, test } from 'vitest';
import { runFixture } from './helpers';

describe('chunked reading', () => {
  test('the chunks history read in 64-byte pieces gives the same bundle as read at once', async () => {
    const whole = await runFixture('chunks');
    const small = await runFixture('chunks', { chunkSize: 64 });
    const strip = (b: unknown) => JSON.parse(JSON.stringify(b, (k, v) => (k === 'generatedAt' ? undefined : v)));
    expect(strip(small.bundle)).toEqual(strip(whole.bundle));
    const s = whole.bundle?.periods.find((p) => p.id === '30d');
    expect(s?.calls).toBe(13);
    expect(whole.bundle?.diagnostics.invalidLines).toBe(0);
  });

  test('broken history: invalid lines counted, truncated last line ignored, nothing breaks', async () => {
    const r = await runFixture('broken', { chunkSize: 1024 * 1024 });
    expect(r.bundle?.periods.find((p) => p.id === '30d')?.calls).toBe(1);
    expect(r.bundle?.diagnostics.invalidLines).toBe(2);
    expect(r.bundle?.diagnostics.unknownLineTypes).toEqual({ 'mystery-type': 1 });
  });
});
