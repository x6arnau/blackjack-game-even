import { createShoe, needsShuffle, type ShoeState } from './shoe';
import { affordable, CUT, DECKS, START } from './rules';
import { legalActions, play, profit, type Action, type Round } from './round';
import type { Rng } from './rng';

export const initialStats = {
  hands: 0,
  wins: 0,
  losses: 0,
  pushes: 0,
  blackjacks: 0,
  streak: 0,
  bestStreak: 0,
  biggestWin: 0,
  peak: START,
  refills: 0,
};
export interface Game {
  balance: number;
  bet: number;
  shoe: ShoeState;
  round: Round | null;
  stats: typeof initialStats;
}
export type Move = Action | 'deal' | 'refill' | 'reveal' | number;

export function newGame(rng: Rng, balance = START): Game {
  return { balance, bet: 10, round: null, stats: { ...initialStats }, shoe: createShoe(DECKS, CUT, rng) };
}

export function moves(g: Game): Move[] {
  if (g.round && g.round.phase !== 'settled') return legalActions(g.round, g.balance);
  const bets = affordable(g.balance);
  return bets.length ? [...bets, 'deal'] : ['refill'];
}

export function reduce(g: Game, move: Move, rng: Rng): Game {
  if (move === 'reveal' ? g.round?.phase !== 'dealer' : !moves(g).includes(move)) return g;
  if (typeof move === 'number') return move === g.bet ? g : { ...g, bet: move };
  const stats = { ...g.stats };
  if (move === 'refill') {
    stats.refills++;
    const balance = g.balance + START;
    stats.peak = Math.max(balance, stats.peak);
    return { ...g, balance, bet: 10, round: null, stats };
  }
  const deck = move === 'deal' && needsShuffle(g.shoe) ? createShoe(DECKS, CUT, rng) : g.shoe;
  const { round, shoe, cost, credit } = play(deck, rng, g.bet, g.round, move);
  const balance = g.balance - cost + credit;
  let bet = g.bet;
  if (round.phase === 'settled') {
    for (const h of round.hands) {
      stats.hands++;
      if (h.outcome === 'push') stats.pushes++;
      else if (h.outcome === 'loss') stats.losses++;
      else stats.wins++;
      if (h.outcome === 'blackjack') stats.blackjacks++;
    }
    const net = profit(round);
    if (net > 0) stats.streak++;
    else if (net < 0) stats.streak = 0;
    stats.bestStreak = Math.max(stats.streak, stats.bestStreak);
    stats.peak = Math.max(stats.peak, balance);
    stats.biggestWin = Math.max(stats.biggestWin, net);
    if (balance < bet) bet = affordable(balance).at(-1) ?? 10;
  }
  return { balance, bet, round, stats, shoe };
}
