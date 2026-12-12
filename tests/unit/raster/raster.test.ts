import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { fnv1a, GreyRaster } from '../../../src/glasses/raster/grey-raster';
import {
  CARD_H,
  CARD_W,
  CASCADE_H,
  CASCADE_W,
  cascadeSteps,
  drawTableCard,
  FULL_INDEX_STEP,
  HEADER_H,
  MAX_DX,
  MAX_DY,
  renderCascade,
  renderSplitColumns,
  SPLIT_COL_W,
  SPLIT_W,
  type RankCode,
  type SpriteCard,
} from '../../../src/glasses/raster/card-sprites';
import { EXPRESSIONS, renderDealtron, BOT_H, BOT_W } from '../../../src/glasses/raster/dealtron';
import { renderLogo, LOGO_H, LOGO_W } from '../../../src/glasses/raster/logo';
import { PERK_ART_IDS, renderPerkArt, PERK_H, PERK_W } from '../../../src/glasses/raster/perk-art';
import { textWidth } from '../../../src/glasses/raster/glyphs';

const RANKS: RankCode[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['S', 'H', 'D', 'C'] as const;
const ALL: SpriteCard[] = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));

/** Rows of the full corner index: a scale-2 rank (14 px) one pixel under the card's top edge. */
const INDEX_ROWS = 15;

function decode(bytes: number[]): PNG {
  return PNG.sync.read(Buffer.from(bytes));
}

/** Bounding box of the lit pixels (null when nothing is lit). */
function litBox(r: GreyRaster): { x0: number; y0: number; x1: number; y1: number } | null {
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (r.get(x, y) === 0) continue;
      box = box
        ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) }
        : { x0: x, y0: y, x1: x, y1: y };
    }
  }
  return box;
}

/** Pixels of the region (x, y, w, h), row by row. */
function region(r: GreyRaster, x: number, y: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) out.push(r.get(xx, yy));
  return out;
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
    const hand = [{ rank: 'A', suit: 'S' }, null] as SpriteCard[];
    expect(renderCascade(hand).toPng()).toEqual(renderCascade(hand).toPng());
    const cell = { cards: hand, label: '1', active: true, dim: 1, value: '11', bet: 10 };
    expect(renderSplitColumns([cell, null]).toPng()).toEqual(renderSplitColumns([cell, null]).toPng());
  });
});

describe('card cascade', () => {
  it('draws every card face distinctly (52 faces, full and compact index)', () => {
    const faces = new Set(ALL.map((c) => fnv1a(renderCascade([c]).toPng())));
    expect(faces.size).toBe(52);
    // Six cards cascade below FULL_INDEX_STEP: the covered first card keeps only its compact index,
    // still enough to tell all 52 apart.
    expect(cascadeSteps(6, CASCADE_W, CASCADE_H).dy).toBeLessThan(FULL_INDEX_STEP);
    const covered = new Set(ALL.map((c) => fnv1a(renderCascade([c, null, null, null, null, null]).toPng())));
    expect(covered.size).toBe(52);
  });

  it('cascades of 1–12 cards stay inside 100×144, each card lower and to the right', () => {
    expect([CARD_W, CARD_H]).toEqual([56, 78]);
    expect([CASCADE_W, CASCADE_H]).toEqual([100, 144]);
    for (let n = 1; n <= 12; n++) {
      const { dx, dy } = cascadeSteps(n, CASCADE_W, CASCADE_H);
      expect(dx, `n=${n}`).toBeLessThanOrEqual(MAX_DX);
      expect(dy, `n=${n}`).toBeLessThanOrEqual(MAX_DY);
      if (n > 1) {
        expect(dx, `n=${n}`).toBeGreaterThan(0);
        expect(dy, `n=${n}`).toBeGreaterThan(0);
      }
      // The last card's box ends inside the image.
      expect(2 + (n - 1) * dx + CARD_W, `n=${n}`).toBeLessThanOrEqual(CASCADE_W);
      expect(2 + (n - 1) * dy + CARD_H, `n=${n}`).toBeLessThanOrEqual(CASCADE_H);
      const r = renderCascade(ALL.slice(0, n), { scanlines: false });
      expect([r.width, r.height]).toEqual([CASCADE_W, CASCADE_H]);
      const box = litBox(r)!;
      expect(box, `n=${n}`).not.toBeNull();
      expect(box.x0).toBeGreaterThanOrEqual(2);
      expect(box.y0).toBeGreaterThanOrEqual(2);
      expect(box.x1, `n=${n}`).toBeLessThan(2 + (n - 1) * dx + CARD_W);
      expect(box.y1, `n=${n}`).toBeLessThan(2 + (n - 1) * dy + CARD_H);
    }
    // Roomy when there is room: two cards use the largest steps.
    expect(cascadeSteps(2, CASCADE_W, CASCADE_H)).toEqual({ dx: MAX_DX, dy: MAX_DY });
    expect(cascadeSteps(1, CASCADE_W, CASCADE_H)).toEqual({ dx: 0, dy: 0 });
  });

  it('an empty hand shows a dotted slot, not a black image', () => {
    const r = renderCascade([], { scanlines: false });
    expect(r.lit()).toBeGreaterThan(0);
    expect(r.lit()).toBeLessThan(CARD_W + CARD_H);
  });

  it('with dy ≥ FULL_INDEX_STEP every covered card keeps its whole top index in view', () => {
    let checked = 0;
    for (const header of [false, true]) {
      const top = header ? HEADER_H : 0;
      for (let n = 2; n <= 12; n++) {
        const { dx, dy } = cascadeSteps(n, CASCADE_W, CASCADE_H - top);
        if (dy < FULL_INDEX_STEP) continue;
        const cards = ALL.slice(13, 13 + n); // hearts: A, 2, 3, … (the 10 has the widest index)
        const r = renderCascade(cards, { scanlines: false, dealerValue: header ? '' : undefined });
        for (let i = 0; i < n - 1; i++) {
          const x = 2 + i * dx;
          const y = top + 2 + i * dy;
          // The same card alone, full index, at the same spot.
          const lone = new GreyRaster(CASCADE_W, CASCADE_H);
          drawTableCard(lone, cards[i], x, y);
          const want = region(lone, x + 1, y + 1, CARD_W - 2, INDEX_ROWS - 1);
          expect(want.some((v) => v > 0)).toBe(true);
          expect(region(r, x + 1, y + 1, CARD_W - 2, INDEX_ROWS - 1), `header=${header} n=${n} card ${i}`).toEqual(want);
          checked++;
        }
      }
    }
    // 2–5 cards on the TABLE cascade, 2–3 under the SPLIT dealer header.
    expect(checked).toBe(1 + 2 + 3 + 4 + 1 + 2);
    expect(FULL_INDEX_STEP).toBeGreaterThanOrEqual(INDEX_ROWS);
  });

  it('later cards occlude earlier ones (set mode)', () => {
    const k: SpriteCard = { rank: 'K', suit: 'H' };
    const lone = renderCascade([k], { scanlines: false });
    const covered = renderCascade([k, null], { scanlines: false });
    const { dx, dy } = cascadeSteps(2, CASCADE_W, CASCADE_H);
    const x = 2 + dx;
    const y = 2 + dy;
    // Inside the second card's box only the back shows: the K's face is hidden, not blended.
    const back = new GreyRaster(CASCADE_W, CASCADE_H);
    drawTableCard(back, null, x, y);
    const inner = (r: GreyRaster) => region(r, x + 1, y + 1, CARD_W - 2, CARD_H - 2);
    expect(inner(covered)).toEqual(inner(back));
    expect(inner(lone)).not.toEqual(inner(back));
    // The first card's top index is unchanged.
    expect(region(covered, 3, 3, CARD_W - 2, INDEX_ROWS - 1)).toEqual(region(lone, 3, 3, CARD_W - 2, INDEX_ROWS - 1));
  });

  it('dims settled / inactive hands', () => {
    const full = renderCascade([{ rank: '9', suit: 'C' }]);
    const dim = renderCascade([{ rank: '9', suit: 'C' }], { dim: 0.5 });
    expect(Math.max(...dim.data)).toBeLessThan(Math.max(...full.data));
  });

  it('split mode draws the dealer total above the cascade (cards start under the header)', () => {
    const cards: SpriteCard[] = [{ rank: '10', suit: 'S' }, { rank: '7', suit: 'D' }];
    const plain = renderCascade(cards, { scanlines: false });
    const header = renderCascade(cards, { scanlines: false, dealerValue: '17' });
    expect([header.width, header.height]).toEqual([CASCADE_W, CASCADE_H]);
    const blank = renderCascade(cards, { scanlines: false, dealerValue: '' });
    // The cards move down by the header, otherwise unchanged (same steps for two cards).
    expect(region(header, 0, HEADER_H, CASCADE_W, CASCADE_H - HEADER_H)).toEqual(region(plain, 0, 0, CASCADE_W, CASCADE_H - HEADER_H));
    // A clear 2-px gap between the header and the first card's top edge.
    expect(region(header, 0, HEADER_H, CASCADE_W, 2).every((v) => v === 0)).toBe(true);
    // The total is right-aligned at scale 2 (14 px tall) in the header's right half; '' draws none.
    const right = (r: GreyRaster) => region(r, CASCADE_W / 2, 0, CASCADE_W / 2, HEADER_H);
    expect(right(blank).every((v) => v === 0)).toBe(true);
    const rows = new Set<number>();
    for (let y = 0; y < HEADER_H; y++) for (let x = CASCADE_W / 2; x < CASCADE_W; x++) if (header.get(x, y) > 0) rows.add(y);
    expect(rows.size).toBe(14);
    expect(right(renderCascade(cards, { scanlines: false, dealerValue: '20' }))).not.toEqual(right(header));
  });

  it('renders split images at 226×144 (two 113-px hand columns)', () => {
    const r = renderSplitColumns([
      { cards: ALL.slice(0, 2), label: '1', active: true, dim: 1 },
      { cards: ALL.slice(2, 4), label: '2', active: false, dim: 0.3 },
    ]);
    expect([r.width, r.height]).toEqual([SPLIT_W, CASCADE_H]);
    expect(SPLIT_COL_W * 2).toBeLessThanOrEqual(SPLIT_W);
    // A null cell leaves its column empty.
    const one = renderSplitColumns([{ cards: ALL.slice(0, 2), label: '3', active: false, dim: 1 }, null], false);
    expect(region(one, SPLIT_COL_W, 0, SPLIT_W - SPLIT_COL_W, CASCADE_H).every((v) => v === 0)).toBe(true);
    expect(litBox(one)!.x1).toBeLessThan(SPLIT_COL_W);
  });

  it('keeps card PNGs small for BLE (< 3 KB per hand image)', () => {
    expect(renderCascade(ALL.slice(0, 8)).toPng().length).toBeLessThan(3000);
    expect(renderCascade(ALL.slice(0, 3), { dealerValue: '21' }).toPng().length).toBeLessThan(3000);
    const cell = (label: string, active: boolean) => ({ cards: ALL.slice(0, 4), label, active, dim: active ? 1 : 0.3, value: '18', bet: 500 });
    expect(renderSplitColumns([cell('1', true), cell('2', false)]).toPng().length).toBeLessThan(3000);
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
