import { describe, expect, it } from 'vitest';
import { categoryForRound, pickQuip, QUIP_CATEGORIES, QUIP_COUNT } from '../../../src/domain/quips';
import { seededRng, type Rng } from '../../../src/domain/rng';
import { hand, summary } from './helpers';

describe('quips', () => {
  it('has 11 categories of 8 quips', () => {
    expect(QUIP_COUNT).toBe(8);
    expect(QUIP_CATEGORIES).toHaveLength(11);
  });

  it('pickQuip never repeats the last index and reaches every other one', () => {
    const rng = seededRng(5);
    for (let last = 0; last < QUIP_COUNT; last++) {
      const seen = new Set<number>();
      for (let i = 0; i < 500; i++) {
        const q = pickQuip('win', rng, last);
        expect(q).not.toBe(last);
        expect(q).toBeGreaterThanOrEqual(0);
        expect(q).toBeLessThan(QUIP_COUNT);
        seen.add(q);
      }
      expect(seen.size).toBe(QUIP_COUNT - 1);
    }
  });

  it('a chain of picks never repeats consecutively', () => {
    const rng = seededRng(6);
    let last: number | undefined;
    for (let i = 0; i < 2000; i++) {
      const q = pickQuip('lose', rng, last);
      expect(q).not.toBe(last);
      last = q;
    }
  });

  it('without last any index is possible', () => {
    const rng = seededRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(pickQuip('deal', rng));
    expect(seen.size).toBe(QUIP_COUNT);
  });

  it('is deterministic with a seed and always consumes one RNG call', () => {
    const a = seededRng(9);
    const b = seededRng(9);
    expect(Array.from({ length: 20 }, () => pickQuip('bust', a, 3))).toEqual(Array.from({ length: 20 }, () => pickQuip('bust', b, 3)));
    let calls = 0;
    const counting: Rng = { int: (n) => (calls++, n - 1) };
    pickQuip('win', counting);
    pickQuip('levelUp', counting, 2);
    expect(calls).toBe(2);
  });

  it('categoryForRound picks the most notable category', () => {
    expect(categoryForRound(summary(150, [hand('blackjack')]))).toBe('blackjack');
    expect(categoryForRound(summary(0, [hand('lose')], { insurancePaid: true }))).toBe('insuranceWin');
    expect(categoryForRound(summary(100, [hand('win')], { dealerBust: true }))).toBe('dealerBust');
    expect(categoryForRound(summary(100, [hand('win')]))).toBe('win');
    expect(categoryForRound(summary(-50, [hand('surrender')]))).toBe('surrender');
    expect(categoryForRound(summary(-100, [hand('bust')]))).toBe('bust');
    expect(categoryForRound(summary(-100, [hand('lose')]))).toBe('lose');
    expect(categoryForRound(summary(0, [hand('push')]))).toBe('push');
    expect(categoryForRound(summary(0, [hand('win'), hand('bust')]))).toBe('push');
  });
});
