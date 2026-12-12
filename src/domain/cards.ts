// Cards are plain numbers 0..51 so the shoe and the save stay compact:
//   suit = Math.floor(card / 13)  -> 0 S, 1 H, 2 D, 3 C
//   rank index = card % 13        -> 0 'A', 1..8 '2'..'9', 9 '10', 10 'J', 11 'Q', 12 'K'
// Labels use ◆ (U+25C6) for diamonds: the glasses font has no ♦ (U+2666).

export type Card = number;
export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Glyph per suit, safe for the glasses font (◆ instead of ♦). */
export const SUIT_GLYPHS: Readonly<Record<Suit, string>> = { S: '♠', H: '♥', D: '◆', C: '♣' };

export const CARDS_PER_DECK = 52;

export function isCard(value: unknown): value is Card {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < CARDS_PER_DECK;
}

export function makeCard(rank: Rank, suit: Suit): Card {
  return SUITS.indexOf(suit) * 13 + RANKS.indexOf(rank);
}

/** 0 = ace, 1..8 = two..nine, 9 = ten, 10 = jack, 11 = queen, 12 = king. */
export function rankIndex(card: Card): number {
  return card % 13;
}

export function rankOf(card: Card): Rank {
  return RANKS[card % 13];
}

export function suitOf(card: Card): Suit {
  return SUITS[Math.floor(card / 13)];
}

/** Blackjack points with the ace counted as 1 (hand.ts promotes one ace to 11). */
export function cardPoints(card: Card): number {
  const r = card % 13;
  return r >= 9 ? 10 : r + 1;
}

export function isAce(card: Card): boolean {
  return card % 13 === 0;
}

export function isTenValue(card: Card): boolean {
  return card % 13 >= 9;
}

/** e.g. 'A♠', '10◆', 'K♥', '7♣'. */
export function cardLabel(card: Card): string {
  return `${rankOf(card)}${SUIT_GLYPHS[suitOf(card)]}`;
}

const SUIT_INPUT: Record<string, Suit> = { S: 'S', H: 'H', D: 'D', C: 'C', '♠': 'S', '♥': 'H', '◆': 'D', '♦': 'D', '♣': 'C' };

/**
 * Parses 'AS', '10H', 'KD', '7C', 'TS' (case-insensitive; suit glyphs accepted too).
 * Returns null for anything else. Dev/test helper for stacking the shoe.
 */
export function parseCard(text: string): Card | null {
  const s = text.trim().toUpperCase();
  if (s.length < 2) return null;
  const suit = SUIT_INPUT[s.slice(-1)];
  if (!suit) return null;
  let rank = s.slice(0, -1);
  if (rank === 'T') rank = '10';
  const ri = RANKS.indexOf(rank as Rank);
  if (ri < 0) return null;
  return SUITS.indexOf(suit) * 13 + ri;
}

/** Parses a list separated by spaces, commas or semicolons ('AS,10H KD'); null if any item is invalid. */
export function parseCards(text: string): Card[] | null {
  const parts = text.split(/[\s,;]+/).filter((p) => p.length > 0);
  const out: Card[] = [];
  for (const p of parts) {
    const c = parseCard(p);
    if (c === null) return null;
    out.push(c);
  }
  return out;
}

/** One character per card (52-symbol alphabet). */
export const CARD_CODEC_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Throws RangeError on anything that is not a card 0..51 (never writes a bogus shoe). */
export function encodeCards(cards: readonly Card[]): string {
  let out = '';
  for (const c of cards) {
    if (!isCard(c)) throw new RangeError(`encodeCards: invalid card ${String(c)}`);
    out += CARD_CODEC_ALPHABET[c];
  }
  return out;
}

/** Inverse of encodeCards; null when the string holds a character outside the alphabet. */
export function decodeCards(text: string): Card[] | null {
  if (typeof text !== 'string') return null;
  const out: Card[] = [];
  for (const ch of text) {
    const c = CARD_CODEC_ALPHABET.indexOf(ch);
    if (c < 0) return null;
    out.push(c);
  }
  return out;
}
