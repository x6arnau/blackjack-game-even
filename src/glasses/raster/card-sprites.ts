// Playing-card sprites and hand rows. A card is 38×52 px; a hand row is 288×56 with the cards
// fanned left to right (overlapping, later cards on top). Rows of 13+ cards switch to a compact
// face so up to 21 cards fit. Everything is original pixel art drawn with raster primitives.
import { GreyRaster, type Level } from './grey-raster';
import { drawText, SUIT_SPRITES, textWidth, type SuitCode } from './glyphs';
import { scanlines } from './fx';

export type RankCode = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
/** A face-up card, or `null` for a face-down card (the back). */
export type SpriteCard = { rank: RankCode; suit: SuitCode } | null;

export const CARD_W = 38;
export const CARD_H = 52;
export const ROW_W = 288;
export const ROW_H = 56;
const CARD_Y = 2;

const BORDER: Level = 9;
// Black body: crisp outline cards (best rank contrast); `set` still hides the card underneath.
const BODY: Level = 0;
const INK: Level = 15;
const PIP: Level = 12;
const FACE_FRAME: Level = 5;

// Narrow "1" so "10" fits the corner like the other ranks.
const ONE_NARROW = ['#.', '##', '#.', '#.', '#.', '#.', '#.'].map((r) => r.split('').reverse().join(''));

const CROWN_K = ['#..#..#', '##.#.##', '#######', '#######', '.#####.'];
const CROWN_Q = ['.#.#.#.', '.#####.', '#######', '#######', '.#####.'];
const HELM_J = ['.#####.', '#######', '##...##', '#######', '.##.##.'];

/** Card body and border, corners cut by one pixel. `set` so the card hides what is under it. */
function cardShell(r: GreyRaster, x: number, y: number, w = CARD_W, h = CARD_H): void {
  r.rect(x + 1, y + 1, w - 2, h - 2, BODY, 'set');
  r.rect(x + 1, y, w - 2, 1, BORDER, 'set');
  r.rect(x + 1, y + h - 1, w - 2, 1, BORDER, 'set');
  r.rect(x, y + 1, 1, h - 2, BORDER, 'set');
  r.rect(x + w - 1, y + 1, 1, h - 2, BORDER, 'set');
}

function drawRank(r: GreyRaster, rank: RankCode, x: number, y: number, scale: number): void {
  if (rank === '10') {
    r.blit(ONE_NARROW, x, y, INK, scale);
    drawText(r, '0', x + 3 * scale, y, INK, scale);
  } else {
    drawText(r, rank, x, y, INK, scale);
  }
}

/** Full card face at (x, y). */
export function drawCard(r: GreyRaster, card: SpriteCard, x: number, y: number): void {
  if (card === null) {
    drawBack(r, x, y);
    return;
  }
  cardShell(r, x, y);
  drawRank(r, card.rank, x + 4, y + 4, 2);
  r.blit(SUIT_SPRITES[card.suit], x + 4, y + 21, INK);
  // Pips and face art stay inside x+0..29: the strip that stays visible when the next card
  // overlaps this one (fan step ≤ 30).
  if (card.rank === 'A') {
    r.blit(SUIT_SPRITES[card.suit], x + 9, y + 28, PIP, 3);
  } else if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') {
    const crest = card.rank === 'K' ? CROWN_K : card.rank === 'Q' ? CROWN_Q : HELM_J;
    r.frame(x + 11, y + 29, 19, 19, FACE_FRAME);
    r.blit(crest, x + 14, y + 31, PIP, 2);
    r.hline(x + 14, x + 26, y + 43, FACE_FRAME);
    r.blit(SUIT_SPRITES[card.suit], x + 24, y + 4, FACE_FRAME);
  } else {
    r.blit(SUIT_SPRITES[card.suit], x + 13, y + 32, PIP, 2);
  }
}

/** Compact face (rows of 13+ cards): rank and suit only, readable in a 12-px sliver. */
function drawCompactCard(r: GreyRaster, card: SpriteCard, x: number, y: number): void {
  if (card === null) {
    drawBack(r, x, y);
    return;
  }
  cardShell(r, x, y);
  drawRank(r, card.rank, x + 2, y + 3, 1);
  r.blit(SUIT_SPRITES[card.suit], x + 2, y + 12, INK);
}

/** Face-down card: diamond lattice in a double frame, original "21" monogram. */
export function drawBack(r: GreyRaster, x: number, y: number): void {
  cardShell(r, x, y);
  r.frame(x + 3, y + 3, CARD_W - 6, CARD_H - 6, 6);
  for (let yy = y + 5; yy < y + CARD_H - 5; yy++) {
    for (let xx = x + 5; xx < x + CARD_W - 5; xx++) {
      const a = xx - x;
      const b = yy - y;
      if ((a + b) % 6 === 0 || (((a - b) % 6) + 6) % 6 === 0) r.put(xx, yy, 3);
    }
  }
  r.rect(x + 9, y + 20, 20, 11, 0, 'set');
  r.frame(x + 9, y + 20, 20, 11, 8);
  drawText(r, '21', x + 19, y + 22, 13, 1, 'center');
}

export interface RowOptions {
  /** Dims the cards (inactive / settled split hands). 1 = full brightness. */
  dim?: number;
  /** CRT scanlines (setting, default on). */
  scanlines?: boolean;
  /** Width of the row (288, or a narrower table row). */
  width?: number;
}

/** Horizontal step between card left edges for `n` cards in `avail` px. */
export function fanStep(n: number, avail: number): number {
  if (n <= 1) return 0;
  return Math.min(30, Math.floor((avail - CARD_W) / (n - 1)));
}

/** Cards fanned from `x0` in `avail` px (compact faces once the overlap gets too tight). */
function drawFan(r: GreyRaster, cards: readonly SpriteCard[], x0: number, avail: number): void {
  const step = fanStep(cards.length, avail);
  const compact = cards.length > 1 && step < 22;
  cards.forEach((card, i) => {
    const x = x0 + i * step;
    if (compact) drawCompactCard(r, card, x, CARD_Y);
    else drawCard(r, card, x, CARD_Y);
  });
}

/** A hand row (288×56 by default): cards fanned from the left. */
export function renderHandRow(cards: readonly SpriteCard[], opts: RowOptions = {}): GreyRaster {
  const width = opts.width ?? ROW_W;
  const r = new GreyRaster(width, ROW_H);
  if (cards.length === 0) drawSlots(r, 2, 2);
  drawFan(r, cards, 2, width - 4);
  if (opts.dim !== undefined && opts.dim < 1) r.dim(opts.dim);
  if (opts.scanlines ?? true) scanlines(r);
  return r;
}

// ─────────────────────────── split cells ───────────────────────────

/**
 * One split hand (276×56):  ▶ [1]  cards…                 18
 *                                                     ◎◎ 20
 * The active hand gets a ▶ marker and an inverted number box at full brightness; the others show
 * a plain number, and their cards are dimmed. The right block carries the hand's total (its signed
 * net once settled) and its stake after a bottle-cap icon (two caps = doubled), so every hand reads
 * without the hint line. Numbers and icons only: the art is language-free.
 */
export interface SplitCellArt {
  cards: readonly SpriteCard[];
  label: string;
  active: boolean;
  /** 1 = full brightness; inactive hands ≈ 0.3 (survives the hardware's bright-level clamp). */
  dim: number;
  /** Total while playing, signed net once settled ('18', '+10', '-20'). */
  value?: string;
  /** The hand's stake (already doubled after a double). */
  bet?: number;
  doubled?: boolean;
}

export const SPLIT_CELL_W = 276;
/** ▶ marker x inside a cell: the cell starts at screen x 8 / 292, so the marker sits on x 13 / 297. */
export const SPLIT_MARK_X = 5;
/** Hand number box (the active hand's is filled, the number cut out of it). */
export const SPLIT_LABEL_BOX = { x: 15, y: 17, w: 16, h: 22 } as const;
const SPLIT_CARDS_X = 36;
/** Right block: total / net (scale 2) over the stake. */
const SPLIT_INFO_W = 70;
/** Hand number brightness: the active hand stands out, the others stay readable but dim. */
export const LABEL_ACTIVE: Level = 15;
/** A live hand when no hand is being played (dealer turn, result). */
export const LABEL_LIVE: Level = 11;
export const LABEL_IDLE: Level = 7;
export const LABEL_LOST: Level = 5;

/** Bottle cap seen from the top (7×7, crimped rim): the play-money icon. */
export const CAP_ICON: readonly string[] = ['.#.#.#.', '#######', '##...##', '##...##', '##...##', '#######', '.#.#.#.'];

function labelLevel(active: boolean, dim: number): Level {
  if (active) return LABEL_ACTIVE;
  if (dim >= 1) return LABEL_LIVE;
  return dim >= 0.3 ? LABEL_IDLE : LABEL_LOST;
}

/** One split hand cell (see SplitCellArt). */
export function renderSplitCell(cell: SplitCellArt, opts: { width?: number; scanlines?: boolean } = {}): GreyRaster {
  const width = opts.width ?? SPLIT_CELL_W;
  const r = new GreyRaster(width, ROW_H);
  const right = width - 4;
  drawFan(r, cell.cards, SPLIT_CARDS_X, width - SPLIT_CARDS_X - SPLIT_INFO_W - 4);
  if (cell.value) drawText(r, cell.value, right, 6, INK, 2, 'right');
  if (cell.bet !== undefined) {
    const digits = String(cell.bet);
    const digitsW = textWidth(digits) * 2;
    drawText(r, digits, right, 34, PIP, 2, 'right');
    let x = right - digitsW - 4 - 14;
    r.blit(CAP_ICON, x, 34, PIP, 2);
    if (cell.doubled) {
      x -= 16;
      r.blit(CAP_ICON, x, 34, PIP, 2);
    }
  }
  if (cell.dim < 1) r.dim(cell.dim);
  // Marker and number go on after the dimming, at their own brightness (scale 2: 10×14 px digits).
  const level = labelLevel(cell.active, cell.dim);
  const box = SPLIT_LABEL_BOX;
  const cx = box.x + box.w / 2;
  if (cell.active) {
    r.polygon([SPLIT_MARK_X, 21, SPLIT_MARK_X + 7, 28, SPLIT_MARK_X, 35], level);
    r.rect(box.x, box.y, box.w, box.h, level, 'set');
    drawText(r, cell.label, cx, box.y + 4, 0, 2, 'center', 'clear');
  } else {
    drawText(r, cell.label, cx, box.y + 4, level, 2, 'center');
  }
  if (opts.scanlines ?? true) scanlines(r);
  return r;
}

/** Empty table: dotted outlines where the cards will land. */
function drawSlots(r: GreyRaster, x0: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + i * (CARD_W + 4);
    for (let xx = x + 2; xx < x + CARD_W - 2; xx += 3) {
      r.put(xx, CARD_Y, 4);
      r.put(xx, CARD_Y + CARD_H - 1, 4);
    }
    for (let yy = CARD_Y + 2; yy < CARD_Y + CARD_H - 2; yy += 3) {
      r.put(x, yy, 4);
      r.put(x + CARD_W - 1, yy, 4);
    }
  }
}

/**
 * A split image (276×112): two hand cells stacked (rows 0 and 1). `cells[i]` = null leaves that
 * row empty.
 */
export function renderSplitImage(cells: ReadonlyArray<SplitCellArt | null>, scan = true): GreyRaster {
  const r = new GreyRaster(SPLIT_CELL_W, ROW_H * 2);
  cells.slice(0, 2).forEach((cell, row) => {
    if (!cell) return;
    r.draw(renderSplitCell(cell, { scanlines: false }), 0, row * ROW_H);
  });
  if (scan) scanlines(r);
  return r;
}
