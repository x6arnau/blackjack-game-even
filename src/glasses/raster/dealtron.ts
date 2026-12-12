// DEALTRON: the original robot croupier mascot (72×56). A boxy head under a dealer's eyeshade,
// antenna, side bolts, a grille mouth and a bow tie; six expressions react to the round.
import { GreyRaster } from './grey-raster';
import { drawText } from './glyphs';
import { halo, scanlines } from './fx';

export type Expression = 'neutral' | 'smug' | 'dizzy' | 'sweat' | 'sleep' | 'happy';
export const EXPRESSIONS: readonly Expression[] = ['neutral', 'smug', 'dizzy', 'sweat', 'sleep', 'happy'];

export const BOT_W = 72;
export const BOT_H = 56;

/** Draws DEALTRON with its top-left at (ox, oy) on an existing raster (no effects). */
export function drawDealtron(r: GreyRaster, expr: Expression, ox = 0, oy = 0): void {
  const X = (x: number) => ox + x;
  const Y = (y: number) => oy + y;

  // Antenna (bent, with a lit bulb).
  r.line(X(36), Y(11), X(36), Y(5), 1, 9);
  r.line(X(36), Y(5), X(41), Y(2), 1, 9);
  r.disc(X(42), Y(2), 2, 15);

  // Head: dim face plate, bright 2-px outline.
  r.rect(X(16), Y(15), 40, 28, 1, 'set');
  r.frame(X(16), Y(15), 40, 28, 12);
  r.frame(X(17), Y(16), 38, 26, 7);

  // Dealer's eyeshade over the brow.
  r.polygon([X(12), Y(16), X(60), Y(16), X(54), Y(10), X(18), Y(10)], 10);
  r.hline(X(12), X(59), Y(16), 14);

  // Side bolts / ears.
  r.rect(X(11), Y(24), 5, 9, 6, 'set');
  r.rect(X(56), Y(24), 5, 9, 6, 'set');
  r.vline(X(13), Y(25), Y(31), 12);
  r.vline(X(58), Y(25), Y(31), 12);

  // Bow tie under the chin.
  r.polygon([X(24), Y(45), X(34), Y(49), X(24), Y(53)], 11);
  r.polygon([X(48), Y(45), X(38), Y(49), X(48), Y(53)], 11);
  r.rect(X(34), Y(47), 4, 5, 15);

  const L = 28; // left eye centre x
  const R = 44; // right eye centre x
  const EY = 25; // eye centre y

  switch (expr) {
    case 'neutral':
      r.rect(X(L - 3), Y(EY - 3), 6, 6, 15);
      r.rect(X(R - 3), Y(EY - 3), 6, 6, 15);
      grille(r, ox, oy);
      break;
    case 'smug':
      // Half-closed lids and a lopsided smirk.
      r.rect(X(L - 3), Y(EY - 1), 6, 3, 15);
      r.rect(X(R - 3), Y(EY - 1), 6, 3, 15);
      r.hline(X(L - 4), X(L + 3), Y(EY - 3), 9);
      r.hline(X(R - 4), X(R + 3), Y(EY - 3), 9);
      r.line(X(27), Y(37), X(45), Y(34), 2, 15);
      r.line(X(45), Y(34), X(47), Y(32), 2, 15);
      break;
    case 'dizzy':
      for (const cx of [L, R]) {
        r.line(X(cx - 3), Y(EY - 3), X(cx + 3), Y(EY + 3), 2, 15);
        r.line(X(cx + 3), Y(EY - 3), X(cx - 3), Y(EY + 3), 2, 15);
      }
      r.ring(X(36), Y(36), 3, 2, 15);
      // Orbiting sparks.
      r.put(X(8), Y(8), 12);
      r.put(X(64), Y(6), 12);
      r.put(X(66), Y(40), 10);
      break;
    case 'sweat':
      for (const cx of [L, R]) {
        r.frame(X(cx - 4), Y(EY - 4), 8, 8, 15);
        r.rect(X(cx - 1), Y(EY - 1), 2, 2, 15);
      }
      // Wobbly mouth.
      r.polyline([X(27), Y(37), X(30), Y(35), X(33), Y(37), X(36), Y(35), X(39), Y(37), X(42), Y(35), X(45), Y(37)], 1, 15);
      // Drops of sweat.
      r.polygon([X(63), Y(14), X(66), Y(20), X(60), Y(20)], 13);
      r.disc(X(63), Y(21), 3, 13);
      r.disc(X(7), Y(21), 2, 9);
      break;
    case 'sleep':
      r.hline(X(L - 3), X(L + 3), Y(EY + 1), 13);
      r.hline(X(R - 3), X(R + 3), Y(EY + 1), 13);
      r.hline(X(30), X(42), Y(36), 9);
      drawText(r, 'Z', X(60), Y(4), 13);
      drawText(r, 'Z', X(66), Y(0), 9);
      break;
    case 'happy':
      for (const cx of [L, R]) {
        r.line(X(cx - 4), Y(EY + 2), X(cx), Y(EY - 2), 2, 15);
        r.line(X(cx), Y(EY - 2), X(cx + 4), Y(EY + 2), 2, 15);
      }
      r.polyline([X(27), Y(33), X(30), Y(37), X(36), Y(39), X(42), Y(37), X(45), Y(33)], 2, 15);
      break;
  }
}

function grille(r: GreyRaster, ox: number, oy: number): void {
  r.frame(ox + 26, oy + 33, 20, 6, 12);
  for (let x = ox + 29; x < ox + 45; x += 3) r.vline(x, oy + 34, oy + 37, 8);
}

/** The 72×56 mascot image with phosphor glow and scanlines. */
export function renderDealtron(expr: Expression, scan = true): GreyRaster {
  const r = new GreyRaster(BOT_W, BOT_H);
  drawDealtron(r, expr);
  halo(r, 2, 13);
  if (scan) scanlines(r);
  return r;
}
