import { getTextWidth } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import {
  alignRow,
  alignThree,
  centerLine,
  fitLine,
  fitLines,
  innerWidth,
  linesFor,
  truncateBytes,
  utf8Bytes,
  wrapText,
} from '../../../src/glasses/utils';

describe('byte helpers', () => {
  it('counts UTF-8 bytes', () => {
    expect(utf8Bytes('abc')).toBe(3);
    expect(utf8Bytes('·')).toBe(2);
    expect(utf8Bytes('♠')).toBe(3);
    expect(utf8Bytes('Ñ')).toBe(2);
  });

  it('truncates on code point boundaries and appends ...', () => {
    const s = 'TÚ: 18 SUAVE ♠♥♣◆ · APUESTA 50 CHAPAS';
    const cut = truncateBytes(s, 20);
    expect(utf8Bytes(cut)).toBeLessThanOrEqual(20);
    expect(cut.endsWith('...')).toBe(true);
    expect(truncateBytes('short', 63)).toBe('short');
    expect(utf8Bytes(truncateBytes('◆'.repeat(40), 63))).toBeLessThanOrEqual(63);
  });

  it('fitLine respects both the pixel width and the byte budget', () => {
    const line = fitLine('> DEALTRON SAYS: THE HOUSE ALWAYS WINS, WANDERER. ♠♥♣◆ A♠ 10◆ K♥ Q♣ J♠', 290, 63);
    expect(getTextWidth(line)).toBeLessThanOrEqual(290);
    expect(utf8Bytes(line)).toBeLessThanOrEqual(63);
  });
});

describe('box geometry', () => {
  it('innerWidth and linesFor subtract padding and border on both sides (27 px lines)', () => {
    expect(innerWidth(560, 4, 1)).toBe(550);
    expect(linesFor(66, 4, 1)).toBe(2);
    expect(linesFor(34, 3)).toBe(1);
    expect(linesFor(212, 8, 1)).toBe(7);
  });
});

describe('alignment', () => {
  it('alignRow puts the right part at the right edge and never overflows', () => {
    const row = alignRow('[ TABLE ]  STATS  PERKS', 'CAPS 1,250', 544);
    expect(getTextWidth(row)).toBeLessThanOrEqual(544);
    expect(getTextWidth(row)).toBeGreaterThan(520);
    const tight = alignRow('A VERY LONG HEADER THAT WILL NOT FIT IN THE WASTELAND TERMINAL WIDTH AT ALL', 'CAPS 1,250', 544);
    expect(getTextWidth(tight)).toBeLessThanOrEqual(544);
    expect(tight.endsWith('CAPS 1,250')).toBe(true);
    expect(alignRow('W21', '', 544)).toBe('W21');
  });

  it('alignThree and centerLine stay within the width', () => {
    expect(getTextWidth(alignThree('a', 'centre', 'b', 544))).toBeLessThanOrEqual(544);
    expect(getTextWidth(centerLine('WASTELAND 21', 544))).toBeLessThanOrEqual(544);
  });

  it('wrapText wraps words and cuts the last line with ...', () => {
    const lines = wrapText('Dealer stands on soft 17. Blackjack pays 3 to 2. Double on any two cards, split up to four hands.', 300, 2);
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(getTextWidth(l)).toBeLessThanOrEqual(300);
    expect(lines[1].endsWith('...')).toBe(true);
  });

  it('fitLines keeps at most maxLines, each within the width', () => {
    const out = fitLines(['one', 'two', 'three'], 100, 2).split('\n');
    expect(out).toEqual(['one', 'two']);
    const long = fitLines(['X'.repeat(200)], 100, 1);
    expect(getTextWidth(long)).toBeLessThanOrEqual(100);
  });
});
