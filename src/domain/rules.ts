// Table rules and the bet ladder. Every ladder step is even (and a multiple of 10), so a 3:2
// blackjack and a half-bet insurance always stay whole caps.

export interface RulesConfig {
  /** Decks in the shoe (1..8). */
  decks: number;
  /** Fraction of the shoe dealt before the cut card (0.5..0.9). */
  penetration: number;
  /** H17 when true, S17 when false. */
  hitSoft17: boolean;
  /** Profit multiplier on a natural (1.5 = 3:2). */
  blackjackPayout: number;
  /** Double after split. */
  das: boolean;
  /** Max hands after splitting (1 = no split). */
  maxHands: number;
  resplitAces: boolean;
  hitSplitAces: boolean;
  lateSurrender: boolean;
  insurance: boolean;
  minBet: number;
  maxBet: number;
  startCaps: number;
  refillCaps: number;
}

export const DEFAULT_RULES: Readonly<RulesConfig> = Object.freeze({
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

export const BET_LADDER: readonly number[] = [10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500];

export const RULE_KEYS: readonly (keyof RulesConfig)[] = [
  'decks',
  'penetration',
  'hitSoft17',
  'blackjackPayout',
  'das',
  'maxHands',
  'resplitAces',
  'hitSplitAces',
  'lateSurrender',
  'insurance',
  'minBet',
  'maxBet',
  'startCaps',
  'refillCaps',
];

const BOOL_KEYS = new Set<keyof RulesConfig>(['hitSoft17', 'das', 'resplitAces', 'hitSplitAces', 'lateSurrender', 'insurance']);

function num(value: unknown, fallback: number, min: number, max: number, integer: boolean): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const v = integer ? Math.round(value) : value;
  return Math.min(max, Math.max(min, v));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function ladderFloor(value: number): number {
  let best = BET_LADDER[0];
  for (const step of BET_LADDER) if (step <= value) best = step;
  return best;
}

/**
 * Coerces any input into a valid RulesConfig: unknown or out-of-range fields fall back to `base`
 * or are clamped. min/maxBet snap to the ladder and minBet <= maxBet; startCaps and refillCaps are
 * at least minBet. Never throws.
 */
export function validateRules(input: unknown, base: RulesConfig = DEFAULT_RULES): RulesConfig {
  const src = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  let minBet = ladderFloor(num(src.minBet, base.minBet, BET_LADDER[0], BET_LADDER[BET_LADDER.length - 1], true));
  let maxBet = ladderFloor(num(src.maxBet, base.maxBet, BET_LADDER[0], BET_LADDER[BET_LADDER.length - 1], true));
  if (minBet > maxBet) [minBet, maxBet] = [maxBet, minBet];
  return {
    decks: num(src.decks, base.decks, 1, 8, true),
    penetration: num(src.penetration, base.penetration, 0.5, 0.9, false),
    hitSoft17: bool(src.hitSoft17, base.hitSoft17),
    blackjackPayout: num(src.blackjackPayout, base.blackjackPayout, 1, 2, false),
    das: bool(src.das, base.das),
    maxHands: num(src.maxHands, base.maxHands, 1, 4, true),
    resplitAces: bool(src.resplitAces, base.resplitAces),
    hitSplitAces: bool(src.hitSplitAces, base.hitSplitAces),
    lateSurrender: bool(src.lateSurrender, base.lateSurrender),
    insurance: bool(src.insurance, base.insurance),
    minBet,
    maxBet,
    // At least minBet, so a new game or a refill can always deal.
    startCaps: Math.max(minBet, num(src.startCaps, base.startCaps, 10, 1_000_000, true)),
    refillCaps: Math.max(minBet, num(src.refillCaps, base.refillCaps, 10, 1_000_000, true)),
  };
}

/** Keeps only known keys whose value has the right type (used for persisted rule overrides). */
export function sanitizeRulesPatch(input: unknown): Partial<RulesConfig> {
  if (typeof input !== 'object' || input === null) return {};
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of RULE_KEYS) {
    const v = src[key];
    if (BOOL_KEYS.has(key) ? typeof v === 'boolean' : typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  }
  return out as Partial<RulesConfig>;
}

export function rulesEqual(a: RulesConfig, b: RulesConfig): boolean {
  return RULE_KEYS.every((k) => a[k] === b[k]);
}

/** Ladder steps a player with `caps` can bet under `rules` (may be empty when broke). */
export function allowedBets(caps: number, rules: RulesConfig): number[] {
  const top = Math.min(rules.maxBet, caps);
  return BET_LADDER.filter((b) => b >= rules.minBet && b <= top);
}

/** Moves one ladder step up or down, clamped to [minBet, min(maxBet, affordable)]. */
export function stepBet(bet: number, dir: 1 | -1, caps: number, rules: RulesConfig): number {
  const allowed = allowedBets(caps, rules);
  if (allowed.length === 0) return rules.minBet;
  if (dir > 0) {
    const up = allowed.find((b) => b > bet);
    return up ?? allowed[allowed.length - 1];
  }
  let down: number | undefined;
  for (const b of allowed) if (b < bet) down = b;
  return down ?? allowed[0];
}

/**
 * A valid, affordable bet is kept as is; otherwise the largest allowed ladder step <= bet (the
 * smallest one when bet is below it; minBet when broke).
 */
export function clampBetToCaps(bet: number, caps: number, rules: RulesConfig): number {
  if (isValidBet(bet, rules) && bet <= caps) return bet;
  const allowed = allowedBets(caps, rules);
  if (allowed.length === 0) return rules.minBet;
  let best = allowed[0];
  for (const b of allowed) if (b <= bet) best = b;
  return best;
}

/** Whether `bet` is a valid stake under `rules` (even whole number within [minBet, maxBet]). */
export function isValidBet(bet: unknown, rules: RulesConfig): bet is number {
  return typeof bet === 'number' && Number.isInteger(bet) && bet % 2 === 0 && bet >= rules.minBet && bet <= rules.maxBet;
}
