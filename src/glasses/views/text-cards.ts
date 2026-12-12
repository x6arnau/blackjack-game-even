// Cards as text for the text-only layouts (image channel unhealthy), one card per line like the
// image cascades ('K♠' over '▒▒'), or inline ('K♠ 10◆ ▒▒') for split hand lines.
import { cardLabel, rankOf } from '../../domain/cards';
import type { TableCard } from '../sprites';
import { fitLine, getTextWidth, wrapText } from '../utils';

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

/**
 * One card per line, top to bottom in deal order. A hand with more cards than lines is spread
 * evenly, a few cards per line ('A♠ 2◆'); if those lines are too wide for the column, the suits
 * are dropped ('A A 2'): the totals only need the ranks, and no card is ever cut off.
 */
export function cardsColumn(cards: readonly TableCard[], px: number, lines: number): string {
  if (!cards.length) return ' ';
  const perLine = Math.ceil(cards.length / Math.max(1, lines));
  const rowsOf = (label: (c: TableCard) => string): string[] => {
    const rows: string[] = [];
    for (let i = 0; i < cards.length; i += perLine) rows.push(cards.slice(i, i + perLine).map(label).join(' '));
    return rows;
  };
  const full = rowsOf((c) => (c === null ? CARD_BACK_TEXT : cardLabel(c)));
  const rows = full.every((r) => getTextWidth(r) <= px) ? full : rowsOf((c) => (c === null ? CARD_BACK_TEXT : rankOf(c)));
  return rows.map((r) => fitLine(r, px)).join('\n');
}
