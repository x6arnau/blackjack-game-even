// Game save format (key `w21.game`): one atomic JSON value
//   { v, caps, bet, stats, progression, shoe: { cards: <1 char per card>, pos, cut }, round, rules,
//     pendingRules, lastQuip?, savedAt }
// deserializeGame runs the migration chain (migrations[v] turns a v save into v + 1) and then
// validates every field defensively: anything unreadable, unknown or inconsistent yields null.
import { isCard, type Card } from '../domain/cards';
import { GAME_STATE_VERSION, type GameState, type LastQuip } from '../domain/game';
import { isHandDone, type HandState, type InsuranceState, type RoundState } from '../domain/round';
import { isPerkId, levelForXp, MAX_XP, type Progression } from '../domain/progression';
import { isQuipCategory, QUIP_COUNT } from '../domain/quips';
import { validateRules, type RulesConfig } from '../domain/rules';
import { deserializeShoe, serializeShoe } from '../domain/shoe';
import { emptyStats, STAT_KEYS, type Stats } from '../domain/stats';
import type { Outcome } from '../domain/payout';

export const SAVE_VERSION = GAME_STATE_VERSION;

/** migrations[v] upgrades a parsed save from version v to v + 1. */
export type Migration = (save: Record<string, unknown>) => Record<string, unknown>;
export type MigrationChain = Readonly<Record<number, Migration>>;

/** No older format has shipped yet; add `1: (s) => ({ ...s, v: 2, ... })` when v2 arrives. */
export const MIGRATIONS: MigrationChain = {};

export function serializeGame(state: GameState, savedAt: number = Date.now()): string {
  return JSON.stringify({
    v: state.v,
    caps: state.caps,
    bet: state.bet,
    stats: state.stats,
    progression: state.progression,
    shoe: serializeShoe(state.shoe),
    round: state.round,
    rules: state.rules,
    pendingRules: state.pendingRules,
    ...(state.lastQuip ? { lastQuip: state.lastQuip } : {}),
    savedAt,
  });
}

/** Runs the chain up to `target`; null for an unknown/future version or a failed migration. */
export function migrateSave(
  input: unknown,
  migrations: MigrationChain = MIGRATIONS,
  target: number = SAVE_VERSION,
): Record<string, unknown> | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null;
  let save = input as Record<string, unknown>;
  let guard = 0;
  while (save.v !== target) {
    const v = save.v;
    if (typeof v !== 'number' || !Number.isInteger(v) || v > target || guard++ > 100) return null;
    const step = migrations[v];
    if (!step) return null;
    try {
      const out = step(save);
      if (typeof out !== 'object' || out === null || out.v !== v + 1) return null;
      save = out;
    } catch {
      return null;
    }
  }
  return save;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function cardArray(v: unknown): Card[] | null {
  if (!Array.isArray(v) || !v.every(isCard)) return null;
  return [...v];
}

function parseStats(v: unknown): Stats | null {
  if (!isObj(v)) return null;
  const s = emptyStats();
  for (const k of STAT_KEYS) {
    const x = v[k];
    if (x === undefined) continue; // forward compatible: missing counters start at 0
    if (!isNonNegInt(x)) return null; // counters are whole and never negative
    s[k] = x;
  }
  return s;
}

function parseProgression(v: unknown): Progression | null {
  // xp is capped so levelForXp stays cheap: a tampered huge value is corrupt, not a hang.
  if (!isObj(v) || !isNonNegInt(v.xp) || v.xp > MAX_XP || !Array.isArray(v.perks)) return null;
  const perks = [...new Set(v.perks.filter(isPerkId))];
  return { xp: v.xp, level: levelForXp(v.xp), perks };
}

function parseRules(v: unknown): RulesConfig | null {
  return isObj(v) ? validateRules(v) : null;
}

const OUTCOMES: readonly Outcome[] = ['blackjack', 'win', 'push', 'lose', 'bust', 'surrender'];

function parseHand(v: unknown): HandState | null {
  if (!isObj(v)) return null;
  const cards = cardArray(v.cards);
  if (!cards || cards.length === 0) return null;
  if (typeof v.bet !== 'number' || !Number.isInteger(v.bet) || v.bet <= 0) return null;
  const bools = ['doubled', 'fromSplit', 'splitAces', 'stood', 'surrendered'] as const;
  for (const b of bools) if (typeof v[b] !== 'boolean') return null;
  if (!isNonNegInt(v.actions)) return null;
  const hand: HandState = {
    cards,
    bet: v.bet,
    doubled: v.doubled as boolean,
    fromSplit: v.fromSplit as boolean,
    splitAces: v.splitAces as boolean,
    stood: v.stood as boolean,
    surrendered: v.surrendered as boolean,
    actions: v.actions,
  };
  if (v.outcome !== undefined) {
    if (!OUTCOMES.includes(v.outcome as Outcome)) return null;
    hand.outcome = v.outcome as Outcome;
  }
  if (v.returned !== undefined) {
    if (!isNonNegInt(v.returned)) return null;
    hand.returned = v.returned;
  }
  return hand;
}

function parseInsurance(v: unknown): InsuranceState | null {
  if (!isObj(v)) return null;
  if (typeof v.offered !== 'boolean' || typeof v.decided !== 'boolean' || typeof v.taken !== 'boolean') return null;
  if (!isNonNegInt(v.bet)) return null;
  const ins: InsuranceState = { offered: v.offered, decided: v.decided, taken: v.taken, bet: v.bet };
  if (v.returned !== undefined) {
    if (!isNonNegInt(v.returned)) return null;
    ins.returned = v.returned;
  }
  return ins;
}

function parseRound(v: unknown): RoundState | null {
  if (!isObj(v)) return null;
  if (v.phase !== 'insurance' && v.phase !== 'player' && v.phase !== 'settled') return null;
  const dealer = cardArray(v.dealer);
  if (!dealer || dealer.length < 2) return null;
  if (!Array.isArray(v.hands) || v.hands.length === 0 || v.hands.length > 4) return null;
  const hands: HandState[] = [];
  for (const h of v.hands) {
    const hand = parseHand(h);
    if (!hand) return null;
    hands.push(hand);
  }
  if (!isNonNegInt(v.active) || v.active >= hands.length) return null;
  const insurance = parseInsurance(v.insurance);
  if (!insurance) return null;
  if (typeof v.dealerBlackjack !== 'boolean') return null;
  if (!isNonNegInt(v.dealerDrawStart) || v.dealerDrawStart > dealer.length) return null;
  const rulesSnapshot = parseRules(v.rulesSnapshot);
  if (!rulesSnapshot) return null;
  const round: RoundState = {
    phase: v.phase,
    dealer,
    hands,
    active: v.active,
    insurance,
    dealerBlackjack: v.dealerBlackjack,
    dealerDrawStart: v.dealerDrawStart,
    rulesSnapshot,
  };
  // Consistency: a player turn needs an unfinished active hand; a settled round needs outcomes.
  if (round.phase === 'player' && isHandDone(hands[round.active])) return null;
  if (round.phase === 'settled' && hands.some((h) => h.outcome === undefined)) return null;
  if (round.phase === 'insurance' && (!insurance.offered || insurance.decided || hands.length !== 1)) return null;
  return round;
}

function parseLastQuip(v: unknown): LastQuip | undefined {
  if (!isObj(v) || !isQuipCategory(v.category) || !isNonNegInt(v.index) || v.index >= QUIP_COUNT) return undefined;
  return { category: v.category, index: v.index };
}

/** Validates a migrated save object into a GameState (null when anything is off). */
export function parseGameState(save: Record<string, unknown>): GameState | null {
  if (save.v !== SAVE_VERSION) return null;
  if (!isNonNegInt(save.caps) || !isNonNegInt(save.bet)) return null;
  const stats = parseStats(save.stats);
  const progression = parseProgression(save.progression);
  const shoe = deserializeShoe(save.shoe);
  const rules = parseRules(save.rules);
  if (!stats || !progression || !shoe || !rules) return null;
  let pendingRules: RulesConfig | null = null;
  if (save.pendingRules !== null && save.pendingRules !== undefined) {
    pendingRules = parseRules(save.pendingRules);
    if (!pendingRules) return null;
  }
  let round: RoundState | null = null;
  if (save.round !== null && save.round !== undefined) {
    round = parseRound(save.round);
    if (!round) return null;
  }
  const state: GameState = { v: 1, caps: save.caps, bet: save.bet, stats, progression, shoe, round, rules, pendingRules };
  const lastQuip = parseLastQuip(save.lastQuip);
  if (lastQuip) state.lastQuip = lastQuip;
  return state;
}

/** Parses, migrates and validates a stored save. Never throws; null when unusable. */
export function deserializeGame(raw: string, migrations: MigrationChain = MIGRATIONS): GameState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const migrated = migrateSave(parsed, migrations, SAVE_VERSION);
  if (!migrated) return null;
  try {
    return parseGameState(migrated);
  } catch {
    return null;
  }
}
