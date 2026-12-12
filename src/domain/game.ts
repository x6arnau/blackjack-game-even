// The whole game as one reducer: reduce(state, event, rng) -> { state, effects, error? }.
// Illegal events return the unchanged state and an error; reduce never throws.
// Money: every stake is debited when placed (deal, double, split, insurance) and settlement
// credits the returns, so caps never go negative and caps change == returns - stakes.
// Progression (XP, levels, perks) and quips are cosmetic: they never touch money or the card
// stream (quips consume a fixed number of RNG calls per event).
import type { Card } from './cards';
import { applyProgression, newProgression, xpForRound, type PerkId, type Progression } from './progression';
import { categoryForRound, pickQuip, type QuipCategory } from './quips';
import { seededRng, type Rng } from './rng';
import { applyAction, dealRound, decideInsurance, type Action, type RoundState, type RoundStep } from './round';
import { clampBetToCaps, DEFAULT_RULES, isValidBet, rulesEqual, stepBet, validateRules, type RulesConfig } from './rules';
import { createShoe, needsShuffle, shoeMatches, stackShoe, type ShoeState } from './shoe';
import { applyRefill, applyRound, emptyStats, type Stats } from './stats';
import { summarizeRound, type RoundSummary } from './summary';

export const GAME_STATE_VERSION = 1;

export interface LastQuip {
  category: QuipCategory;
  index: number;
}

export interface GameState {
  v: 1;
  caps: number;
  bet: number;
  stats: Stats;
  progression: Progression;
  shoe: ShoeState;
  round: RoundState | null;
  rules: RulesConfig;
  /** Rules chosen during a round; applied at the next deal. */
  pendingRules: RulesConfig | null;
  lastQuip?: LastQuip;
}

export type GameEvent =
  | { type: 'setBet'; bet: number }
  | { type: 'stepBet'; dir: 1 | -1 }
  | { type: 'deal' }
  | { type: 'insurance'; take: boolean }
  | { type: 'action'; action: Action }
  | { type: 'refill' }
  | { type: 'resetBankroll' }
  | { type: 'resetStats' }
  | { type: 'setRules'; rules: Partial<RulesConfig> }
  | { type: 'clearRound' };

export type GameEffect =
  | { type: 'shuffled' }
  | { type: 'roundSettled'; summary: RoundSummary }
  | { type: 'xp'; amount: number }
  | { type: 'levelUp'; level: number }
  | { type: 'perkUnlocked'; perk: PerkId }
  | { type: 'broke' }
  | { type: 'quip'; category: QuipCategory; index: number };

export interface ReduceResult {
  state: GameState;
  effects: GameEffect[];
  error?: string;
}

export interface ReduceOptions {
  /** Evaluate XP / levels / perks (default true). Off only in tests proving perks are cosmetic. */
  progression?: boolean;
}

export function newGame(rules: RulesConfig = DEFAULT_RULES, rng: Rng): GameState {
  const r = validateRules(rules);
  return {
    v: 1,
    caps: r.startCaps,
    bet: clampBetToCaps(r.minBet, r.startCaps, r),
    stats: emptyStats(r.startCaps),
    progression: newProgression(),
    shoe: createShoe(r.decks, r.penetration, rng),
    round: null,
    rules: r,
    pendingRules: null,
  };
}

/** A round is in progress (dealt and not settled). */
export function isRoundActive(state: GameState): boolean {
  return state.round !== null && state.round.phase !== 'settled';
}

/** The rules the next round will use. */
export function effectiveRules(state: GameState): RulesConfig {
  return state.pendingRules ?? state.rules;
}

export function isBroke(state: GameState): boolean {
  return !isRoundActive(state) && state.caps < effectiveRules(state).minBet;
}

function fail(state: GameState, error: string, effects: GameEffect[] = []): ReduceResult {
  return { state, effects, error };
}

function quip(state: GameState, category: QuipCategory, rng: Rng, effects: GameEffect[]): GameState {
  const last = state.lastQuip && state.lastQuip.category === category ? state.lastQuip.index : undefined;
  const index = pickQuip(category, rng, last);
  effects.push({ type: 'quip', category, index });
  return { ...state, lastQuip: { category, index } };
}

/** Applies a round step: debit its cost, store round + shoe, settle when the round is over. */
function afterStep(state: GameState, step: RoundStep, rng: Rng, opts: ReduceOptions, effects: GameEffect[], dealQuip: boolean): GameState {
  if (step.reshuffled) effects.push({ type: 'shuffled' });
  let next: GameState = { ...state, caps: state.caps - step.cost, round: step.round, shoe: step.shoe };
  if (step.round.phase !== 'settled') {
    if (dealQuip) next = quip(next, 'deal', rng, effects);
    return next;
  }
  // Settlement.
  let returned = 0;
  for (const h of step.round.hands) returned += h.returned ?? 0;
  returned += step.round.insurance.returned ?? 0;
  next = { ...next, caps: next.caps + returned };
  const summary = summarizeRound(step.round, next.caps);
  effects.push({ type: 'roundSettled', summary });
  const before = next.stats;
  const after = applyRound(before, summary);
  next = { ...next, stats: after };
  let leveled = false;
  if (opts.progression !== false) {
    const gain = xpForRound(summary);
    const upd = applyProgression(next.progression, gain, { before, after, summary, rules: step.round.rulesSnapshot });
    next = { ...next, progression: upd.progression };
    effects.push({ type: 'xp', amount: gain });
    for (const level of upd.levelsGained) effects.push({ type: 'levelUp', level });
    for (const perk of upd.newPerks) effects.push({ type: 'perkUnlocked', perk });
    leveled = upd.levelsGained.length > 0;
  }
  const broke = next.caps < effectiveRules(next).minBet;
  next = quip(next, broke ? 'broke' : leveled ? 'levelUp' : categoryForRound(summary), rng, effects);
  if (broke) effects.push({ type: 'broke' });
  return next;
}

function deal(state: GameState, rng: Rng, opts: ReduceOptions): ReduceResult {
  if (isRoundActive(state)) return fail(state, 'round-in-progress');
  const rules = effectiveRules(state);
  if (state.caps < rules.minBet) return fail(state, 'broke', [{ type: 'broke' }]);
  const effects: GameEffect[] = [];
  let shoe = state.shoe;
  if (needsShuffle(shoe) || !shoeMatches(shoe, rules.decks)) {
    shoe = createShoe(rules.decks, rules.penetration, rng);
    effects.push({ type: 'shuffled' });
  }
  const bet = clampBetToCaps(state.bet, state.caps, rules);
  const base: GameState = { ...state, rules, pendingRules: null, bet, shoe, round: null };
  const step = dealRound(bet, rules, shoe, rng, state.caps - bet);
  return { state: afterStep(base, step, rng, opts, effects, true), effects };
}

export function reduce(state: GameState, event: GameEvent, rng: Rng, opts: ReduceOptions = {}): ReduceResult {
  try {
    return reduceInner(state, event, rng, opts);
  } catch (e) {
    return fail(state, `internal-error${e instanceof Error ? `: ${e.message}` : ''}`);
  }
}

function reduceInner(state: GameState, event: GameEvent, rng: Rng, opts: ReduceOptions): ReduceResult {
  switch (event.type) {
    case 'setBet': {
      if (isRoundActive(state)) return fail(state, 'round-in-progress');
      const rules = effectiveRules(state);
      if (!isValidBet(event.bet, rules)) return fail(state, 'invalid-bet');
      if (event.bet > state.caps) return fail(state, 'insufficient-caps');
      if (event.bet === state.bet) return { state, effects: [] };
      return { state: { ...state, bet: event.bet }, effects: [] };
    }
    case 'stepBet': {
      if (isRoundActive(state)) return fail(state, 'round-in-progress');
      if (event.dir !== 1 && event.dir !== -1) return fail(state, 'invalid-direction');
      const bet = stepBet(state.bet, event.dir, state.caps, effectiveRules(state));
      if (bet === state.bet) return { state, effects: [] };
      return { state: { ...state, bet }, effects: [] };
    }
    case 'deal':
      return deal(state, rng, opts);
    case 'insurance': {
      const round = state.round;
      if (!round || round.phase !== 'insurance') return fail(state, 'not-insurance-phase');
      const res = decideInsurance(round, event.take === true, state.shoe, rng, state.caps);
      if ('error' in res) return fail(state, res.error);
      const effects: GameEffect[] = [];
      return { state: afterStep(state, res, rng, opts, effects, false), effects };
    }
    case 'action': {
      const round = state.round;
      if (!round || round.phase !== 'player') return fail(state, 'not-player-turn');
      const res = applyAction(round, event.action, state.shoe, rng, state.caps);
      if ('error' in res) return fail(state, res.error);
      const effects: GameEffect[] = [];
      return { state: afterStep(state, res, rng, opts, effects, false), effects };
    }
    case 'refill': {
      if (isRoundActive(state)) return fail(state, 'round-in-progress');
      const rules = effectiveRules(state);
      if (state.caps >= rules.minBet) return fail(state, 'not-broke');
      const caps = state.caps + rules.refillCaps;
      const before = state.stats;
      const after = applyRefill(before, caps);
      let next: GameState = { ...state, caps, stats: after, bet: clampBetToCaps(state.bet, caps, rules) };
      const effects: GameEffect[] = [];
      if (opts.progression !== false) {
        const upd = applyProgression(next.progression, 0, { before, after, summary: null, rules });
        next = { ...next, progression: upd.progression };
        for (const perk of upd.newPerks) effects.push({ type: 'perkUnlocked', perk });
      }
      return { state: next, effects };
    }
    case 'resetBankroll': {
      const rules = effectiveRules(state);
      return {
        state: { ...state, rules, pendingRules: null, round: null, caps: rules.startCaps, bet: clampBetToCaps(state.bet, rules.startCaps, rules) },
        effects: [],
      };
    }
    case 'resetStats':
      return { state: { ...state, stats: emptyStats(state.caps) }, effects: [] };
    case 'setRules': {
      const target = validateRules({ ...effectiveRules(state), ...(event.rules ?? {}) });
      if (isRoundActive(state)) {
        return { state: { ...state, pendingRules: rulesEqual(target, state.rules) ? null : target }, effects: [] };
      }
      // Idle: apply now. A deck / penetration change rebuilds the shoe at the next deal.
      return { state: { ...state, rules: target, pendingRules: null, bet: clampBetToCaps(state.bet, state.caps, target) }, effects: [] };
    }
    case 'clearRound': {
      if (!state.round || state.round.phase !== 'settled') return fail(state, 'no-settled-round');
      return { state: { ...state, round: null }, effects: [] };
    }
    default:
      return fail(state, 'unknown-event');
  }
}

/**
 * Dev/test helper: makes the next deal use `cards` in order (player, dealer up, player, dealer
 * hole, then hits / dealer draws). Rebuilds the shoe first when the next deal would reshuffle it
 * (so the stacked cards are not shuffled away).
 */
export function stackNextDeal(state: GameState, cards: readonly Card[], rng: Rng = seededRng(21)): GameState {
  const rules = effectiveRules(state);
  let shoe = state.shoe;
  if (needsShuffle(shoe) || !shoeMatches(shoe, rules.decks)) {
    shoe = createShoe(rules.decks, rules.penetration, rng);
  }
  return { ...state, shoe: stackShoe(shoe, cards) };
}
