import { describe, expect, it } from 'vitest';
import { blackjackProfit, insuranceReturn, insuranceStake, returnFor } from '../../../src/domain/payout';
import { BET_LADDER } from '../../../src/domain/rules';

describe('payout', () => {
  it('returns per outcome', () => {
    expect(returnFor('blackjack', 100, 1.5)).toBe(250);
    expect(returnFor('win', 100, 1.5)).toBe(200);
    expect(returnFor('push', 100, 1.5)).toBe(100);
    expect(returnFor('surrender', 100, 1.5)).toBe(50);
    expect(returnFor('lose', 100, 1.5)).toBe(0);
    expect(returnFor('bust', 100, 1.5)).toBe(0);
    expect(insuranceStake(100)).toBe(50);
    expect(insuranceReturn(50, true)).toBe(150);
    expect(insuranceReturn(50, false)).toBe(0);
  });

  it('a whole blackjack profit is never shorted by float error', () => {
    // 90 * 1.4 = 125.99999999999999 in floating point.
    expect(returnFor('blackjack', 90, 1.4)).toBe(216);
    for (const bet of [170, 180, 330, 340, 350, 360]) expect(blackjackProfit(bet, 1.4)).toBe((bet * 14) / 10);
    expect(returnFor('blackjack', 100, 1.15)).toBe(215);
  });

  it('exact for every ladder bet at 3:2, 6:5, 7:5 and 2:1, and floors true fractions', () => {
    for (const bet of BET_LADDER) {
      expect(blackjackProfit(bet, 1.5)).toBe((bet * 3) / 2);
      expect(blackjackProfit(bet, 1.2)).toBe((bet * 6) / 5);
      expect(blackjackProfit(bet, 1.4)).toBe(Math.floor((bet * 7) / 5));
      expect(blackjackProfit(bet, 2)).toBe(bet * 2);
    }
    expect(blackjackProfit(10, 1.25)).toBe(12); // 12.5 -> 12
    expect(blackjackProfit(10, 1.33)).toBe(13); // 13.3 -> 13
  });
});
