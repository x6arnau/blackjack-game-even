import { cardPoints, isAce, rankIndex, type Card } from './cards';

export interface HandValue {
  /** Best total: one ace counts 11 when that does not bust. */
  total: number;
  /** True when an ace is currently counted as 11. */
  soft: boolean;
  /** Two cards totalling 21. Whether it counts as a natural (not after a split) is the caller's call. */
  blackjack: boolean;
  bust: boolean;
}

export function evaluate(cards: readonly Card[]): HandValue {
  let hard = 0;
  let aces = false;
  for (const c of cards) {
    hard += cardPoints(c);
    if (isAce(c)) aces = true;
  }
  const soft = aces && hard + 10 <= 21;
  const total = soft ? hard + 10 : hard;
  return { total, soft, blackjack: cards.length === 2 && total === 21, bust: total > 21 };
}

/** Pair by rank: 8-8 and K-K split, K-Q does not. */
export function canSplitPair(cards: readonly Card[]): boolean {
  return cards.length === 2 && rankIndex(cards[0]) === rankIndex(cards[1]);
}

export function isHardTotal(cards: readonly Card[], total: number): boolean {
  const v = evaluate(cards);
  return !v.soft && v.total === total;
}
