// Cosmetic progression: XP, levels and perks. Nothing here changes money, rules or odds.
//   XP per settled round: +10, +10 per winning hand (win or blackjack), +25 if any blackjack.
//   xpForNextLevel(level) = floor(100 * level^1.5) XP to go from `level` to `level + 1`.
import type { RulesConfig } from './rules';
import type { Stats } from './stats';
import { isWinningOutcome, type RoundSummary } from './summary';

export type PerkId =
  | 'lucky_streak'
  | 'card_shark'
  | 'iron_nerves'
  | 'scavenger'
  | 'double_trouble'
  | 'high_roller'
  | 'survivor'
  | 'calculated_risk'
  | 'pack_mule'
  | 'comeback'
  | 'insured'
  | 'nemesis';

export const PERK_IDS: readonly PerkId[] = [
  'lucky_streak',
  'card_shark',
  'iron_nerves',
  'scavenger',
  'double_trouble',
  'high_roller',
  'survivor',
  'calculated_risk',
  'pack_mule',
  'comeback',
  'insured',
  'nemesis',
];

export function isPerkId(value: unknown): value is PerkId {
  return typeof value === 'string' && (PERK_IDS as readonly string[]).includes(value);
}

export interface Progression {
  /** Running XP total. */
  xp: number;
  /** Derived from xp (levelForXp); starts at 1. */
  level: number;
  /** Unlocked perks in unlock order. */
  perks: PerkId[];
}

export function newProgression(): Progression {
  return { xp: 0, level: 1, perks: [] };
}

export const XP_BASE = 10;
export const XP_PER_WIN = 10;
export const XP_BLACKJACK = 25;

export function xpForNextLevel(level: number): number {
  return Math.floor(100 * level ** 1.5);
}

export interface LevelProgress {
  level: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP needed to reach the next level from the start of this one. */
  needed: number;
}

/** Level ceiling: levelProgress stops here, so a huge or corrupt xp can never hang it. */
export const MAX_LEVEL = 10_000;

/**
 * Largest xp a save may hold (about level 900; a round earns at most ~75 XP). Far below the
 * MAX_LEVEL threshold and well inside safe-integer range.
 */
export const MAX_XP = 1_000_000_000;

export function levelProgress(xp: number): LevelProgress {
  let level = 1;
  let rest = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  for (;;) {
    const need = xpForNextLevel(level);
    if (rest < need || level >= MAX_LEVEL) return { level, into: Math.min(rest, need), needed: need };
    rest -= need;
    level += 1;
  }
}

export function levelForXp(xp: number): number {
  return levelProgress(xp).level;
}

export function xpForRound(summary: RoundSummary): number {
  const wins = summary.hands.filter((h) => isWinningOutcome(h.outcome)).length;
  return XP_BASE + XP_PER_WIN * wins + (summary.playerBlackjack ? XP_BLACKJACK : 0);
}

export interface PerkContext {
  before: Stats;
  after: Stats;
  /** The round just settled (null for non-round checks such as a refill). */
  summary: RoundSummary | null;
  rules: RulesConfig;
}

type PerkCheck = (ctx: PerkContext) => boolean;

const won = (o: RoundSummary['hands'][number]) => isWinningOutcome(o.outcome);

export const PERK_CONDITIONS: Readonly<Record<PerkId, PerkCheck>> = {
  lucky_streak: ({ after }) => after.currentStreak >= 5,
  card_shark: ({ after }) => after.blackjacks >= 10,
  iron_nerves: ({ summary }) => !!summary && summary.hands.some((h) => h.doubledOnHard11 && won(h)),
  scavenger: ({ after }) => after.refills >= 1,
  double_trouble: ({ summary }) => !!summary && summary.split && summary.hands.length >= 2 && summary.hands.every(won),
  high_roller: ({ summary }) => !!summary && summary.net > 0 && summary.baseBet === summary.maxBet,
  survivor: ({ after }) => after.roundsPlayed >= 100,
  calculated_risk: ({ summary }) => !!summary && summary.hands.some((h) => h.hitOnHard16 && won(h)),
  pack_mule: ({ summary }) => !!summary && summary.hands.some((h) => h.cards.length >= 5 && won(h)),
  comeback: ({ before, summary }) => !!summary && summary.net > 0 && before.lossStreak >= 5,
  insured: ({ summary }) => !!summary && summary.insurancePaid,
  nemesis: ({ after }) => after.dealerBusts >= 25,
};

/** Perks whose condition holds and that are not unlocked yet, in PERK_IDS order. */
export function evaluatePerks(ctx: PerkContext, unlocked: readonly PerkId[]): PerkId[] {
  return PERK_IDS.filter((id) => !unlocked.includes(id) && PERK_CONDITIONS[id](ctx));
}

export interface ProgressionUpdate {
  progression: Progression;
  xp: number;
  /** Each level reached (several when one gain crosses more than one threshold). */
  levelsGained: number[];
  newPerks: PerkId[];
}

export function applyProgression(prog: Progression, xpGain: number, ctx: PerkContext): ProgressionUpdate {
  const xp = prog.xp + Math.max(0, xpGain);
  const level = levelForXp(xp);
  const levelsGained: number[] = [];
  for (let l = prog.level + 1; l <= level; l++) levelsGained.push(l);
  const newPerks = evaluatePerks(ctx, prog.perks);
  return { progression: { xp, level: Math.max(level, prog.level), perks: [...prog.perks, ...newPerks] }, xp: xpGain, levelsGained, newPerks };
}
