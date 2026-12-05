// One round of blackjack as a pure state machine. Money is not tracked here: every step reports
// the `cost` the player must stake (deal, double, split, insurance) and settlement writes
// `returned` per hand / insurance; game.ts debits and credits the bankroll.
//
// Flow: deal p, d(up), p, d(hole) -> [insurance] -> peek -> player turn -> dealer -> settled.
//   - Upcard A: insurance (even money when the player has a natural) is offered if enabled and
//     affordable, then the dealer peeks. Upcard 10-value: silent peek.
//   - Dealer blackjack settles at once; a player natural settles at once (3:2, no dealer draw).
//   - Split hands get their second card when they become active. Split aces get one card and
//     stand (unless hitSplitAces). A hand reaching 21 stands; a bust moves on.
//   - When every hand is bust or surrendered the dealer reveals but does not draw.
import { isAce, isTenValue, type Card } from './cards';
import { canSplitPair, evaluate } from './hand';
import { insuranceReturn, insuranceStake, settleHand, type Outcome } from './payout';
import type { Rng } from './rng';
import type { RulesConfig } from './rules';
import { draw, type ShoeState } from './shoe';

export type { Outcome } from './payout';

export type Action = 'hit' | 'stand' | 'double' | 'split' | 'surrender';
export const ACTIONS: readonly Action[] = ['hit', 'stand', 'double', 'split', 'surrender'];

export interface HandState {
  cards: Card[];
  /** Current stake on the hand (doubled after a double). */
  bet: number;
  doubled: boolean;
  fromSplit: boolean;
  /** Hand created by splitting aces. */
  splitAces: boolean;
  /** Finished: stood, doubled, reached 21, bust or surrendered. */
  stood: boolean;
  surrendered: boolean;
  outcome?: Outcome;
  returned?: number;
  /** Player actions taken on this hand. */
  actions: number;
}

export interface InsuranceState {
  offered: boolean;
  decided: boolean;
  taken: boolean;
  bet: number;
  returned?: number;
}

export type RoundPhase = 'insurance' | 'player' | 'settled';

export interface RoundState {
  phase: RoundPhase;
  /** dealer[0] = upcard, dealer[1] = hole card, then the draws. */
  dealer: Card[];
  hands: HandState[];
  active: number;
  insurance: InsuranceState;
  dealerBlackjack: boolean;
  /** Index in dealer[] where post-reveal draws begin (always 2). */
  dealerDrawStart: number;
  rulesSnapshot: RulesConfig;
}

export interface RoundStep {
  round: RoundState;
  shoe: ShoeState;
  /** Caps the player staked in this step. */
  cost: number;
  /** The shoe ran out and was rebuilt mid-round. */
  reshuffled: boolean;
}

export type RoundResult = RoundStep | { error: string };

export function newHand(cards: Card[], bet: number, fromSplit = false, splitAces = false): HandState {
  return { cards, bet, doubled: false, fromSplit, splitAces, stood: false, surrendered: false, actions: 0 };
}

export function cloneRound(r: RoundState): RoundState {
  return {
    ...r,
    dealer: [...r.dealer],
    hands: r.hands.map((h) => ({ ...h, cards: [...h.cards] })),
    insurance: { ...r.insurance },
    rulesSnapshot: { ...r.rulesSnapshot },
  };
}

export function tableCards(r: RoundState): Card[] {
  const out = [...r.dealer];
  for (const h of r.hands) out.push(...h.cards);
  return out;
}

/** Two-card 21 on an unsplit hand. */
export function isNatural(hand: HandState): boolean {
  return !hand.fromSplit && hand.cards.length === 2 && evaluate(hand.cards).total === 21;
}

export function isHandDone(hand: HandState): boolean {
  return hand.stood || hand.surrendered || evaluate(hand.cards).bust;
}

/** Dealer draws below 17, and on soft 17 under H17. */
export function dealerShouldDraw(cards: readonly Card[], hitSoft17: boolean): boolean {
  const v = evaluate(cards);
  return v.total < 17 || (v.total === 17 && v.soft && hitSoft17);
}

class Ctx {
  reshuffled = false;
  private table: Card[];

  constructor(
    public shoe: ShoeState,
    private readonly rng: Rng,
    private readonly decks: number,
    table: Card[],
  ) {
    this.table = table;
  }

  draw(): Card {
    const res = draw(this.shoe, { rng: this.rng, decks: this.decks, onTable: this.table });
    this.shoe = res.shoe;
    if (res.reshuffled) this.reshuffled = true;
    this.table.push(res.card);
    return res.card;
  }
}

function settle(r: RoundState, ctx: Ctx | null): void {
  const rules = r.rulesSnapshot;
  const needsDealer =
    !r.dealerBlackjack && r.hands.some((h) => !h.surrendered && !evaluate(h.cards).bust && !isNatural(h));
  if (needsDealer && ctx) {
    while (dealerShouldDraw(r.dealer, rules.hitSoft17)) r.dealer.push(ctx.draw());
  }
  const dv = evaluate(r.dealer);
  const dealer = { total: dv.total, bust: dv.bust, blackjack: r.dealerBlackjack };
  for (const h of r.hands) {
    const res = settleHand(h, isNatural(h), dealer, rules.blackjackPayout);
    h.outcome = res.outcome;
    h.returned = res.returned;
    h.stood = true;
  }
  if (r.insurance.offered) r.insurance.returned = r.insurance.taken ? insuranceReturn(r.insurance.bet, r.dealerBlackjack) : 0;
  r.active = Math.min(r.active, r.hands.length - 1);
  r.phase = 'settled';
}

/** Dealer peek after the insurance decision (or straight after the deal). */
function peek(r: RoundState, ctx: Ctx | null): void {
  r.dealerBlackjack = evaluate(r.dealer.slice(0, 2)).blackjack;
  if (r.dealerBlackjack || isNatural(r.hands[0])) {
    settle(r, ctx);
    return;
  }
  r.phase = 'player';
}

/** Deals pending second cards, auto-stands 21s and split aces, moves to the next hand / dealer. */
function advance(r: RoundState, ctx: Ctx): void {
  const rules = r.rulesSnapshot;
  while (r.phase === 'player') {
    const hand = r.hands[r.active];
    if (!isHandDone(hand)) {
      if (hand.cards.length === 1) {
        hand.cards.push(ctx.draw());
        if (hand.splitAces && !rules.hitSplitAces) {
          const canResplit = rules.resplitAces && canSplitPair(hand.cards) && r.hands.length < rules.maxHands;
          if (!canResplit) hand.stood = true;
        }
      }
      const v = evaluate(hand.cards);
      if (v.total >= 21) hand.stood = true;
      if (!isHandDone(hand)) return;
    }
    if (r.active + 1 < r.hands.length) {
      r.active += 1;
    } else {
      settle(r, ctx);
    }
  }
}

/**
 * Deals a new round. `available` is the player's caps after the bet was debited (it decides
 * whether insurance can be offered). The returned cost is the bet.
 */
export function dealRound(bet: number, rules: RulesConfig, shoe: ShoeState, rng: Rng, available: number): RoundStep {
  const ctx = new Ctx(shoe, rng, rules.decks, []);
  const p1 = ctx.draw();
  const up = ctx.draw();
  const p2 = ctx.draw();
  const hole = ctx.draw();
  const r: RoundState = {
    phase: 'player',
    dealer: [up, hole],
    hands: [newHand([p1, p2], bet)],
    active: 0,
    insurance: { offered: false, decided: false, taken: false, bet: 0 },
    dealerBlackjack: false,
    dealerDrawStart: 2,
    rulesSnapshot: { ...rules },
  };
  if (isAce(up)) {
    const stake = insuranceStake(bet);
    if (rules.insurance && stake > 0 && available >= stake) {
      r.phase = 'insurance';
      r.insurance.offered = true;
    } else {
      peek(r, ctx);
    }
  } else if (isTenValue(up)) {
    peek(r, ctx);
  } else if (isNatural(r.hands[0])) {
    settle(r, ctx);
  }
  return { round: r, shoe: ctx.shoe, cost: bet, reshuffled: ctx.reshuffled };
}

/** Takes or declines insurance (even money when the player holds a natural), then peeks. */
export function decideInsurance(round: RoundState, take: boolean, shoe: ShoeState, rng: Rng, available: number): RoundResult {
  if (round.phase !== 'insurance') return { error: 'not-insurance-phase' };
  const stake = insuranceStake(round.hands[0].bet);
  if (take && available < stake) return { error: 'insufficient-caps' };
  const r = cloneRound(round);
  r.insurance.decided = true;
  r.insurance.taken = take;
  r.insurance.bet = take ? stake : 0;
  const ctx = new Ctx(shoe, rng, r.rulesSnapshot.decks, tableCards(r));
  peek(r, ctx);
  return { round: r, shoe: ctx.shoe, cost: take ? stake : 0, reshuffled: ctx.reshuffled };
}

/** Legal actions for the active hand; `available` = the player's caps (stakes already debited). */
export function legalActions(round: RoundState, available: number): Action[] {
  if (round.phase !== 'player') return [];
  const hand = round.hands[round.active];
  if (!hand || isHandDone(hand)) return [];
  const rules = round.rulesSnapshot;
  const lockedAces = hand.splitAces && !rules.hitSplitAces;
  const out: Action[] = [];
  if (!lockedAces) out.push('hit');
  out.push('stand');
  if (!lockedAces && hand.cards.length === 2 && available >= hand.bet && (!hand.fromSplit || rules.das)) out.push('double');
  if (
    canSplitPair(hand.cards) &&
    round.hands.length < rules.maxHands &&
    available >= hand.bet &&
    (!isAce(hand.cards[0]) || !hand.splitAces || rules.resplitAces)
  ) {
    out.push('split');
  }
  if (rules.lateSurrender && round.hands.length === 1 && !hand.fromSplit && hand.actions === 0 && hand.cards.length === 2) {
    out.push('surrender');
  }
  return out;
}

export function applyAction(round: RoundState, action: Action, shoe: ShoeState, rng: Rng, available: number): RoundResult {
  if (round.phase !== 'player') return { error: 'not-player-turn' };
  if (!legalActions(round, available).includes(action)) return { error: 'illegal-action' };
  const r = cloneRound(round);
  const ctx = new Ctx(shoe, rng, r.rulesSnapshot.decks, tableCards(r));
  const hand = r.hands[r.active];
  hand.actions += 1;
  let cost = 0;
  switch (action) {
    case 'hit':
      hand.cards.push(ctx.draw());
      if (evaluate(hand.cards).total >= 21) hand.stood = true;
      break;
    case 'stand':
      hand.stood = true;
      break;
    case 'double':
      cost = hand.bet;
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(ctx.draw());
      hand.stood = true;
      break;
    case 'split': {
      cost = hand.bet;
      const [a, b] = hand.cards;
      const aces = isAce(a);
      r.hands.splice(r.active, 1, newHand([a], hand.bet, true, aces), newHand([b], hand.bet, true, aces));
      break;
    }
    case 'surrender':
      hand.surrendered = true;
      hand.stood = true;
      break;
  }
  advance(r, ctx);
  return { round: r, shoe: ctx.shoe, cost, reshuffled: ctx.reshuffled };
}

/** Sum of everything settlement hands back (hands + insurance). 0 before settlement. */
export function roundReturns(round: RoundState): number {
  let sum = round.insurance.returned ?? 0;
  for (const h of round.hands) sum += h.returned ?? 0;
  return sum;
}

/** Sum of every stake on the table (hand bets incl. doubles/splits + insurance). */
export function roundStakes(round: RoundState): number {
  let sum = round.insurance.bet;
  for (const h of round.hands) sum += h.bet;
  return sum;
}
