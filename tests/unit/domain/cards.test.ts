import { describe, expect, it } from 'vitest';
import {
  cardLabel,
  cardPoints,
  decodeCards,
  encodeCards,
  isAce,
  isCard,
  isTenValue,
  makeCard,
  parseCard,
  parseCards,
  rankOf,
  suitOf,
} from '../../../src/domain/cards';

const ALL = Array.from({ length: 52 }, (_, i) => i);

describe('cards', () => {
  it('maps numbers to suit and rank', () => {
    expect(suitOf(0)).toBe('S');
    expect(rankOf(0)).toBe('A');
    expect(suitOf(13)).toBe('H');
    expect(suitOf(26)).toBe('D');
    expect(suitOf(39)).toBe('C');
    expect(rankOf(9)).toBe('10');
    expect(rankOf(10)).toBe('J');
    expect(rankOf(11)).toBe('Q');
    expect(rankOf(51)).toBe('K');
    expect(rankOf(1)).toBe('2');
    expect(rankOf(8)).toBe('9');
  });

  it('scores aces as 1 and faces as 10', () => {
    expect(cardPoints(makeCard('A', 'S'))).toBe(1);
    expect(cardPoints(makeCard('7', 'H'))).toBe(7);
    for (const r of ['10', 'J', 'Q', 'K'] as const) {
      expect(cardPoints(makeCard(r, 'C'))).toBe(10);
      expect(isTenValue(makeCard(r, 'C'))).toBe(true);
    }
    expect(isTenValue(makeCard('9', 'C'))).toBe(false);
    expect(isAce(makeCard('A', 'D'))).toBe(true);
  });

  it('labels with glasses-safe glyphs (◆, never ♦)', () => {
    expect(cardLabel(makeCard('A', 'S'))).toBe('A♠');
    expect(cardLabel(makeCard('10', 'D'))).toBe('10◆');
    expect(cardLabel(makeCard('K', 'H'))).toBe('K♥');
    expect(cardLabel(makeCard('7', 'C'))).toBe('7♣');
    for (const c of ALL) expect(cardLabel(c)).not.toContain('♦');
    expect(new Set(ALL.map(cardLabel)).size).toBe(52);
  });

  it('parses card text', () => {
    expect(parseCard('AS')).toBe(makeCard('A', 'S'));
    expect(parseCard('10H')).toBe(makeCard('10', 'H'));
    expect(parseCard('TS')).toBe(makeCard('10', 'S'));
    expect(parseCard('kd')).toBe(makeCard('K', 'D'));
    expect(parseCard('7C')).toBe(makeCard('7', 'C'));
    expect(parseCard('Q◆')).toBe(makeCard('Q', 'D'));
    for (const bad of ['', 'A', '1S', '11H', 'AX', 'ZZ', 'S']) expect(parseCard(bad)).toBeNull();
    for (const c of ALL) expect(parseCard(`${rankOf(c)}${suitOf(c)}`)).toBe(c);
    expect(parseCards('AS, 10H KD;7C')).toEqual([0, 22, 38, 45].map((x) => x));
    expect(parseCards('AS XX')).toBeNull();
  });

  it('round-trips the 1-char codec', () => {
    const enc = encodeCards(ALL);
    expect(enc).toHaveLength(52);
    expect(new Set(enc).size).toBe(52);
    expect(decodeCards(enc)).toEqual(ALL);
    const shoe = Array.from({ length: 312 }, (_, i) => (i * 7) % 52);
    expect(decodeCards(encodeCards(shoe))).toEqual(shoe);
    expect(decodeCards('')).toEqual([]);
    expect(decodeCards('AB!')).toBeNull();
  });

  it('isCard guards the range', () => {
    expect(isCard(0)).toBe(true);
    expect(isCard(51)).toBe(true);
    expect(isCard(52)).toBe(false);
    expect(isCard(-1)).toBe(false);
    expect(isCard(1.5)).toBe(false);
    expect(isCard('1')).toBe(false);
  });
});

describe('codec input validation', () => {
  it('encodeCards rejects anything that is not a card instead of writing "undefined"', () => {
    for (const bad of [52, -1, 1.5, NaN]) expect(() => encodeCards([0, bad])).toThrow(RangeError);
    expect(encodeCards([0, 51])).toBe('Az');
  });
});
