import { describe, expect, it } from 'vitest';
import { canSplitPair, evaluate, isHardTotal } from '../../../src/domain/hand';
import { cards } from './helpers';

describe('hand evaluation', () => {
  it('hard totals', () => {
    expect(evaluate(cards('10S 7H'))).toEqual({ total: 17, soft: false, blackjack: false, bust: false });
    expect(evaluate(cards('KS QH 2D'))).toEqual({ total: 22, soft: false, blackjack: false, bust: true });
    expect(evaluate(cards('5S 6H'))).toMatchObject({ total: 11, soft: false });
    expect(evaluate([])).toMatchObject({ total: 0, soft: false, bust: false });
  });

  it('soft totals', () => {
    expect(evaluate(cards('AS 6H'))).toMatchObject({ total: 17, soft: true });
    expect(evaluate(cards('AS 6H 10D'))).toMatchObject({ total: 17, soft: false });
    expect(evaluate(cards('AS 9H AD'))).toMatchObject({ total: 21, soft: true, blackjack: false });
  });

  it('multiple aces count at most one as 11', () => {
    expect(evaluate(cards('AS AH'))).toMatchObject({ total: 12, soft: true });
    expect(evaluate(cards('AS AH AD'))).toMatchObject({ total: 13, soft: true });
    expect(evaluate(cards('AS AH AD AC'))).toMatchObject({ total: 14, soft: true });
    expect(evaluate(cards('AS AH AD AC 7S'))).toMatchObject({ total: 21, soft: true });
    expect(evaluate(cards('AS AH AD AC 8S'))).toMatchObject({ total: 12, soft: false });
    expect(evaluate(cards('AS AH KD'))).toMatchObject({ total: 12, soft: false });
  });

  it('blackjack is exactly two cards totalling 21', () => {
    expect(evaluate(cards('AS KH')).blackjack).toBe(true);
    expect(evaluate(cards('10S AH')).blackjack).toBe(true);
    expect(evaluate(cards('7S 7H 7D')).blackjack).toBe(false);
  });

  it('splits by rank only', () => {
    expect(canSplitPair(cards('8S 8H'))).toBe(true);
    expect(canSplitPair(cards('KS KH'))).toBe(true);
    expect(canSplitPair(cards('AS AD'))).toBe(true);
    expect(canSplitPair(cards('KS QH'))).toBe(false);
    expect(canSplitPair(cards('10S JH'))).toBe(false);
    expect(canSplitPair(cards('8S 8H 8D'))).toBe(false);
  });

  it('isHardTotal', () => {
    expect(isHardTotal(cards('10S 6H'), 16)).toBe(true);
    expect(isHardTotal(cards('AS 5H'), 16)).toBe(false);
  });
});
