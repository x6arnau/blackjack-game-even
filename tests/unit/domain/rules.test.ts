import { describe, expect, it } from 'vitest';
import {
  allowedBets,
  BET_LADDER,
  clampBetToCaps,
  DEFAULT_RULES,
  isValidBet,
  rulesEqual,
  sanitizeRulesPatch,
  stepBet,
  validateRules,
} from '../../../src/domain/rules';

describe('rules', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_RULES).toEqual({
      decks: 6,
      penetration: 0.75,
      hitSoft17: false,
      blackjackPayout: 1.5,
      das: true,
      maxHands: 4,
      resplitAces: false,
      hitSplitAces: false,
      lateSurrender: true,
      insurance: true,
      minBet: 10,
      maxBet: 500,
      startCaps: 1000,
      refillCaps: 1000,
    });
    expect(Object.isFrozen(DEFAULT_RULES)).toBe(true);
  });

  it('ladder steps are even so 3:2 and insurance stay whole', () => {
    expect(BET_LADDER).toEqual([10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500]);
    for (const b of BET_LADDER) {
      expect(b % 2).toBe(0);
      expect(Number.isInteger(b * 1.5)).toBe(true);
      expect(Number.isInteger(b / 2)).toBe(true);
    }
  });

  it('validateRules sanitises garbage and clamps ranges', () => {
    expect(validateRules(null)).toEqual(DEFAULT_RULES);
    expect(validateRules('x')).toEqual(DEFAULT_RULES);
    const r = validateRules({ decks: 99, penetration: 0.1, maxHands: 9, hitSoft17: 'yes', minBet: 500, maxBet: 10, das: false });
    expect(r.decks).toBe(8);
    expect(r.penetration).toBe(0.5);
    expect(r.maxHands).toBe(4);
    expect(r.hitSoft17).toBe(false);
    expect(r.das).toBe(false);
    expect(r.minBet).toBe(10);
    expect(r.maxBet).toBe(500);
    expect(validateRules({ minBet: 33 }).minBet).toBe(30);
    expect(validateRules({ decks: Number.NaN }).decks).toBe(6);
    expect(validateRules({ decks: 2.6 }).decks).toBe(3);
  });

  it('sanitizeRulesPatch keeps only typed known keys', () => {
    expect(sanitizeRulesPatch({ hitSoft17: true, decks: 2, foo: 1, das: 'no', minBet: 'x' })).toEqual({ hitSoft17: true, decks: 2 });
    expect(sanitizeRulesPatch(null)).toEqual({});
  });

  it('rulesEqual compares every key', () => {
    expect(rulesEqual(DEFAULT_RULES, { ...DEFAULT_RULES })).toBe(true);
    expect(rulesEqual(DEFAULT_RULES, { ...DEFAULT_RULES, das: false })).toBe(false);
  });

  it('stepBet walks the ladder within [minBet, min(maxBet, caps)]', () => {
    const r = DEFAULT_RULES;
    expect(stepBet(10, 1, 1000, r)).toBe(20);
    expect(stepBet(60, 1, 1000, r)).toBe(80);
    expect(stepBet(80, -1, 1000, r)).toBe(60);
    expect(stepBet(10, -1, 1000, r)).toBe(10);
    expect(stepBet(500, 1, 1000, r)).toBe(500);
    expect(stepBet(100, 1, 120, r)).toBe(100); // 150 unaffordable
    expect(stepBet(400, -1, 120, r)).toBe(100); // snaps down to affordable
    expect(stepBet(400, 1, 120, r)).toBe(100);
    expect(stepBet(12, 1, 1000, r)).toBe(20); // off-ladder value
    expect(stepBet(12, -1, 1000, r)).toBe(10);
    expect(stepBet(50, 1, 5, r)).toBe(10); // broke -> minBet
    const narrow = validateRules({ minBet: 50, maxBet: 100 });
    expect(stepBet(100, 1, 1000, narrow)).toBe(100);
    expect(stepBet(50, -1, 1000, narrow)).toBe(50);
    expect(allowedBets(1000, narrow)).toEqual([50, 60, 80, 100]);
  });

  it('clampBetToCaps keeps valid affordable bets and clamps the rest', () => {
    const r = DEFAULT_RULES;
    expect(clampBetToCaps(100, 1000, r)).toBe(100);
    expect(clampBetToCaps(12, 1000, r)).toBe(12); // valid even bet kept
    expect(clampBetToCaps(500, 260, r)).toBe(250);
    expect(clampBetToCaps(500, 10, r)).toBe(10);
    expect(clampBetToCaps(2, 1000, r)).toBe(10);
    expect(clampBetToCaps(100, 5, r)).toBe(10);
    expect(clampBetToCaps(13, 1000, r)).toBe(10); // odd -> ladder
  });

  it('isValidBet', () => {
    expect(isValidBet(10, DEFAULT_RULES)).toBe(true);
    expect(isValidBet(12, DEFAULT_RULES)).toBe(true);
    expect(isValidBet(11, DEFAULT_RULES)).toBe(false);
    expect(isValidBet(8, DEFAULT_RULES)).toBe(false);
    expect(isValidBet(502, DEFAULT_RULES)).toBe(false);
    expect(isValidBet('10', DEFAULT_RULES)).toBe(false);
  });
});

describe('rules: bankroll floors', () => {
  it('startCaps and refillCaps are raised to at least minBet', () => {
    const r = validateRules({ minBet: 500, maxBet: 500, startCaps: 100, refillCaps: 10 });
    expect(r.minBet).toBe(500);
    expect(r.startCaps).toBe(500);
    expect(r.refillCaps).toBe(500);
    // Larger values are kept.
    expect(validateRules({ minBet: 20, startCaps: 5000, refillCaps: 300 })).toMatchObject({ startCaps: 5000, refillCaps: 300 });
  });
});
