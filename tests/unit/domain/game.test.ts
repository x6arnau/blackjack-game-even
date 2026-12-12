import { describe, expect, it } from 'vitest';
import { newGame, reduce, stackNextDeal, type GameEvent, type GameState } from '../../../src/domain/game';
import { seededRng } from '../../../src/domain/rng';
import { DEFAULT_RULES } from '../../../src/domain/rules';
import { cutIndex, type ShoeState } from '../../../src/domain/shoe';
import { cards, DEAL, HIT, play, setup, STAND, summaryOf, type Table } from './helpers';

function counts(list: readonly number[]): number[] {
  const c = new Array(52).fill(0);
  for (const x of list) c[x]++;
  return c;
}

describe('newGame', () => {
  it('starts with the configured bankroll and a fresh shoe', () => {
    const g = newGame(DEFAULT_RULES, seededRng(1));
    expect(g.v).toBe(1);
    expect(g.caps).toBe(1000);
    expect(g.bet).toBe(10);
    expect(g.round).toBeNull();
    expect(g.pendingRules).toBeNull();
    expect(g.shoe.cards).toHaveLength(312);
    expect(g.progression).toEqual({ xp: 0, level: 1, perks: [] });
    expect(g.stats.roundsPlayed).toBe(0);
    expect(g.stats.peakCaps).toBe(1000);
  });
});

describe('illegal events are rejected with an unchanged state', () => {
  const base = newGame(DEFAULT_RULES, seededRng(3));
  const rng = seededRng(4);
  const cases: [string, GameState, GameEvent, string][] = [
    ['action without a round', base, { type: 'action', action: 'hit' }, 'not-player-turn'],
    ['insurance without a round', base, { type: 'insurance', take: true }, 'not-insurance-phase'],
    ['clearRound without a round', base, { type: 'clearRound' }, 'no-settled-round'],
    ['odd bet', base, { type: 'setBet', bet: 11 }, 'invalid-bet'],
    ['bet over max', base, { type: 'setBet', bet: 600 }, 'invalid-bet'],
    ['bet under min', base, { type: 'setBet', bet: 4 }, 'invalid-bet'],
    ['bet over caps', { ...base, caps: 40 }, { type: 'setBet', bet: 50 }, 'insufficient-caps'],
    ['refill when not broke', base, { type: 'refill' }, 'not-broke'],
    ['deal when broke', { ...base, caps: 5 }, { type: 'deal' }, 'broke'],
    ['unknown event', base, { type: 'nope' } as unknown as GameEvent, 'unknown-event'],
    ['bad step dir', base, { type: 'stepBet', dir: 2 } as unknown as GameEvent, 'invalid-direction'],
  ];
  for (const [name, state, event, error] of cases) {
    it(name, () => {
      const res = reduce(state, event, rng);
      expect(res.error).toBe(error);
      expect(res.state).toBe(state);
    });
  }

  it('mid-round: deal, bet changes and refill are refused', () => {
    const t = play(setup('10S 9H 6D 8C'), DEAL);
    for (const ev of [DEAL, { type: 'setBet', bet: 20 }, { type: 'stepBet', dir: 1 }, { type: 'refill' }, { type: 'clearRound' }] as GameEvent[]) {
      const res = reduce(t.state, ev, t.rng);
      expect(res.error).toBeDefined();
      expect(res.state).toBe(t.state);
    }
  });

  it('unknown action names are illegal', () => {
    const t = play(setup('10S 9H 6D 8C'), DEAL);
    const res = reduce(t.state, { type: 'action', action: 'fold' } as unknown as GameEvent, t.rng);
    expect(res.error).toBe('illegal-action');
    expect(res.state).toBe(t.state);
  });

  it('deal when broke emits a broke effect', () => {
    const res = reduce({ ...base, caps: 5 }, { type: 'deal' }, rng);
    expect(res.effects).toEqual([{ type: 'broke' }]);
  });
});

describe('betting', () => {
  it('setBet and stepBet between rounds', () => {
    let g = newGame(DEFAULT_RULES, seededRng(1));
    const rng = seededRng(2);
    g = reduce(g, { type: 'setBet', bet: 100 }, rng).state;
    expect(g.bet).toBe(100);
    g = reduce(g, { type: 'stepBet', dir: 1 }, rng).state;
    expect(g.bet).toBe(150);
    g = reduce(g, { type: 'stepBet', dir: -1 }, rng).state;
    expect(g.bet).toBe(100);
    const same = reduce(g, { type: 'setBet', bet: 100 }, rng);
    expect(same.state).toBe(g);
    expect(same.error).toBeUndefined();
  });

  it('deal debits the bet and clamps it to caps', () => {
    const t = play(setup('10S 9H 6D 8C', { caps: 60, bet: 100 }), DEAL);
    expect(t.state.bet).toBe(60);
    expect(t.state.round?.hands[0].bet).toBe(60);
    expect(t.state.caps).toBe(0);
  });

  it('a settled round can be cleared and bets changed after it', () => {
    let t = play(setup('10S 6H 9D AC'), DEAL, STAND);
    expect(t.state.round?.phase).toBe('settled');
    t = play(t, { type: 'stepBet', dir: 1 }, { type: 'clearRound' });
    expect(t.state.round).toBeNull();
    expect(t.state.bet).toBe(150);
  });
});

describe('effects', () => {
  it('a settled round emits summary, xp and a quip', () => {
    const t = play(setup('10S 6H 9D AC'), DEAL, STAND);
    const types = t.effects.map((e) => e.type);
    expect(types).toContain('roundSettled');
    expect(types).toContain('xp');
    expect(types.filter((x) => x === 'quip')).toHaveLength(2); // deal + result
    const last = t.effects[t.effects.length - 1];
    expect(last).toMatchObject({ type: 'quip', category: 'win' });
    expect(t.state.lastQuip).toMatchObject({ category: 'win' });
    expect(t.state.stats.roundsPlayed).toBe(1);
  });

  it('busting the bankroll emits broke and the broke quip', () => {
    const t = play(setup('10S 6H 6D 5C 10D', { caps: 10, bet: 10 }), DEAL, HIT);
    expect(t.state.caps).toBe(0);
    expect(t.effects.some((e) => e.type === 'broke')).toBe(true);
    expect(t.effects.some((e) => e.type === 'quip' && e.category === 'broke')).toBe(true);
  });

  it('summary money adds up', () => {
    const t = play(setup('5S 9H 6D 8C 10S'), DEAL, { type: 'action', action: 'double' });
    const s = summaryOf(t);
    expect(s.totalBet).toBe(200);
    expect(s.totalReturned).toBe(400);
    expect(s.net).toBe(200);
    expect(s.capsAfter).toBe(1200);
    expect(s.baseBet).toBe(100);
  });
});

describe('refill, resets and rules', () => {
  it('refill only when broke, adds refillCaps and counts', () => {
    const g = { ...newGame(DEFAULT_RULES, seededRng(1)), caps: 4 };
    const res = reduce(g, { type: 'refill' }, seededRng(2));
    expect(res.error).toBeUndefined();
    expect(res.state.caps).toBe(1004);
    expect(res.state.stats.refills).toBe(1);
    expect(res.effects).toContainEqual({ type: 'perkUnlocked', perk: 'scavenger' });
    const again = reduce({ ...res.state, caps: 0 }, { type: 'refill' }, seededRng(2));
    expect(again.state.stats.refills).toBe(2);
    expect(again.effects.filter((e) => e.type === 'perkUnlocked')).toHaveLength(0);
  });

  it('resetBankroll and resetStats', () => {
    let t = play(setup('10S 6H 9D AC'), DEAL, STAND);
    t = play(t, { type: 'resetBankroll' });
    expect(t.state.caps).toBe(1000);
    expect(t.state.round).toBeNull();
    expect(t.state.stats.roundsPlayed).toBe(1);
    t = play(t, { type: 'resetStats' });
    expect(t.state.stats.roundsPlayed).toBe(0);
    expect(t.state.progression.xp).toBeGreaterThan(0); // progression kept
  });

  it('setRules while idle applies at once', () => {
    const t = play(setup('10S 6H 9D AC'), { type: 'setRules', rules: { hitSoft17: true } });
    expect(t.state.rules.hitSoft17).toBe(true);
    expect(t.state.pendingRules).toBeNull();
  });

  it('setRules mid-round is pending until the next deal', () => {
    let t = play(setup('10S 6H 9D AC 4S'), DEAL, { type: 'setRules', rules: { hitSoft17: true } });
    expect(t.state.rules.hitSoft17).toBe(false);
    expect(t.state.pendingRules?.hitSoft17).toBe(true);
    t = play(t, STAND);
    expect(t.state.round?.dealer).toHaveLength(2); // still S17 this round
    t = play(t, DEAL);
    expect(t.state.rules.hitSoft17).toBe(true);
    expect(t.state.pendingRules).toBeNull();
    expect(t.state.round?.rulesSnapshot.hitSoft17).toBe(true);
  });

  it('a deck change rebuilds the shoe at the next deal', () => {
    let t = play(setup('10S 6H 9D AC'), { type: 'setRules', rules: { decks: 2 } });
    t = play(t, DEAL);
    expect(t.effects).toContainEqual({ type: 'shuffled' });
    expect(t.state.shoe.cards).toHaveLength(104);
  });
});

describe('reshuffle timing', () => {
  it('reshuffles at the next deal once the cut is passed, never mid-round', () => {
    const rng = seededRng(11);
    let g = newGame(DEFAULT_RULES, rng);
    g = { ...g, bet: 100, shoe: { ...g.shoe, pos: g.shoe.cut - 1 } };
    g = stackNextDeal(g, cards('10S 9H 6D 8C 5S'), rng);
    let t = play({ state: g, rng, effects: [] }, DEAL);
    expect(t.effects.some((e) => e.type === 'shuffled')).toBe(false);
    expect(t.state.shoe.pos).toBeGreaterThan(t.state.shoe.cut); // past the cut mid-round
    t = play(t, HIT); // 16 + 5 = 21
    expect(t.effects.some((e) => e.type === 'shuffled')).toBe(false);
    expect(t.state.round?.phase).toBe('settled');
    t = play({ ...t, effects: [] }, DEAL);
    expect(t.effects[0]).toEqual({ type: 'shuffled' });
    expect(t.state.shoe.cards).toHaveLength(312);
    expect(t.state.shoe.pos).toBeGreaterThanOrEqual(4);
    expect(t.state.shoe.pos).toBeLessThan(20);
  });

  it('handles a shoe exhausted mid-round', () => {
    const rng = seededRng(12);
    let g = newGame(DEFAULT_RULES, rng);
    const top = cards('10S 9H 6D');
    const rest = [...g.shoe.cards];
    for (const c of top) rest.splice(rest.indexOf(c), 1);
    const shoe: ShoeState = { cards: [...rest, ...top], pos: 309, cut: 312 };
    g = { ...g, bet: 100, shoe };
    const res = reduce(g, { type: 'deal' }, rng);
    expect(res.error).toBeUndefined();
    expect(res.effects).toContainEqual({ type: 'shuffled' });
    const r = res.state.round!;
    expect(r.hands[0].cards.slice(0, 2)).toEqual(cards('10S 6D'));
    expect(r.dealer[0]).toBe(cards('9H')[0]);
    // The rebuilt shoe excludes the three table cards dealt before it ran out.
    expect(res.state.shoe.cards).toHaveLength(309);
    expect(res.state.shoe.cut).toBe(0);
    const all = counts([...res.state.shoe.cards, ...top]);
    expect(all.every((n) => n === 6)).toBe(true);
    // Finish the round, then the next deal brings a complete shoe.
    let t: Table = { state: res.state, rng, effects: [] };
    while (t.state.round && t.state.round.phase !== 'settled') {
      const phase = t.state.round.phase;
      t = play(t, phase === 'insurance' ? { type: 'insurance', take: false } : STAND);
    }
    t = play(t, DEAL);
    expect(t.effects).toContainEqual({ type: 'shuffled' });
    expect(t.state.shoe.cards).toHaveLength(312);
    expect(t.state.shoe.cut).toBe(cutIndex(312, 0.75));
  });
});

describe('stackNextDeal', () => {
  it('rebuilds the shoe first when the deal would reshuffle it', () => {
    const rng = seededRng(13);
    let g = newGame(DEFAULT_RULES, rng);
    g = { ...g, shoe: { ...g.shoe, pos: g.shoe.cut } };
    g = stackNextDeal(g, cards('AS KH KD 7C'), rng);
    expect(g.shoe.pos).toBe(0);
    const res = reduce(g, { type: 'deal' }, rng);
    expect(res.effects.some((e) => e.type === 'shuffled')).toBe(false);
    expect(res.state.round?.hands[0].cards).toEqual(cards('AS KD'));
  });
});

describe('stackNextDeal with a duplicate in a 1-deck shoe', () => {
  it('deals the stacked pair without reshuffling it away', () => {
    const rng = seededRng(5);
    let g = newGame({ ...DEFAULT_RULES, decks: 1 }, rng);
    g = stackNextDeal(g, cards('8S 9H 8S 7C'), rng);
    expect(g.shoe.cards).toHaveLength(52);
    const res = reduce(g, { type: 'deal' }, rng);
    expect(res.error).toBeUndefined();
    expect(res.effects.some((e) => e.type === 'shuffled')).toBe(false);
    expect(res.state.round!.hands[0].cards).toEqual(cards('8S 8S'));
    expect(res.state.round!.dealer).toEqual(cards('9H 7C'));
  });
});
