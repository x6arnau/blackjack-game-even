import { describe, expect, it } from 'vitest';
import type { GameEffect } from '../../../src/domain/game';
import {
  applyProgression,
  evaluatePerks,
  levelForXp,
  levelProgress,
  MAX_LEVEL,
  MAX_XP,
  PERK_IDS,
  xpForNextLevel,
  xpForRound,
  type PerkContext,
  type PerkId,
} from '../../../src/domain/progression';
import { DEFAULT_RULES } from '../../../src/domain/rules';
import { emptyStats, type Stats } from '../../../src/domain/stats';
import { stackNextDeal } from '../../../src/domain/game';
import { cards, DEAL, DOUBLE, hand, HIT, INS_YES, play, setup, SPLIT, STAND, summary, type Table } from './helpers';

function unlocked(effects: GameEffect[]): PerkId[] {
  return effects.flatMap((e) => (e.type === 'perkUnlocked' ? [e.perk] : []));
}

function ctx(after: Partial<Stats>, extra: Partial<PerkContext> = {}): PerkContext {
  return { before: emptyStats(), after: { ...emptyStats(), ...after }, summary: null, rules: DEFAULT_RULES, ...extra };
}

describe('XP curve', () => {
  it('xpForNextLevel = floor(100 * level^1.5)', () => {
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(2)).toBe(282);
    expect(xpForNextLevel(3)).toBe(519);
    expect(xpForNextLevel(4)).toBe(800);
    expect(xpForNextLevel(10)).toBe(3162);
  });

  it('level is derived from the running XP total', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(381)).toBe(2);
    expect(levelForXp(382)).toBe(3);
    expect(levelForXp(901)).toBe(4);
    expect(levelProgress(150)).toEqual({ level: 2, into: 50, needed: 282 });
  });

  it('XP per round: +10, +10 per winning hand, +25 for a blackjack', () => {
    expect(xpForRound(summary(-100, [hand('lose')]))).toBe(10);
    expect(xpForRound(summary(0, [hand('push')]))).toBe(10);
    expect(xpForRound(summary(100, [hand('win')]))).toBe(20);
    expect(xpForRound(summary(150, [hand('blackjack')]))).toBe(45);
    expect(xpForRound(summary(200, [hand('win'), hand('win'), hand('lose')]))).toBe(30);
  });

  it('applyProgression reports every level crossed', () => {
    const p = applyProgression({ xp: 90, level: 1, perks: [] }, 300, ctx({}));
    expect(p.progression).toEqual({ xp: 390, level: 3, perks: [] });
    expect(p.levelsGained).toEqual([2, 3]);
  });

  it('a level-up through play emits levelUp and the levelUp quip', () => {
    const t0 = setup('10S 6H 9D AC');
    const t: Table = { ...t0, state: { ...t0.state, progression: { xp: 95, level: 1, perks: [] } } };
    const r = play(t, DEAL, STAND);
    expect(r.effects).toContainEqual({ type: 'xp', amount: 20 });
    expect(r.effects).toContainEqual({ type: 'levelUp', level: 2 });
    expect(r.state.progression).toMatchObject({ xp: 115, level: 2 });
    expect(r.state.lastQuip?.category).toBe('levelUp');
  });
});

describe('perk thresholds', () => {
  const at = (id: PerkId, c: PerkContext) => evaluatePerks(c, []).includes(id);

  it('there are 12 perks', () => {
    expect(PERK_IDS).toHaveLength(12);
    expect(new Set(PERK_IDS).size).toBe(12);
  });

  it('lucky_streak at 5 round wins in a row', () => {
    expect(at('lucky_streak', ctx({ currentStreak: 4 }))).toBe(false);
    expect(at('lucky_streak', ctx({ currentStreak: 5 }))).toBe(true);
  });

  it('card_shark at 10 blackjacks', () => {
    expect(at('card_shark', ctx({ blackjacks: 9 }))).toBe(false);
    expect(at('card_shark', ctx({ blackjacks: 10 }))).toBe(true);
  });

  it('survivor at 100 rounds', () => {
    expect(at('survivor', ctx({ roundsPlayed: 99 }))).toBe(false);
    expect(at('survivor', ctx({ roundsPlayed: 100 }))).toBe(true);
  });

  it('nemesis at 25 dealer busts', () => {
    expect(at('nemesis', ctx({ dealerBusts: 24 }))).toBe(false);
    expect(at('nemesis', ctx({ dealerBusts: 25 }))).toBe(true);
  });

  it('scavenger at the first refill', () => {
    expect(at('scavenger', ctx({ refills: 0 }))).toBe(false);
    expect(at('scavenger', ctx({ refills: 1 }))).toBe(true);
  });

  it('comeback: a winning round right after a loss streak of 5+', () => {
    const win = summary(100, [hand('win')]);
    const before = (lossStreak: number) => ({ ...emptyStats(), lossStreak });
    expect(at('comeback', ctx({}, { before: before(5), summary: win }))).toBe(true);
    expect(at('comeback', ctx({}, { before: before(4), summary: win }))).toBe(false);
    expect(at('comeback', ctx({}, { before: before(6), summary: summary(0, [hand('push')]) }))).toBe(false);
  });

  it('high_roller: winning round at the max bet', () => {
    expect(at('high_roller', ctx({}, { summary: summary(500, [hand('win')], { baseBet: 500, maxBet: 500 }) }))).toBe(true);
    expect(at('high_roller', ctx({}, { summary: summary(400, [hand('win')], { baseBet: 400, maxBet: 500 }) }))).toBe(false);
    expect(at('high_roller', ctx({}, { summary: summary(-500, [hand('lose')], { baseBet: 500, maxBet: 500 }) }))).toBe(false);
  });

  it('round-based perks need a summary', () => {
    const c = ctx({ currentStreak: 0 });
    for (const id of ['iron_nerves', 'double_trouble', 'high_roller', 'calculated_risk', 'pack_mule', 'comeback', 'insured'] as PerkId[]) {
      expect(at(id, c)).toBe(false);
    }
  });

  it('already unlocked perks are never returned again', () => {
    expect(evaluatePerks(ctx({ currentStreak: 9 }), ['lucky_streak'])).not.toContain('lucky_streak');
  });
});

describe('perks through play', () => {
  it('iron_nerves: win a double on hard 11', () => {
    const t = play(setup('5S 9H 6D 8C 10S'), DEAL, DOUBLE);
    expect(unlocked(t.effects)).toContain('iron_nerves');
  });

  it('iron_nerves: not on a lost double or a soft total', () => {
    expect(unlocked(play(setup('5S 9H 6D KC 2S'), DEAL, DOUBLE).effects)).not.toContain('iron_nerves'); // 13 vs 19
    expect(unlocked(play(setup('AS 9H 6D 8C 3S'), DEAL, DOUBLE).effects)).not.toContain('iron_nerves'); // soft 17 -> 20 win
  });

  it('insured: insurance pays out', () => {
    expect(unlocked(play(setup('10S AH 9D KC'), DEAL, INS_YES).effects)).toEqual(['insured']);
  });

  it('double_trouble: every split hand wins', () => {
    expect(unlocked(play(setup('AS 9H AD 7C 10S 9D 10C'), DEAL, SPLIT).effects)).toContain('double_trouble');
    // h1 A+10 = 21 wins, h2 A+5 = 16 vs dealer 9+7+2 = 18 loses
    expect(unlocked(play(setup('AS 9H AD 7C 10S 5D 2C'), DEAL, SPLIT).effects)).not.toContain('double_trouble');
  });

  it('high_roller: win with the max bet', () => {
    expect(unlocked(play(setup('10S 6H 9D AC', { bet: 500 }), DEAL, STAND).effects)).toContain('high_roller');
    expect(unlocked(play(setup('10S 6H 9D AC', { bet: 400 }), DEAL, STAND).effects)).not.toContain('high_roller');
  });

  it('calculated_risk: win after hitting hard 16 (not soft 16)', () => {
    expect(unlocked(play(setup('10S 9H 6D 8C 5S'), DEAL, HIT).effects)).toContain('calculated_risk');
    expect(unlocked(play(setup('AS 9H 5D 8C 4S'), DEAL, HIT, STAND).effects)).not.toContain('calculated_risk');
    expect(unlocked(play(setup('10S 9H 5D 8C 5S'), DEAL, HIT, STAND).effects)).not.toContain('calculated_risk'); // hit on 15
  });

  it('pack_mule: win a hand with 5+ cards', () => {
    const t = play(setup('2S 9H 3D 8C 2H 2D 10S'), DEAL, HIT, HIT, HIT, STAND);
    expect(t.state.round?.hands[0].cards).toHaveLength(5);
    expect(unlocked(t.effects)).toContain('pack_mule');
  });

  it('each perk unlocks only once', () => {
    let t = play(setup('5S 9H 6D 8C 10S'), DEAL, DOUBLE);
    expect(unlocked(t.effects)).toContain('iron_nerves');
    t = play({ ...t, effects: [], state: stackNextDeal(t.state, cards('5S 9H 6D 8C 10S'), t.rng) }, { type: 'clearRound' }, DEAL, DOUBLE);
    expect(t.state.round?.hands[0].outcome).toBe('win');
    expect(unlocked(t.effects)).not.toContain('iron_nerves');
    expect(t.state.progression.perks.filter((p) => p === 'iron_nerves')).toHaveLength(1);
  });

  it('perks never change money', () => {
    const on = play(setup('5S 9H 6D 8C 10S'), DEAL, DOUBLE);
    expect(on.state.caps).toBe(1200);
  });
});

describe('level computation is bounded', () => {
  it('huge, infinite or NaN xp terminates quickly', () => {
    const t0 = Date.now();
    expect(levelForXp(1e300)).toBe(MAX_LEVEL);
    expect(levelForXp(Number.MAX_VALUE)).toBe(MAX_LEVEL);
    expect(levelForXp(Infinity)).toBe(1);
    expect(levelForXp(NaN)).toBe(1);
    expect(levelForXp(-50)).toBe(1);
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('MAX_XP stays below the level ceiling', () => {
    expect(levelForXp(MAX_XP)).toBeLessThan(MAX_LEVEL);
    const p = levelProgress(MAX_XP);
    expect(p.into).toBeLessThan(p.needed);
  });
});
