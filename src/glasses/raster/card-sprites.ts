// Playing-card sprites. Two sizes of original pixel-art card:
//   - the table card (56×78), dealt in a diagonal cascade like a real casino layout: each new card
//     lands lower and a little to the right, so every earlier card keeps its corner index (rank and
//     suit on one line) in view. It carries a second, upside-down index in the bottom corner.
//   - the small card (38×52), kept for perk badges (perk-art.ts).
// Hands render as cascades (renderCascade: one hand, 100×144) or split columns (renderSplitColumns:
// two hands side by side with a drawn header of hand number, total and stake).
import { GreyRaster, type Level } from './grey-raster';
import { drawText, glyph, SUIT_SPRITES, textWidth, type SuitCode } from './glyphs';
import { scanlines } from './fx';

export type RankCode = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
/** A face-up card, or `null` for a face-down card (the back). */
export type SpriteCard = { rank: RankCode; suit: SuitCode } | null;

const BORDER: Level = 9;
// Black body: crisp outline cards (best rank contrast); `set` still hides the card underneath.
const BODY: Level = 0;
const INK: Level = 15;
const PIP: Level = 12;
const FACE_FRAME: Level = 5;

// Narrow "1" so "10" is as compact as the other ranks.
const ONE_NARROW = ['.#', '##', '.#', '.#', '.#', '.#', '.#'];

const CROWN_K = ['#..#..#', '##.#.##', '#######', '#######', '.#####.'];
const CROWN_Q = ['.#.#.#.', '.#####.', '#######', '#######', '.#####.'];
const HELM_J = ['.#####.', '#######', '##...##', '#######', '.##.##.'];

/** Card body and border, corners cut by one pixel. `set` so the card hides what is under it. */
function cardShell(r: GreyRaster, x: number, y: number, w: number, h: number): void {
  r.rect(x + 1, y + 1, w - 2, h - 2, BODY, 'set');
  r.rect(x + 1, y, w - 2, 1, BORDER, 'set');
  r.rect(x + 1, y + h - 1, w - 2, 1, BORDER, 'set');
  r.rect(x, y + 1, 1, h - 2, BORDER, 'set');
  r.rect(x + w - 1, y + 1, 1, h - 2, BORDER, 'set');
}

/** Width in px of a rank drawn at `scale` (the narrow "1" in "10"). */
function rankWidth(rank: RankCode, scale: number): number {
  return rank === '10' ? (2 + 1 + 5) * scale : textWidth(rank) * scale;
}

/** Rank at (x, y); `rotate180` draws it upside down in the same box (bottom-corner index). */
function drawRank(r: GreyRaster, rank: RankCode, x: number, y: number, scale: number, rotate180 = false): void {
  const parts = rank === '10' ? [ONE_NARROW, glyph('0')] : [glyph(rank)];
  const ordered = rotate180 ? [...parts].reverse() : parts;
  let cx = x;
  for (const bmp of ordered) {
    r.blit(bmp, cx, y, INK, scale, 'max', rotate180);
    cx += (bmp[0].length + 1) * scale;
  }
}

function crestFor(rank: RankCode): readonly string[] | null {
  return rank === 'K' ? CROWN_K : rank === 'Q' ? CROWN_Q : rank === 'J' ? HELM_J : null;
}

// ─────────────────────────── table card (56×78) ───────────────────────────

export const CARD_W = 56;
export const CARD_H = 78;
/** Vertical cascade step at which the full corner index (14-px rank) stays visible. */
export const FULL_INDEX_STEP = 15;
/** Largest cascade steps (a natural, roomy cascade). */
export const MAX_DX = 10;
export const MAX_DY = 18;

/** Corner index: rank (scale 2) and suit on one line, 14 px tall, right under the top edge. */
function drawIndex(r: GreyRaster, card: NonNullable<SpriteCard>, x: number, y: number, compact: boolean): void {
  const scale = compact ? 1 : 2;
  drawRank(r, card.rank, x + 3, y + 1, scale);
  const suitX = x + 3 + rankWidth(card.rank, scale) + 2;
  r.blit(SUIT_SPRITES[card.suit], suitX, compact ? y + 1 : y + 4, INK);
}

/** The same index upside down in the bottom-right corner. */
function drawBottomIndex(r: GreyRaster, card: NonNullable<SpriteCard>, x: number, y: number): void {
  const rw = rankWidth(card.rank, 2);
  const rightEdge = x + CARD_W - 3;
  const bottom = y + CARD_H - 2;
  drawRank(r, card.rank, rightEdge - rw, bottom - 14, 2, true);
  r.blit(SUIT_SPRITES[card.suit], rightEdge - rw - 2 - 7, bottom - 5 - 7, INK, 1, 'max', true);
}

/** Face-down table card: double frame, diamond lattice and the original "21" monogram. */
function drawTableBack(r: GreyRaster, x: number, y: number): void {
  cardShell(r, x, y, CARD_W, CARD_H);
  r.frame(x + 3, y + 3, CARD_W - 6, CARD_H - 6, 6);
  for (let yy = y + 5; yy < y + CARD_H - 5; yy++) {
    for (let xx = x + 5; xx < x + CARD_W - 5; xx++) {
      const a = xx - x;
      const b = yy - y;
      if ((a + b) % 6 === 0 || (((a - b) % 6) + 6) % 6 === 0) r.put(xx, yy, 3);
    }
  }
  r.rect(x + 16, y + 32, 24, 14, 0, 'set');
  r.frame(x + 16, y + 32, 24, 14, 8);
  drawText(r, '21', x + 28, y + 36, 13, 1, 'center');
}

/** A table card at (x, y). `compact` = small top index only (tight cascades). */
export function drawTableCard(r: GreyRaster, card: SpriteCard, x: number, y: number, compact = false): void {
  if (card === null) {
    drawTableBack(r, x, y);
    return;
  }
  cardShell(r, x, y, CARD_W, CARD_H);
  drawIndex(r, card, x, y, compact);
  const crest = crestFor(card.rank);
  if (card.rank === 'A') {
    r.blit(SUIT_SPRITES[card.suit], x + 11, y + 22, PIP, 5);
  } else if (crest) {
    r.frame(x + 11, y + 21, 34, 36, FACE_FRAME);
    r.blit(crest, x + 18, y + 25, PIP, 3);
    r.hline(x + 15, x + 40, y + 43, FACE_FRAME);
    r.blit(SUIT_SPRITES[card.suit], x + 21, y + 46, PIP, 2);
  } else {
    r.blit(SUIT_SPRITES[card.suit], x + 14, y + 25, PIP, 4);
  }
  if (!compact) drawBottomIndex(r, card, x, y);
}

/** Cascade steps for `n` cards in a `w`×`h` area: as roomy as fits, never past MAX_DX / MAX_DY. */
export function cascadeSteps(n: number, w: number, h: number): { dx: number; dy: number } {
  if (n <= 1) return { dx: 0, dy: 0 };
  return {
    dx: Math.max(0, Math.min(MAX_DX, Math.floor((w - CARD_W - 4) / (n - 1)))),
    dy: Math.max(1, Math.min(MAX_DY, Math.floor((h - CARD_H - 4) / (n - 1)))),
  };
}

/** Empty table: a dotted outline where the first card will land. */
function drawSlot(r: GreyRaster, x: number, y: number): void {
  for (let xx = x + 2; xx < x + CARD_W - 2; xx += 3) {
    r.put(xx, y, 4);
    r.put(xx, y + CARD_H - 1, 4);
  }
  for (let yy = y + 2; yy < y + CARD_H - 2; yy += 3) {
    r.put(x, yy, 4);
    r.put(x + CARD_W - 1, yy, 4);
  }
}

/** Draws `cards` as a cascade inside the box (x0, y0, w, h); earlier cards stay under later ones. */
function drawCascade(r: GreyRaster, cards: readonly SpriteCard[], x0: number, y0: number, w: number, h: number): void {
  if (cards.length === 0) {
    drawSlot(r, x0 + 2, y0 + 2);
    return;
  }
  const { dx, dy } = cascadeSteps(cards.length, w, h);
  const compact = cards.length > 1 && dy < FULL_INDEX_STEP;
  cards.forEach((card, i) => {
    // Only the cards under another one go compact: the top card always shows its full face.
    drawTableCard(r, card, x0 + 2 + i * dx, y0 + 2 + i * dy, compact && i < cards.length - 1);
  });
}

export const CASCADE_W = 100;
export const CASCADE_H = 144;

export interface CascadeOptions {
  /** Dims the cards (settled / inactive hands). 1 = full brightness. */
  dim?: number;
  /** CRT scanlines (setting, default on). */
  scanlines?: boolean;
  width?: number;
  height?: number;
  /** Split mode: a drawn header (mini DEALTRON + dealer total) above the cascade. */
  dealerValue?: string;
}

/** Header height in split mode (scale-2 digits are 14 px). */
export const HEADER_H = 18;

/** DEALTRON's head in 11×9 (split-mode dealer header). */
const MINI_BOT = [
  '.....#.....',
  '.#########.',
  '##.......##',
  '#..##.##..#',
  '#..##.##..#',
  '#.........#',
  '#..#####..#',
  '##.......##',
  '.#########.',
];

/** One hand as a cascade (100×144 by default). */
export function renderCascade(cards: readonly SpriteCard[], opts: CascadeOptions = {}): GreyRaster {
  const width = opts.width ?? CASCADE_W;
  const height = opts.height ?? CASCADE_H;
  const r = new GreyRaster(width, height);
  const top = opts.dealerValue !== undefined ? HEADER_H : 0;
  drawCascade(r, cards, 0, top, width, height - top);
  if (opts.dim !== undefined && opts.dim < 1) r.dim(opts.dim);
  if (opts.dealerValue !== undefined) {
    r.blit(MINI_BOT, 3, 3, 12);
    if (opts.dealerValue) drawText(r, opts.dealerValue, width - 4, 2, INK, 2, 'right');
  }
  if (opts.scanlines ?? true) scanlines(r);
  return r;
}

// ─────────────────────────── split columns ───────────────────────────

/**
 * One split hand: a header  ▶ [1] 18 ......... ◎10  over its cascade. The active hand gets a ▶
 * marker and an inverted number box at full brightness; the others show a plain number and their
 * cards are dimmed. The value is the total while playing, the signed net once settled; the stake
 * follows a bottle-cap icon (two caps = doubled). Numbers and icons only: the art is language-free.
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

/** Width of a split image (two hand columns). */
export const SPLIT_W = 226;
export const SPLIT_COL_W = Math.floor(SPLIT_W / 2);
/** ▶ marker x inside a column. */
export const SPLIT_MARK_X = 1;
/** Hand number box inside a column (the active hand's is filled, the number cut out of it). */
export const SPLIT_LABEL_BOX = { x: 9, y: 0, w: 14, h: 17 } as const;
/** Hand number brightness: the active hand stands out, the others stay readable but dim. */
export const LABEL_ACTIVE: Level = 15;
/** A live hand when no hand is being played (dealer turn, result). */
export const LABEL_LIVE: Level = 11;
export const LABEL_IDLE: Level = 7;
export const LABEL_LOST: Level = 5;

/** Bottle cap seen from the top (7×7, crimped rim): the play-money icon. */
export const CAP_ICON: readonly string[] = ['.#.#.#.', '#######', '##...##', '##...##', '##...##', '#######', '.#.#.#.'];

export function labelLevel(active: boolean, dim: number): Level {
  if (active) return LABEL_ACTIVE;
  if (dim >= 1) return LABEL_LIVE;
  return dim >= 0.3 ? LABEL_IDLE : LABEL_LOST;
}

/** Draws one hand column (header + cascade) at x0 on `r` (no scanlines). */
function drawSplitColumn(r: GreyRaster, cell: SplitCellArt, x0: number): void {
  const col = new GreyRaster(SPLIT_COL_W, r.height);
  const level = labelLevel(cell.active, cell.dim);
  drawCascade(col, cell.cards, 0, HEADER_H, SPLIT_COL_W, r.height - HEADER_H);
  // Header: the value (total / net) after the number box, the stake right-aligned after one or
  // two caps. Both at scale 2 when they fit, else the stake drops to scale 1, then the value.
  const right = SPLIT_COL_W - 2;
  const valueX = SPLIT_LABEL_BOX.x + SPLIT_LABEL_BOX.w + 5;
  const digits = cell.bet !== undefined ? String(cell.bet) : '';
  const stakeWidth = (scale: number) =>
    digits ? textWidth(digits) * scale + 2 + (7 + (cell.doubled ? 9 : 0)) * scale : 0;
  const valueWidth = (scale: number) => (cell.value ? textWidth(cell.value) * scale : 0);
  const room = right - valueX;
  const [valueScale, stakeScale] =
    valueWidth(2) + 6 + stakeWidth(2) <= room ? [2, 2] : valueWidth(2) + 6 + stakeWidth(1) <= room ? [2, 1] : [1, 1];
  if (digits) {
    const y = stakeScale === 2 ? 2 : 6;
    const dW = textWidth(digits) * stakeScale;
    drawText(col, digits, right, y, PIP, stakeScale, 'right');
    const capW = 7 * stakeScale;
    col.blit(CAP_ICON, right - dW - 2 - capW, y, PIP, stakeScale);
    if (cell.doubled) col.blit(CAP_ICON, right - dW - 2 - capW - 2 * stakeScale - capW, y, PIP, stakeScale);
  }
  if (cell.value) drawText(col, cell.value, valueX, valueScale === 2 ? 2 : 6, INK, valueScale);
  if (cell.dim < 1) col.dim(cell.dim);
  // Marker and number go on after the dimming, at their own brightness.
  const box = SPLIT_LABEL_BOX;
  const cx = box.x + box.w / 2;
  if (cell.active) {
    col.polygon([SPLIT_MARK_X, 3, SPLIT_MARK_X + 6, 9, SPLIT_MARK_X, 15], level);
    col.rect(box.x, box.y, box.w, box.h, level, 'set');
    drawText(col, cell.label, cx, box.y + 2, 0, 2, 'center', 'clear');
  } else {
    // Outlined box: keeps the hand number apart from the total next to it.
    col.rect(box.x, box.y, box.w, box.h, 0, 'set');
    col.frame(box.x, box.y, box.w, box.h, level);
    drawText(col, cell.label, cx, box.y + 2, level, 2, 'center');
  }
  r.draw(col, x0, 0, 'set');
}

/** A split image (226×144): two hand columns side by side; null leaves a column empty. */
export function renderSplitColumns(cells: ReadonlyArray<SplitCellArt | null>, scan = true, height = CASCADE_H): GreyRaster {
  const r = new GreyRaster(SPLIT_W, height);
  cells.slice(0, 2).forEach((cell, i) => {
    if (cell) drawSplitColumn(r, cell, i * SPLIT_COL_W);
  });
  if (scan) scanlines(r);
  return r;
}

// ─────────────────────────── small card (38×52, perk badges) ───────────────────────────

export const SMALL_CARD_W = 38;
export const SMALL_CARD_H = 52;

/** Small face-down card (perk badges). */
export function drawBack(r: GreyRaster, x: number, y: number): void {
  cardShell(r, x, y, SMALL_CARD_W, SMALL_CARD_H);
  r.frame(x + 3, y + 3, SMALL_CARD_W - 6, SMALL_CARD_H - 6, 6);
  for (let yy = y + 5; yy < y + SMALL_CARD_H - 5; yy++) {
    for (let xx = x + 5; xx < x + SMALL_CARD_W - 5; xx++) {
      const a = xx - x;
      const b = yy - y;
      if ((a + b) % 6 === 0 || (((a - b) % 6) + 6) % 6 === 0) r.put(xx, yy, 3);
    }
  }
  r.rect(x + 9, y + 20, 20, 11, 0, 'set');
  r.frame(x + 9, y + 20, 20, 11, 8);
  drawText(r, '21', x + 19, y + 22, 13, 1, 'center');
}

/** Small card (38×52) for perk badges. */
export function drawCard(r: GreyRaster, card: SpriteCard, x: number, y: number): void {
  if (card === null) {
    drawBack(r, x, y);
    return;
  }
  cardShell(r, x, y, SMALL_CARD_W, SMALL_CARD_H);
  drawRank(r, card.rank, x + 4, y + 4, 2);
  r.blit(SUIT_SPRITES[card.suit], x + 4, y + 21, INK);
  const crest = crestFor(card.rank);
  if (card.rank === 'A') {
    r.blit(SUIT_SPRITES[card.suit], x + 9, y + 28, PIP, 3);
  } else if (crest) {
    r.frame(x + 11, y + 29, 19, 19, FACE_FRAME);
    r.blit(crest, x + 14, y + 31, PIP, 2);
    r.hline(x + 14, x + 26, y + 43, FACE_FRAME);
    r.blit(SUIT_SPRITES[card.suit], x + 24, y + 4, FACE_FRAME);
  } else {
    r.blit(SUIT_SPRITES[card.suit], x + 13, y + 32, PIP, 2);
  }
}
