// Shared helpers for domain tests: stack exact cards and drive the reducer.
import { expect } from 'vitest';
import { parseCard, parseCards, type Card } from '../../../src/domain/cards';
import { newGame, reduce, stackNextDeal, type GameEffect, type GameEvent, type GameState } from '../../../src/domain/game';
import { seededRng, type Rng } from '../../../src/domain/rng';
import { DEFAULT_RULES, validateRules, type RulesConfig } from '../../../src/domain/rules';
import type { Outcome } from '../../../src/domain/payout';
import type { HandSummary, RoundSummary } from '../../../src/domain/summary';

export function card(text: string): Card {
  const c = parseCard(text);
  if (c === null) throw new Error(`bad card ${text}`);
  return c;
}

export function cards(text: string): Card[] {
  const c = parseCards(text);
  if (c === null) throw new Error(`bad cards ${text}`);
  return c;
}

export interface SetupOptions {
  caps?: number;
  bet?: number;
  rules?: Partial<RulesConfig>;
  seed?: number;
}

export interface Table {
  state: GameState;
  rng: Rng;
  effects: GameEffect[];
}

/** A fresh game whose next deal uses `stack` (p1, dealer up, p2, dealer hole, then draws). */
export function setup(stack: string, opts: SetupOptions = {}): Table {
  const rng = seededRng(opts.seed ?? 7);
  const rules = validateRules({ ...DEFAULT_RULES, ...opts.rules });
  let state = newGame(rules, rng);
  state = { ...state, caps: opts.caps ?? 1000, bet: opts.bet ?? 100 };
  state = stackNextDeal(state, cards(stack), rng);
  return { state, rng, effects: [] };
}

/** Applies events, failing the test on any error. */
export function play(t: Table, ...events: GameEvent[]): Table {
  let { state } = t;
  const effects = [...t.effects];
  for (const ev of events) {
    const res = reduce(state, ev, t.rng);
    expect(res.error, `event ${JSON.stringify(ev)}`).toBeUndefined();
    state = res.state;
    effects.push(...res.effects);
  }
  return { state, rng: t.rng, effects };
}

export const DEAL: GameEvent = { type: 'deal' };
export const HIT: GameEvent = { type: 'action', action: 'hit' };
export const STAND: GameEvent = { type: 'action', action: 'stand' };
export const DOUBLE: GameEvent = { type: 'action', action: 'double' };
export const SPLIT: GameEvent = { type: 'action', action: 'split' };
export const SURRENDER: GameEvent = { type: 'action', action: 'surrender' };
export const INS_YES: GameEvent = { type: 'insurance', take: true };
export const INS_NO: GameEvent = { type: 'insurance', take: false };

export function summaryOf(t: Table) {
  const eff = t.effects.filter((e) => e.type === 'roundSettled');
  const last = eff[eff.length - 1];
  if (!last || last.type !== 'roundSettled') throw new Error('round not settled');
  return last.summary;
}

// Hand-built summaries for stats / progression / quip tests.
export function hand(outcome: Outcome, extra: Partial<HandSummary> = {}): HandSummary {
  return {
    outcome,
    bet: 100,
    returned: 0,
    cards: [],
    total: 20,
    doubled: false,
    fromSplit: false,
    natural: outcome === 'blackjack',
    doubledOnHard11: false,
    hitOnHard16: false,
    ...extra,
  };
}

export function summary(net: number, hands: HandSummary[], extra: Partial<RoundSummary> = {}): RoundSummary {
  return {
    baseBet: 100,
    totalBet: 100,
    totalReturned: 100 + net,
    net,
    hands,
    outcomes: hands.map((h) => h.outcome),
    dealerCards: [],
    dealerTotal: 18,
    dealerBust: false,
    dealerBlackjack: false,
    playerBlackjack: hands.some((h) => h.outcome === 'blackjack'),
    insuranceTaken: false,
    insuranceBet: 0,
    insurancePaid: false,
    split: hands.length > 1,
    dealerDrawCount: 0,
    capsAfter: 1000,
    maxBet: 500,
    ...extra,
  };
}
