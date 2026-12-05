// Cards as text for the text-only layouts (image channel unhealthy): 'K♠ 10◆ ▒▒'.
import { cardLabel } from '../../domain/cards';
import type { TableCard } from '../sprites';
import { wrapText } from '../utils';

/** Face-down card. */
export const CARD_BACK_TEXT = '▒▒';

export function cardsText(cards: readonly TableCard[]): string {
  return cards.map((c) => (c === null ? CARD_BACK_TEXT : cardLabel(c))).join(' ');
}

/** Cards wrapped into at most `lines` lines of `px` (a long hand never overflows its box). */
export function cardsBlock(cards: readonly TableCard[], px: number, lines: number, prefix = ''): string {
  const text = `${prefix}${cardsText(cards)}`;
  if (!text.trim()) return ' ';
  return wrapText(text, px, lines).join('\n');
}
