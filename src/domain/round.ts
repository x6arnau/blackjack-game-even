import { isAce, type Card } from './cards';
import { canSplitPair, evaluate } from './hand';
import { draw, type ShoeState } from './shoe';
import { DECKS } from './rules';
import type { Rng } from './rng';

export type Action = 'hit' | 'stand' | 'double' | 'split';
export type Outcome = 'win' | 'blackjack' | 'loss' | 'push';
export interface Hand {
  cards: Card[];
  stake: number;
  outcome?: Outcome;
}
export interface Round {
  phase: 'player' | 'dealer' | 'settled';
  dealer: Card[];
  hands: Hand[];
  active: number;
}

export function legalActions(round: Round, balance: number): Action[] {
  if (round.phase !== 'player') return [];
  const hand = round.hands[round.active];
  const actions: Action[] = ['hit', 'stand'];
  if (hand.cards.length === 2 && hand.stake <= balance) {
    actions.push('double');
    if (round.hands.length === 1 && canSplitPair(hand.cards)) actions.push('split');
  }
  return actions;
}

// Mutations below only affect the new round and shoe owned by this transaction.
export function play(
  shoe: ShoeState,
  rng: Rng,
  bet: number,
  prev: Round | null,
  move: Action | 'deal' | 'reveal',
) {
  const r: Round =
    prev && move !== 'deal'
      ? { ...prev, dealer: [...prev.dealer], hands: prev.hands.map((h) => ({ ...h, cards: [...h.cards] })) }
      : { phase: 'player', dealer: [], hands: [{ cards: [], stake: bet }], active: 0 };
  function take() {
    const next = draw(shoe, {
      rng,
      decks: DECKS,
      onTable: [...r.dealer, ...r.hands.flatMap((h) => h.cards)],
    });
    shoe = next.shoe;
    return next.card;
  }

  let cost = 0;
  let credit = 0;
  const hand = r.hands[r.active];
  switch (move) {
    case 'deal':
      cost = bet;
      hand.cards.push(take());
      r.dealer.push(take());
      hand.cards.push(take());
      r.dealer.push(take());
      if (evaluate(hand.cards).blackjack || evaluate(r.dealer).blackjack) r.phase = 'dealer';
      break;
    case 'split':
      cost = bet;
      r.hands.push({ cards: [hand.cards.pop()!], stake: bet });
      hand.cards.push(take());
      break;
    case 'hit':
      hand.cards.push(take());
      break;
    case 'double':
      cost = hand.stake;
      hand.stake *= 2;
      hand.cards.push(take());
      break;
    case 'stand':
      break;
    case 'reveal': {
      // Draw at most one card per tick. The two displays never get future results.
      const dealer = evaluate(r.dealer);
      const natural = r.hands.length === 1 && evaluate(hand.cards).blackjack;
      if (!natural && dealer.total < 17 && r.hands.some((h) => !evaluate(h.cards).bust)) {
        r.dealer.push(take());
        break;
      }
      for (const h of r.hands) {
        const player = evaluate(h.cards);
        if (player.bust) h.outcome = 'loss';
        else if (dealer.blackjack) h.outcome = natural ? 'push' : 'loss';
        else if (natural) h.outcome = 'blackjack';
        else if (dealer.bust || player.total > dealer.total) h.outcome = 'win';
        else h.outcome = player.total === dealer.total ? 'push' : 'loss';
        credit += h.stake * { win: 2, blackjack: 2.5, push: 1, loss: 0 }[h.outcome];
      }
      r.phase = 'settled';
      break;
    }
  }

  if (r.phase === 'player') {
    // Split aces get one draw each. A split 21 is never a natural.
    const aces = r.hands.length === 2 && isAce(hand.cards[0]);
    let done = move === 'double' || move === 'stand';
    while (done || aces || evaluate(r.hands[r.active].cards).total >= 21) {
      if (r.active + 1 >= r.hands.length) {
        r.phase = 'dealer';
        break;
      }
      r.active++;
      r.hands[r.active].cards.push(take());
      done = false;
    }
  }
  return { round: r, shoe, cost, credit };
}

export function profit(round: Round): number {
  return round.hands.reduce(
    (n, h) => n + h.stake * (h.outcome ? { win: 1, loss: -1, push: 0, blackjack: 1.5 }[h.outcome] : 0),
    0,
  );
}
