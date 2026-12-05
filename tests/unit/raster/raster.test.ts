import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { fnv1a, GreyRaster } from '../../../src/glasses/raster/grey-raster';
import { CARD_W, fanStep, renderHandRow, renderSplitImage, ROW_H, ROW_W, type RankCode, type SpriteCard } from '../../../src/glasses/raster/card-sprites';
import { EXPRESSIONS, renderDealtron, BOT_H, BOT_W } from '../../../src/glasses/raster/dealtron';
import { renderLogo, LOGO_H, LOGO_W } from '../../../src/glasses/raster/logo';
import { PERK_ART_IDS, renderPerkArt, PERK_H, PERK_W } from '../../../src/glasses/raster/perk-art';
import { textWidth } from '../../../src/glasses/raster/glyphs';

const RANKS: RankCode[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['S', 'H', 'D', 'C'] as const;
const ALL: SpriteCard[] = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));

function decode(bytes: number[]): PNG {
  return PNG.sync.read(Buffer.from(bytes));
}

describe('PNG encoding', () => {
  it('decodes to the raster size with level × 17 greys', () => {
    const r = new GreyRaster(20, 20);
    r.rect(0, 0, 5, 5, 15);
    r.put(10, 10, 7);
    const png = decode(r.toPng());
    expect(png.width).toBe(20);
    expect(png.height).toBe(20);
    expect(png.data[0]).toBe(255);
    expect(png.data[(10 * 20 + 10) * 4]).toBe(7 * 17);
    expect(png.data[(19 * 20 + 19) * 4]).toBe(0);
  });

  it('is deterministic (same bytes on re-render)', () => {
    expect(fnv1a(renderLogo().toPng())).toBe(fnv1a(renderLogo().toPng()));
    const row = [{ rank: 'A', suit: 'S' }, null] as SpriteCard[];
    expect(renderHandRow(row).toPng()).toEqual(renderHandRow(row).toPng());
  });
});

describe('card sprites', () => {
  it('draws every card face distinctly', () => {
    const hashes = new Set(ALL.map((c) => fnv1a(renderHandRow([c]).toPng())));
    expect(hashes.size).toBe(52);
  });

  it('keeps rows of 0–21 cards inside 288×56', () => {
    for (let n = 0; n <= 21; n++) {
      const cards = ALL.slice(0, n);
      const r = renderHandRow(cards);
      expect(r.width).toBe(ROW_W);
      expect(r.height).toBe(ROW_H);
      const step = fanStep(n, ROW_W - 4);
      if (n > 1) expect(2 + (n - 1) * step + CARD_W).toBeLessThanOrEqual(ROW_W);
      if (n > 0) expect(r.lit()).toBeGreaterThan(0);
    }
  });

  it('does not light the last 2 px of a full-width fan beyond the row', () => {
    const r = renderHandRow(ALL.slice(0, 8));
    for (let y = 0; y < ROW_H; y++) expect(r.get(ROW_W - 1, y)).toBe(0);
  });

  it('later cards occlude earlier ones (set mode)', () => {
    const lone = renderHandRow([{ rank: 'K', suit: 'H' }], { scanlines: false });
    const covered = renderHandRow([{ rank: 'K', suit: 'H' }, null], { scanlines: false });
    // A pixel of the K's face inside the strip covered by the back differs.
    let differs = false;
    for (let x = 34; x < 40 && !differs; x++) for (let y = 4; y < 50; y++) if (lone.get(x, y) !== covered.get(x, y)) differs = true;
    expect(differs).toBe(true);
  });

  it('dims inactive rows', () => {
    const full = renderHandRow([{ rank: '9', suit: 'C' }]);
    const dim = renderHandRow([{ rank: '9', suit: 'C' }], { dim: 0.5 });
    expect(Math.max(...dim.data)).toBeLessThan(Math.max(...full.data));
  });

  it('renders split images at 276×112', () => {
    const r = renderSplitImage([
      { cards: ALL.slice(0, 2), label: '1', active: true, dim: 1 },
      { cards: ALL.slice(2, 4), label: '3', active: false, dim: 0.5 },
    ]);
    expect([r.width, r.height]).toEqual([276, 112]);
  });

  it('keeps card PNGs small for BLE (< 3 KB per row)', () => {
    expect(renderHandRow(ALL.slice(0, 8)).toPng().length).toBeLessThan(3000);
  });
});

describe('art', () => {
  it('renders DEALTRON in every expression, all different', () => {
    const hashes = new Set(EXPRESSIONS.map((e) => {
      const r = renderDealtron(e);
      expect([r.width, r.height]).toEqual([BOT_W, BOT_H]);
      return fnv1a(r.toPng());
    }));
    expect(hashes.size).toBe(EXPRESSIONS.length);
  });

  it('renders the logo at 288×112', () => {
    const r = renderLogo();
    expect([r.width, r.height]).toEqual([LOGO_W, LOGO_H]);
    expect(r.toPng().length).toBeLessThan(4000);
  });

  it('renders every perk (unlocked distinct, plus a locked variant)', () => {
    const hashes = new Set(PERK_ART_IDS.map((id) => {
      const r = renderPerkArt(id, true);
      expect([r.width, r.height]).toEqual([PERK_W, PERK_H]);
      return fnv1a(r.toPng());
    }));
    expect(hashes.size).toBe(PERK_ART_IDS.length);
    expect(hashes.has(fnv1a(renderPerkArt('lucky_streak', false).toPng()))).toBe(false);
  });

  it('measures pixel-font text', () => {
    expect(textWidth('A')).toBe(5);
    expect(textWidth('21')).toBe(9);
    expect(textWidth('')).toBe(0);
  });
});
