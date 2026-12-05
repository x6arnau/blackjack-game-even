// Settlement amounts. `returned` is what goes back to the player for a hand (stake included):
//   blackjack -> bet + floor(bet * payout)   win -> 2 * bet   push -> bet
//   surrender -> floor(bet / 2)              lose / bust -> 0
// Insurance pays 2:1, so a winning insurance bet returns 3x the insurance stake.
import { evaluate } from './hand';
import type { Card } from './cards';

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface DealerResult {
  total: number;
  bust: boolean;
  blackjack: boolean;
}

export interface HandToSettle {
  cards: readonly Card[];
  bet: number;
  surrendered: boolean;
}

export function returnFor(outcome: Outcome, bet: number, blackjackPayout: number): number {
  switch (outcome) {
    case 'blackjack':
      return bet + blackjackProfit(bet, blackjackPayout);
    case 'win':
      return bet * 2;
    case 'push':
      return bet;
    case 'surrender':
      return Math.floor(bet / 2);
    case 'lose':
    case 'bust':
      return 0;
  }
}

/**
 * Whole-cap profit on a natural: floor(bet * payout), with the float error removed first so a
 * product that should be whole (90 * 1.4 = 125.99999999999999) is not shorted by one cap.
 */
export function blackjackProfit(bet: number, blackjackPayout: number): number {
  return Math.floor(Math.round(bet * blackjackPayout * 1e6) / 1e6);
}

/** Outcome of one hand. `natural` = two-card 21 on an unsplit hand (only that pays 3:2). */
export function settleHand(
  hand: HandToSettle,
  natural: boolean,
  dealer: DealerResult,
  blackjackPayout: number,
): { outcome: Outcome; returned: number } {
  const pick = (outcome: Outcome) => ({ outcome, returned: returnFor(outcome, hand.bet, blackjackPayout) });
  if (hand.surrendered) return pick('surrender');
  const v = evaluate(hand.cards);
  if (v.bust) return pick('bust');
  if (natural) return pick(dealer.blackjack ? 'push' : 'blackjack');
  if (dealer.blackjack) return pick('lose');
  if (dealer.bust) return pick('win');
  if (v.total > dealer.total) return pick('win');
  if (v.total < dealer.total) return pick('lose');
  return pick('push');
}

export function insuranceStake(bet: number): number {
  return Math.floor(bet / 2);
}

export function insuranceReturn(stake: number, dealerBlackjack: boolean): number {
  return dealerBlackjack ? stake * 3 : 0;
}
