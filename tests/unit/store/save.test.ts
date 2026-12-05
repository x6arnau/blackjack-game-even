import { describe, expect, it } from 'vitest';
import { parseCards } from '../../../src/domain/cards';
import { newGame, reduce, stackNextDeal, type GameState } from '../../../src/domain/game';
import { seededRng } from '../../../src/domain/rng';
import { legalActions } from '../../../src/domain/round';
import { DEFAULT_RULES, validateRules, type RulesConfig } from '../../../src/domain/rules';
import { deserializeGame, migrateSave, serializeGame, type MigrationChain } from '../../../src/store/save';

function midRound(): GameState {
  const rng = seededRng(3);
  let g = newGame(DEFAULT_RULES, rng);
  g = { ...g, bet: 100 };
  g = stackNextDeal(g, parseCards('8S 9H 8D 7C 3S')!, rng);
  g = reduce(g, { type: 'deal' }, rng).state;
  g = reduce(g, { type: 'action', action: 'split' }, rng).state;
  return g;
}

describe('save format', () => {
  it('round-trips a fresh game', () => {
    const g = newGame(DEFAULT_RULES, seededRng(1));
    expect(deserializeGame(serializeGame(g, 123))).toEqual(g);
  });

  it('round-trips mid-round state', () => {
    const g = midRound();
    expect(g.round?.phase).toBe('player');
    expect(g.round?.hands).toHaveLength(2);
    const raw = serializeGame(g, 5);
    const parsed = JSON.parse(raw);
    expect(typeof parsed.shoe.cards).toBe('string');
    expect(parsed.shoe.cards).toHaveLength(312);
    expect(parsed.savedAt).toBe(5);
    expect(parsed.v).toBe(1);
    expect(deserializeGame(raw)).toEqual(g);
  });

  it('round-trips pending rules, progression and the last quip', () => {
    const g: GameState = {
      ...midRound(),
      pendingRules: { ...DEFAULT_RULES, hitSoft17: true },
      progression: { xp: 250, level: 2, perks: ['insured', 'pack_mule'] },
      lastQuip: { category: 'bust', index: 3 },
    };
    expect(deserializeGame(serializeGame(g))).toEqual(g);
  });

  it('rejects garbage', () => {
    const good = JSON.parse(serializeGame(midRound()));
    const bad: unknown[] = [
      'not json',
      'null',
      '[]',
      '42',
      JSON.stringify({ ...good, v: 99 }),
      JSON.stringify({ ...good, v: undefined }),
      JSON.stringify({ ...good, caps: -5 }),
      JSON.stringify({ ...good, caps: 1.5 }),
      JSON.stringify({ ...good, shoe: { ...good.shoe, cards: '###' } }),
      JSON.stringify({ ...good, shoe: { ...good.shoe, pos: 9999 } }),
      JSON.stringify({ ...good, stats: { ...good.stats, wins: 'x' } }),
      JSON.stringify({ ...good, progression: null }),
      JSON.stringify({ ...good, rules: 'x' }),
      JSON.stringify({ ...good, round: { ...good.round, phase: 'dealer' } }),
      JSON.stringify({ ...good, round: { ...good.round, dealer: [1] } }),
      JSON.stringify({ ...good, round: { ...good.round, dealer: [1, 99] } }),
      JSON.stringify({ ...good, round: { ...good.round, hands: [] } }),
      JSON.stringify({ ...good, round: { ...good.round, active: 5 } }),
      JSON.stringify({ ...good, round: { ...good.round, insurance: null } }),
      JSON.stringify({ ...good, round: { ...good.round, hands: [{ ...good.round.hands[0], bet: 0 }, good.round.hands[1]] } }),
      JSON.stringify({ ...good, round: { ...good.round, hands: [{ ...good.round.hands[0], stood: true }, good.round.hands[1]] } }),
    ];
    for (const raw of bad) expect(deserializeGame(raw as string), String(raw).slice(0, 80)).toBeNull();
  });

  it('fills missing stat counters and drops unknown perks', () => {
    const good = JSON.parse(serializeGame(midRound()));
    delete good.stats.refills;
    good.progression = { xp: 120, level: 9, perks: ['insured', 'bogus', 'insured'] };
    const g = deserializeGame(JSON.stringify(good))!;
    expect(g.stats.refills).toBe(0);
    expect(g.progression).toEqual({ xp: 120, level: 2, perks: ['insured'] });
  });
});

describe('migrations', () => {
  it('runs the chain up to the current version', () => {
    const current = JSON.parse(serializeGame(midRound()));
    // A hypothetical v0 save: no progression, shoe as a number array.
    const v0 = { ...current, v: 0, progression: undefined, shoe: { ...current.shoe, cards: undefined, list: [1, 2, 3] } };
    const chain: MigrationChain = {
      0: (s) => ({ ...s, v: 1, progression: { xp: 0, level: 1, perks: [] }, shoe: current.shoe }),
    };
    const g = deserializeGame(JSON.stringify(v0), chain);
    expect(g).not.toBeNull();
    expect(g!.progression).toEqual({ xp: 0, level: 1, perks: [] });
    expect(g!.round?.hands).toHaveLength(2);
  });

  it('chains several steps', () => {
    const out = migrateSave({ v: 0, a: 1 }, { 0: (s) => ({ ...s, v: 1, b: 2 }), 1: (s) => ({ ...s, v: 2, c: 3 }) }, 2);
    expect(out).toEqual({ v: 2, a: 1, b: 2, c: 3 });
  });

  it('fails on a missing step, a throwing step, a wrong step version or a future save', () => {
    expect(migrateSave({ v: 0 }, {}, 1)).toBeNull();
    expect(
      migrateSave(
        { v: 0 },
        {
          0: () => {
            throw new Error('x');
          },
        },
        1,
      ),
    ).toBeNull();
    expect(migrateSave({ v: 0 }, { 0: (s) => ({ ...s, v: 0 }) }, 1)).toBeNull();
    expect(migrateSave({ v: 3 }, {}, 1)).toBeNull();
    expect(migrateSave({ v: '1' }, {}, 1)).toBeNull();
    expect(migrateSave(null, {}, 1)).toBeNull();
  });
});

describe('save hardening', () => {
  it('a huge xp is rejected quickly instead of hanging', () => {
    const good = JSON.parse(serializeGame(midRound()));
    const t0 = Date.now();
    for (const xp of [1e300, 1e22, 2 ** 53, 1_000_000_001]) {
      expect(deserializeGame(JSON.stringify({ ...good, progression: { xp, level: 1, perks: [] } }))).toBeNull();
    }
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(deserializeGame(JSON.stringify({ ...good, progression: { xp: 1_000_000_000, level: 1, perks: [] } }))).not.toBeNull();
  });

  it('negative, fractional or unsafe stat counters are corrupt', () => {
    const good = JSON.parse(serializeGame(midRound()));
    for (const bad of [-1, -1e6, 1.5, 2 ** 60]) {
      expect(deserializeGame(JSON.stringify({ ...good, stats: { ...good.stats, roundsPlayed: bad } }))).toBeNull();
    }
  });
});

describe('save round-trip property', () => {
  function walk(seed: number, rules: RulesConfig, steps: number, onState: (g: GameState) => void) {
    const rng = seededRng(seed);
    const choice = seededRng(seed * 13 + 1);
    let g = newGame(rules, rng);
    for (let i = 0; i < steps; i++) {
      const r = g.round;
      let ev: Parameters<typeof reduce>[1];
      if (!r || r.phase === 'settled') {
        if (r) ev = { type: 'clearRound' };
        else if (g.caps < g.rules.minBet) ev = { type: 'refill' };
        else {
          // Let the shoe run to its very end now and then so rounds exhaust it mid-round.
          if (choice.int(3) === 0 && g.shoe.cards.length === g.rules.decks * 52) g = { ...g, shoe: { ...g.shoe, cut: g.shoe.cards.length } };
          ev = choice.int(4) === 0 ? { type: 'stepBet', dir: choice.int(2) === 0 ? 1 : -1 } : { type: 'deal' };
        }
      } else if (r.phase === 'insurance') ev = { type: 'insurance', take: choice.int(2) === 0 };
      else {
        const legal = legalActions(r, g.caps);
        ev = { type: 'action', action: legal[choice.int(legal.length)] };
      }
      const res = reduce(g, ev, rng);
      expect(res.error, JSON.stringify(ev)).toBeUndefined();
      g = res.state;
      onState(g);
    }
  }

  it('every reachable state round-trips (insurance, player, settled, exhausted shoe)', () => {
    const seen = { insurance: 0, player: 0, settled: 0, exhausted: 0, idle: 0 };
    const ruleSets = [
      DEFAULT_RULES,
      validateRules({ decks: 1, penetration: 0.9, hitSoft17: true, das: false, resplitAces: true, hitSplitAces: true, blackjackPayout: 1.2 }),
      validateRules({ decks: 2, lateSurrender: false, maxHands: 3, minBet: 50 }),
    ];
    ruleSets.forEach((rules, i) =>
      walk(100 + i, rules, 3000, (g) => {
        if (g.round) seen[g.round.phase]++;
        else seen.idle++;
        if (g.shoe.cut === 0) seen.exhausted++;
        expect(deserializeGame(serializeGame(g))).toEqual(g);
      }),
    );
    expect(seen.insurance).toBeGreaterThan(0);
    expect(seen.player).toBeGreaterThan(0);
    expect(seen.settled).toBeGreaterThan(0);
    expect(seen.exhausted).toBeGreaterThan(0);
    expect(seen.idle).toBeGreaterThan(0);
  }, 60_000);
});
