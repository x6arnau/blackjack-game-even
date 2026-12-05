// Property run: thousands of seeded rounds with random legal decisions.
import { describe, expect, it } from 'vitest';
import { newGame, reduce, type GameEvent, type GameState, type ReduceOptions } from '../../../src/domain/game';
import { evaluate } from '../../../src/domain/hand';
import { returnFor } from '../../../src/domain/payout';
import { legalActions } from '../../../src/domain/round';
import { seededRng, type Rng } from '../../../src/domain/rng';
import { DEFAULT_RULES, validateRules, type RulesConfig } from '../../../src/domain/rules';
import type { RoundSummary } from '../../../src/domain/summary';

interface RunResult {
  caps: number[];
  final: GameState;
  summaries: number;
  refills: number;
}

function runRounds(rounds: number, seed: number, rules: RulesConfig, opts: ReduceOptions, check: boolean): RunResult {
  const gameRng: Rng = seededRng(seed);
  const choice: Rng = seededRng(seed * 31 + 7);
  let state = newGame(rules, gameRng);
  const capsTrace: number[] = [];
  let summaries = 0;
  let refills = 0;

  const step = (ev: GameEvent) => {
    const before = state;
    const res = reduce(state, ev, gameRng, opts);
    if (check) {
      expect(res.error, JSON.stringify(ev)).toBeUndefined();
      expect(res.state.caps).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(res.state.caps)).toBe(true);
    }
    state = res.state;
    for (const e of res.effects) {
      if (e.type === 'roundSettled') {
        summaries++;
        if (check) checkSummary(e.summary, state.rules);
      }
    }
    return { before, res };
  };

  for (let i = 0; i < rounds; i++) {
    if (state.round?.phase === 'settled') step({ type: 'clearRound' });
    if (state.caps < state.rules.minBet) {
      step({ type: 'refill' });
      refills++;
    }
    for (let k = choice.int(4); k > 0; k--) step({ type: 'stepBet', dir: choice.int(2) === 0 ? 1 : -1 });
    const capsStart = state.caps;
    const { res: dealRes } = step({ type: 'deal' });
    const settled: RoundSummary[] = [];
    const collect = (effects: typeof dealRes.effects) => {
      for (const e of effects) if (e.type === 'roundSettled') settled.push(e.summary);
    };
    collect(dealRes.effects);
    let guard = 0;
    while (state.round && state.round.phase !== 'settled') {
      if (++guard > 100) throw new Error('round did not end');
      if (state.round.phase === 'insurance') {
        collect(step({ type: 'insurance', take: choice.int(2) === 0 }).res.effects);
      } else {
        const legal = legalActions(state.round, state.caps);
        if (check) {
          expect(legal).toContain('stand');
          expect(legal.length).toBeGreaterThan(0);
        }
        collect(step({ type: 'action', action: legal[choice.int(legal.length)] }).res.effects);
      }
    }
    if (check) {
      expect(settled).toHaveLength(1);
      // Money conservation: bankroll change == returns - stakes.
      expect(state.caps - capsStart).toBe(settled[0].net);
      expect(settled[0].net).toBe(settled[0].totalReturned - settled[0].totalBet);
      expect(settled[0].capsAfter).toBe(state.caps);
    }
    capsTrace.push(state.caps);
  }
  return { caps: capsTrace, final: state, summaries, refills };
}

function checkSummary(s: RoundSummary, rules: RulesConfig): void {
  let returned = s.insurancePaid ? s.insuranceBet * 3 : 0;
  let stakes = s.insuranceBet;
  const dealerNeeded = !s.dealerBlackjack && s.hands.some((h) => h.outcome !== 'bust' && h.outcome !== 'surrender' && !h.natural);
  if (!dealerNeeded) expect(s.dealerDrawCount).toBe(0);
  else expect(s.dealerTotal).toBeGreaterThanOrEqual(17);
  expect(s.dealerBust).toBe(s.dealerTotal > 21);
  for (const h of s.hands) {
    stakes += h.bet;
    returned += h.returned;
    expect(h.returned).toBe(returnFor(h.outcome, h.bet, rules.blackjackPayout));
    expect(h.bet === s.baseBet || h.bet === s.baseBet * 2).toBe(true);
    expect(h.doubled).toBe(h.bet === s.baseBet * 2);
    const v = evaluate(h.cards);
    if (h.outcome === 'bust') expect(v.bust).toBe(true);
    if (v.bust) expect(h.outcome).toBe('bust');
    if (h.outcome === 'blackjack') {
      expect(h.natural).toBe(true);
      expect(h.fromSplit).toBe(false);
      expect(s.dealerBlackjack).toBe(false);
    }
    if (h.fromSplit) expect(h.outcome).not.toBe('blackjack');
    if (h.outcome === 'win' && !s.dealerBust) expect(v.total).toBeGreaterThan(s.dealerTotal);
    if (h.outcome === 'lose' && !s.dealerBlackjack) expect(v.total).toBeLessThan(s.dealerTotal);
    if (h.outcome === 'push' && !h.natural) expect(v.total).toBe(s.dealerTotal);
    if (h.doubled) expect(h.cards).toHaveLength(3);
    if (h.outcome === 'surrender') expect(s.hands).toHaveLength(1);
  }
  expect(s.hands.length).toBeLessThanOrEqual(rules.maxHands);
  expect(stakes).toBe(s.totalBet);
  expect(returned).toBe(s.totalReturned);
  // No card appears on the table more often than the shoe holds it.
  const table = [...s.dealerCards, ...s.hands.flatMap((h) => h.cards)];
  const counts = new Map<number, number>();
  for (const c of table) counts.set(c, (counts.get(c) ?? 0) + 1);
  for (const n of counts.values()) expect(n).toBeLessThanOrEqual(rules.decks);
}

describe('property: seeded random play', () => {
  it('10,000 rounds: caps never negative, money conserved, outcomes consistent', () => {
    const r = runRounds(10_000, 2026, DEFAULT_RULES, {}, true);
    expect(r.summaries).toBe(10_000);
    expect(r.final.stats.roundsPlayed).toBe(10_000);
    expect(r.final.stats.refills).toBe(r.refills);
  }, 120_000);

  it('alternate rules and a tiny shoe (mid-round exhaustion) stay consistent', () => {
    const rules = validateRules({ decks: 1, penetration: 0.9, hitSoft17: true, das: false, resplitAces: true, hitSplitAces: true, lateSurrender: false, blackjackPayout: 1.2 });
    const r = runRounds(3_000, 77, rules, {}, true);
    expect(r.summaries).toBe(3_000);
  }, 120_000);

  it('progression is cosmetic: identical caps with it on and off', () => {
    const on = runRounds(10_000, 4242, DEFAULT_RULES, { progression: true }, false);
    const off = runRounds(10_000, 4242, DEFAULT_RULES, { progression: false }, false);
    expect(on.caps).toEqual(off.caps);
    expect(on.final.stats).toEqual(off.final.stats);
    expect(on.final.shoe).toEqual(off.final.shoe);
    expect(on.final.progression.xp).toBeGreaterThan(0);
    expect(on.final.progression.perks.length).toBeGreaterThan(0);
    expect(off.final.progression).toEqual({ xp: 0, level: 1, perks: [] });
  }, 120_000);
});
