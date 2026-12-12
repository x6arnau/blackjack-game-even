// What a settled round looks like to stats, progression, quips and the UI.
import type { Card } from './cards';
import { evaluate } from './hand';
import type { Outcome } from './payout';
import { isNatural, roundReturns, roundStakes, type RoundState } from './round';

export interface HandSummary {
  outcome: Outcome;
  bet: number;
  returned: number;
  cards: Card[];
  total: number;
  doubled: boolean;
  fromSplit: boolean;
  /** Natural 21 (paid 3:2 unless the dealer also had one). */
  natural: boolean;
  /** Doubled with the first two cards totalling hard 11. */
  doubledOnHard11: boolean;
  /** The player hit at least once while holding hard 16. */
  hitOnHard16: boolean;
}

export interface RoundSummary {
  /** Initial bet of the round. */
  baseBet: number;
  /** Every stake: hand bets (incl. doubles and splits) + insurance. */
  totalBet: number;
  totalReturned: number;
  /** totalReturned - totalBet. */
  net: number;
  hands: HandSummary[];
  outcomes: Outcome[];
  dealerCards: Card[];
  dealerTotal: number;
  dealerBust: boolean;
  dealerBlackjack: boolean;
  /** Any hand settled as 'blackjack'. */
  playerBlackjack: boolean;
  insuranceTaken: boolean;
  insuranceBet: number;
  insurancePaid: boolean;
  split: boolean;
  /** Cards the dealer drew after revealing the hole card (UI pacing). */
  dealerDrawCount: number;
  /** Bankroll after settlement. */
  capsAfter: number;
  /** Max bet of the rules this round was played with. */
  maxBet: number;
}

function hitOnHard16(cards: readonly Card[], doubled: boolean): boolean {
  // Cards from index 2 on came from hits (the last one from the double when doubled).
  const lastHit = doubled ? cards.length - 2 : cards.length - 1;
  for (let i = 2; i <= lastHit; i++) {
    const v = evaluate(cards.slice(0, i));
    if (!v.soft && v.total === 16) return true;
  }
  return false;
}

export function summarizeRound(round: RoundState, capsAfter: number): RoundSummary {
  const hands: HandSummary[] = round.hands.map((h) => {
    const first2 = evaluate(h.cards.slice(0, 2));
    return {
      outcome: h.outcome ?? 'lose',
      bet: h.bet,
      returned: h.returned ?? 0,
      cards: [...h.cards],
      total: evaluate(h.cards).total,
      doubled: h.doubled,
      fromSplit: h.fromSplit,
      natural: isNatural(h),
      doubledOnHard11: h.doubled && !first2.soft && first2.total === 11,
      hitOnHard16: hitOnHard16(h.cards, h.doubled),
    };
  });
  const dv = evaluate(round.dealer);
  const totalBet = roundStakes(round);
  const totalReturned = roundReturns(round);
  const ins = round.insurance;
  return {
    // Split hands all start at the base bet; only a double changes a hand's stake.
    baseBet: round.hands[0].doubled ? round.hands[0].bet / 2 : round.hands[0].bet,
    totalBet,
    totalReturned,
    net: totalReturned - totalBet,
    hands,
    outcomes: hands.map((h) => h.outcome),
    dealerCards: [...round.dealer],
    dealerTotal: dv.total,
    dealerBust: dv.bust,
    dealerBlackjack: round.dealerBlackjack,
    playerBlackjack: hands.some((h) => h.outcome === 'blackjack'),
    insuranceTaken: ins.taken,
    insuranceBet: ins.bet,
    insurancePaid: (ins.returned ?? 0) > 0,
    split: round.hands.length > 1,
    dealerDrawCount: Math.max(0, round.dealer.length - round.dealerDrawStart),
    capsAfter,
    maxBet: round.rulesSnapshot.maxBet,
  };
}

export function isWinningOutcome(o: Outcome): boolean {
  return o === 'win' || o === 'blackjack';
}
