import { describe, expect, it } from 'vitest';
import { seededRng } from '../../../src/domain/rng';
import {
  createShoe,
  cutIndex,
  deserializeShoe,
  draw,
  needsShuffle,
  reshuffleExcluding,
  serializeShoe,
  shoeMatches,
  stackShoe,
} from '../../../src/domain/shoe';
import { cards } from './helpers';

function counts(list: readonly number[]): number[] {
  const c = new Array(52).fill(0);
  for (const x of list) c[x]++;
  return c;
}

describe('shoe', () => {
  it('has 312 cards with each card exactly 6 times', () => {
    const shoe = createShoe(6, 0.75, seededRng(1));
    expect(shoe.cards).toHaveLength(312);
    expect(counts(shoe.cards).every((n) => n === 6)).toBe(true);
    expect(shoe.pos).toBe(0);
    expect(shoe.cut).toBe(234);
    expect(shoeMatches(shoe, 6)).toBe(true);
    expect(shoeMatches(shoe, 2)).toBe(false);
  });

  it('shuffles deterministically with a seed and differently across seeds', () => {
    expect(createShoe(6, 0.75, seededRng(5)).cards).toEqual(createShoe(6, 0.75, seededRng(5)).cards);
    expect(createShoe(6, 0.75, seededRng(5)).cards).not.toEqual(createShoe(6, 0.75, seededRng(6)).cards);
    const single = createShoe(1, 0.75, seededRng(3));
    expect([...single.cards].sort((a, b) => a - b)).toEqual(Array.from({ length: 52 }, (_, i) => i));
  });

  it('draw is immutable and advances pos', () => {
    const shoe = createShoe(1, 0.75, seededRng(2));
    const before = [...shoe.cards];
    const r = draw(shoe);
    expect(r.card).toBe(shoe.cards[0]);
    expect(r.shoe.pos).toBe(1);
    expect(shoe.pos).toBe(0);
    expect(shoe.cards).toEqual(before);
    expect(r.reshuffled).toBe(false);
  });

  it('needsShuffle once pos reaches the cut', () => {
    const shoe = createShoe(6, 0.75, seededRng(2));
    expect(needsShuffle({ ...shoe, pos: 233 })).toBe(false);
    expect(needsShuffle({ ...shoe, pos: 234 })).toBe(true);
    expect(cutIndex(52, 0.75)).toBe(39);
  });

  it('rebuilds without the table cards when exhausted', () => {
    const shoe = createShoe(1, 0.75, seededRng(4));
    const empty = { ...shoe, pos: 52 };
    const table = cards('AS KH 5D');
    const r = draw(empty, { rng: seededRng(9), decks: 1, onTable: table });
    expect(r.reshuffled).toBe(true);
    expect(r.shoe.cards).toHaveLength(49);
    expect(r.shoe.pos).toBe(1);
    expect(r.shoe.cut).toBe(0);
    expect(needsShuffle(r.shoe)).toBe(true);
    for (const c of table) expect(r.shoe.cards).not.toContain(c);
    const fresh = reshuffleExcluding(6, table, seededRng(1));
    const cc = counts([...fresh.cards, ...table]);
    expect(cc.every((n) => n === 6)).toBe(true);
  });

  it('stackShoe puts cards on top and keeps the composition', () => {
    const shoe = { ...createShoe(6, 0.75, seededRng(8)), pos: 10 };
    const stack = cards('AS KH 5D AS');
    const s = stackShoe(shoe, stack);
    expect(s.cards).toHaveLength(312);
    expect(s.cards.slice(10, 14)).toEqual(stack);
    expect(s.cards.slice(0, 10)).toEqual(shoe.cards.slice(0, 10));
    expect(counts(s.cards).every((n) => n === 6)).toBe(true);
    expect(s.pos).toBe(10);
    expect(s.cut).toBe(shoe.cut);
  });

  it('stackShoe near the end takes missing copies from the dealt part', () => {
    const shoe = { ...createShoe(1, 0.75, seededRng(8)), pos: 50 };
    const stack = cards('AS KH 5D');
    const s = stackShoe(shoe, stack);
    expect(s.cards).toHaveLength(52);
    expect(counts(s.cards).every((n) => n === 1)).toBe(true);
    expect(s.cards.slice(s.pos, s.pos + 3)).toEqual(stack);
    expect(s.pos).toBeLessThanOrEqual(50);
  });

  it('serialises with the card codec', () => {
    const shoe = { ...createShoe(6, 0.75, seededRng(8)), pos: 17 };
    const ser = serializeShoe(shoe);
    expect(ser.cards).toHaveLength(312);
    expect(deserializeShoe(JSON.parse(JSON.stringify(ser)))).toEqual(shoe);
    expect(deserializeShoe({ cards: '!!', pos: 0, cut: 0 })).toBeNull();
    expect(deserializeShoe({ cards: ser.cards, pos: 400, cut: 1 })).toBeNull();
    expect(deserializeShoe({ cards: ser.cards, pos: 1, cut: -1 })).toBeNull();
    expect(deserializeShoe(null)).toBeNull();
  });
});

describe('stackShoe keeps the shoe length', () => {
  it('a duplicate the shoe cannot hold replaces an undealt card instead of growing the shoe', () => {
    const shoe = createShoe(1, 0.75, seededRng(8));
    const stack = cards('8S 9H 8S 7C');
    const s = stackShoe(shoe, stack);
    expect(s.cards).toHaveLength(52);
    expect(shoeMatches(s, 1)).toBe(true);
    expect(s.cards.slice(s.pos, s.pos + 4)).toEqual(stack);
    expect(counts(s.cards)[cards('8S')[0]]).toBe(2);
  });

  it('a stack longer than the shoe is cut to the shoe length', () => {
    const shoe = createShoe(1, 0.75, seededRng(8));
    const s = stackShoe(shoe, new Array(60).fill(cards('AS')[0]));
    expect(s.cards).toHaveLength(52);
    expect(s.pos).toBe(0);
  });
});
