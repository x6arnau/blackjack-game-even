// The shoe: the full ordered card list plus the next index and the cut index. Immutable: draw()
// returns a new ShoeState that shares the (never mutated) cards array.
import { CARDS_PER_DECK, decodeCards, encodeCards, type Card } from './cards';
import type { Rng } from './rng';

export interface ShoeState {
  cards: Card[];
  /** Index of the next card to deal. */
  pos: number;
  /** Cut card index: once pos >= cut the next deal reshuffles. */
  cut: number;
}

export function cutIndex(length: number, penetration: number): number {
  return Math.max(1, Math.min(length, Math.round(length * penetration)));
}

export function shuffleInPlace(cards: Card[], rng: Rng): Card[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = cards[i];
    cards[i] = cards[j];
    cards[j] = t;
  }
  return cards;
}

function fullDecks(decks: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < decks; d++) for (let c = 0; c < CARDS_PER_DECK; c++) cards.push(c);
  return cards;
}

export function createShoe(decks: number, penetration: number, rng: Rng): ShoeState {
  const cards = shuffleInPlace(fullDecks(decks), rng);
  return { cards, pos: 0, cut: cutIndex(cards.length, penetration) };
}

export function needsShuffle(shoe: ShoeState): boolean {
  return shoe.pos >= shoe.cut;
}

export function cardsLeft(shoe: ShoeState): number {
  return Math.max(0, shoe.cards.length - shoe.pos);
}

/**
 * Whether the shoe holds `decks` decks (else the next deal rebuilds it). A penetration change
 * only takes effect at the next regular shuffle.
 */
export function shoeMatches(shoe: ShoeState, decks: number): boolean {
  return shoe.cards.length === decks * CARDS_PER_DECK;
}

/**
 * Fresh shuffled shoe of `decks` decks minus the cards on the table (one copy each), used when the
 * shoe runs out mid-round. Its cut is 0, so the next deal reshuffles a complete shoe.
 */
export function reshuffleExcluding(decks: number, onTable: readonly Card[], rng: Rng): ShoeState {
  const pool = fullDecks(decks);
  for (const c of onTable) {
    const i = pool.indexOf(c);
    if (i >= 0) pool.splice(i, 1);
  }
  const cards = shuffleInPlace(pool.length > 0 ? pool : fullDecks(decks), rng);
  return { cards, pos: 0, cut: 0 };
}

export interface ShoeRefill {
  rng: Rng;
  decks: number;
  onTable: readonly Card[];
}

export interface DrawResult {
  card: Card;
  shoe: ShoeState;
  /** True when the shoe ran out and was rebuilt without the table cards. */
  reshuffled: boolean;
}

/**
 * Deals the next card. If the shoe is exhausted it is rebuilt with `refill` (excluding table
 * cards); without `refill` it wraps around to the first card (only reachable in dev misuse).
 */
export function draw(shoe: ShoeState, refill?: ShoeRefill): DrawResult {
  if (shoe.pos < shoe.cards.length) {
    return { card: shoe.cards[shoe.pos], shoe: { ...shoe, pos: shoe.pos + 1 }, reshuffled: false };
  }
  if (refill) {
    const fresh = reshuffleExcluding(refill.decks, refill.onTable, refill.rng);
    return { card: fresh.cards[0], shoe: { ...fresh, pos: 1 }, reshuffled: true };
  }
  return { card: shoe.cards[0], shoe: { ...shoe, pos: 1 }, reshuffled: true };
}

/**
 * Puts `stack` on top of the undealt cards (next deal order: player, dealer up, player, dealer
 * hole, then hits). The shoe length never changes, so the next deal keeps the stack instead of
 * rebuilding a "wrong-sized" shoe. For each stacked card one matching copy is removed from the
 * rest; when no undealt copy is left a dealt copy is taken (pos moves back); when the shoe holds
 * no spare copy at all (e.g. 8S 8S in one deck) the bottom undealt card is replaced instead, so
 * the composition changes slightly. A stack longer than the shoe is cut to the shoe length.
 * Dev/test only.
 */
export function stackShoe(shoe: ShoeState, input: readonly Card[]): ShoeState {
  const stack = input.slice(0, shoe.cards.length);
  const dealt = shoe.cards.slice(0, shoe.pos);
  const rest = shoe.cards.slice(shoe.pos);
  for (const c of stack) {
    const i = rest.indexOf(c);
    if (i >= 0) {
      rest.splice(i, 1);
      continue;
    }
    // No undealt copy left: take one from the already dealt part (pos moves back by one).
    const j = dealt.lastIndexOf(c);
    if (j >= 0) {
      dealt.splice(j, 1);
      continue;
    }
    // No spare copy anywhere: drop the bottom undealt card (else the oldest dealt one).
    if (rest.length > 0) rest.pop();
    else dealt.shift();
  }
  const cards = [...dealt, ...stack, ...rest];
  return { cards, pos: dealt.length, cut: Math.min(shoe.cut, cards.length) };
}

export interface SerializedShoe {
  cards: string;
  pos: number;
  cut: number;
}

export function serializeShoe(shoe: ShoeState): SerializedShoe {
  return { cards: encodeCards(shoe.cards), pos: shoe.pos, cut: shoe.cut };
}

export function deserializeShoe(value: unknown): ShoeState | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.cards !== 'string') return null;
  const cards = decodeCards(v.cards);
  if (!cards || cards.length === 0) return null;
  const pos = v.pos;
  const cut = v.cut;
  if (typeof pos !== 'number' || !Number.isInteger(pos) || pos < 0 || pos > cards.length) return null;
  if (typeof cut !== 'number' || !Number.isInteger(cut) || cut < 0 || cut > cards.length) return null;
  return { cards, pos, cut };
}
