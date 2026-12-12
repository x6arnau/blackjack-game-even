// Lifetime statistics. Hand counters are per hand; streaks are per round:
//   net > 0 -> winning round (streak + 1, loss streak reset)
//   net < 0 -> losing round (streak reset, loss streak + 1)
//   net = 0 -> neither extends nor breaks either streak.
// `losses` counts 'lose' and 'bust' hands (busts are also counted in `busts`); surrenders are
// counted only in `surrenders`.
import { isWinningOutcome, type RoundSummary } from './summary';

export interface Stats {
  roundsPlayed: number;
  handsPlayed: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  surrenders: number;
  busts: number;
  dealerBusts: number;
  doublesWon: number;
  splits: number;
  insuranceWins: number;
  biggestWin: number;
  bestStreak: number;
  currentStreak: number;
  lossStreak: number;
  peakCaps: number;
  refills: number;
}

export const STAT_KEYS: readonly (keyof Stats)[] = [
  'roundsPlayed',
  'handsPlayed',
  'wins',
  'losses',
  'pushes',
  'blackjacks',
  'surrenders',
  'busts',
  'dealerBusts',
  'doublesWon',
  'splits',
  'insuranceWins',
  'biggestWin',
  'bestStreak',
  'currentStreak',
  'lossStreak',
  'peakCaps',
  'refills',
];

export function emptyStats(peakCaps = 0): Stats {
  return {
    roundsPlayed: 0,
    handsPlayed: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    blackjacks: 0,
    surrenders: 0,
    busts: 0,
    dealerBusts: 0,
    doublesWon: 0,
    splits: 0,
    insuranceWins: 0,
    biggestWin: 0,
    bestStreak: 0,
    currentStreak: 0,
    lossStreak: 0,
    peakCaps,
    refills: 0,
  };
}

export function applyRound(stats: Stats, summary: RoundSummary): Stats {
  const s: Stats = { ...stats };
  s.roundsPlayed += 1;
  s.handsPlayed += summary.hands.length;
  for (const h of summary.hands) {
    switch (h.outcome) {
      case 'blackjack':
        s.wins += 1;
        s.blackjacks += 1;
        break;
      case 'win':
        s.wins += 1;
        break;
      case 'push':
        s.pushes += 1;
        break;
      case 'lose':
        s.losses += 1;
        break;
      case 'bust':
        s.losses += 1;
        s.busts += 1;
        break;
      case 'surrender':
        s.surrenders += 1;
        break;
    }
    if (h.doubled && isWinningOutcome(h.outcome)) s.doublesWon += 1;
  }
  if (summary.dealerBust) s.dealerBusts += 1;
  if (summary.split) s.splits += summary.hands.length - 1;
  if (summary.insurancePaid) s.insuranceWins += 1;
  if (summary.net > s.biggestWin) s.biggestWin = summary.net;
  if (summary.net > 0) {
    s.currentStreak += 1;
    s.lossStreak = 0;
  } else if (summary.net < 0) {
    s.currentStreak = 0;
    s.lossStreak += 1;
  }
  if (s.currentStreak > s.bestStreak) s.bestStreak = s.currentStreak;
  if (summary.capsAfter > s.peakCaps) s.peakCaps = summary.capsAfter;
  return s;
}

export function applyRefill(stats: Stats, capsAfter: number): Stats {
  return { ...stats, refills: stats.refills + 1, peakCaps: Math.max(stats.peakCaps, capsAfter) };
}
