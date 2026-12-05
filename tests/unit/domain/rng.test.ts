import { afterEach, describe, expect, it, vi } from 'vitest';
import { cryptoRng, seededRng } from '../../../src/domain/rng';

describe('rng', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cryptoRng stays within bounds', () => {
    const rng = cryptoRng();
    for (const n of [1, 2, 3, 6, 7, 13, 52, 312, 1000, 2 ** 31]) {
      for (let i = 0; i < 2000; i++) {
        const v = rng.int(n);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
      }
    }
    expect(rng.int(0)).toBe(0);
    expect(rng.int(-5)).toBe(0);
  });

  it('cryptoRng is roughly uniform', () => {
    const rng = cryptoRng();
    const counts = new Array(6).fill(0);
    const N = 60000;
    for (let i = 0; i < N; i++) counts[rng.int(6)]++;
    for (const c of counts) expect(Math.abs(c - N / 6)).toBeLessThan(N / 6 * 0.06);
  });

  it('cryptoRng falls back to Math.random without Web Crypto', () => {
    vi.stubGlobal('crypto', undefined);
    const rng = cryptoRng();
    for (let i = 0; i < 1000; i++) {
      const v = rng.int(10);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(10);
    }
  });

  it('seededRng is deterministic per seed', () => {
    const seq = (seed: number | string) => {
      const r = seededRng(seed);
      return Array.from({ length: 50 }, () => r.int(1000));
    };
    expect(seq(1)).toEqual(seq(1));
    expect(seq('abc')).toEqual(seq('abc'));
    expect(seq(1)).not.toEqual(seq(2));
    expect(seq('abc')).not.toEqual(seq('abd'));
  });

  it('seededRng stays within bounds and covers every value', () => {
    const r = seededRng(99);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = r.int(52);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(52);
      seen.add(v);
    }
    expect(seen.size).toBe(52);
  });
});
