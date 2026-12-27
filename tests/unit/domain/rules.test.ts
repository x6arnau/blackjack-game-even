import { it, expect } from 'vitest';
import { affordable, BETS, DECKS, START } from '../../../src/domain/rules';
it('offers the six fixed amounts and a six-deck game', () => {
  expect(BETS).toEqual([10, 20, 50, 100, 200, 500]);
  expect(DECKS).toBe(6);
  expect(START).toBe(1000);
  expect(affordable(9)).toEqual([]);
  expect(affordable(50)).toEqual([10, 20, 50]);
});
