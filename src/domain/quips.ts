// Dealer one-liners: only the category and index are picked here; the texts live in i18n.
import type { Rng } from './rng';
import type { RoundSummary } from './summary';

export type QuipCategory =
  | 'blackjack'
  | 'win'
  | 'lose'
  | 'bust'
  | 'push'
  | 'surrender'
  | 'dealerBust'
  | 'levelUp'
  | 'broke'
  | 'insuranceWin'
  | 'deal';

export const QUIP_CATEGORIES: readonly QuipCategory[] = [
  'blackjack',
  'win',
  'lose',
  'bust',
  'push',
  'surrender',
  'dealerBust',
  'levelUp',
  'broke',
  'insuranceWin',
  'deal',
];

export const QUIP_COUNT = 8;

export function isQuipCategory(value: unknown): value is QuipCategory {
  return typeof value === 'string' && (QUIP_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Index 0..QUIP_COUNT-1, never equal to `last`. Always consumes exactly one `rng.int(56)` call
 * whatever the category or `last`, so quips never shift the card stream.
 */
export function pickQuip(_category: QuipCategory, rng: Rng, last?: number): number {
  const r = rng.int(QUIP_COUNT * (QUIP_COUNT - 1));
  if (last === undefined || !Number.isInteger(last) || last < 0 || last >= QUIP_COUNT) return r % QUIP_COUNT;
  const i = r % (QUIP_COUNT - 1);
  return i >= last ? i + 1 : i;
}

/** The most notable category for a settled round. */
export function categoryForRound(summary: RoundSummary): QuipCategory {
  if (summary.playerBlackjack) return 'blackjack';
  if (summary.insurancePaid) return 'insuranceWin';
  if (summary.net > 0) return summary.dealerBust ? 'dealerBust' : 'win';
  if (summary.hands.every((h) => h.outcome === 'surrender')) return 'surrender';
  if (summary.net < 0) return summary.hands.some((h) => h.outcome === 'bust') ? 'bust' : 'lose';
  return 'push';
}
