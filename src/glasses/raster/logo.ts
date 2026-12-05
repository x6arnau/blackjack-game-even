// Title art (288×112): the WASTELAND wordmark, a fanned hand, a giant "21" and DEALTRON, with
// phosphor glow, vignette and scanlines. Original artwork.
// Built for the G2 (4-bit greys, LZ4-compressed images): every stroke is ≥ 2 px and the tag line
// is the 5×7 font at scale 2 (14 px tall), so nothing smears into a dotted line on hardware. The
// fan cards are bold outlines with one big rank and suit each (no fine pips or crests).
import { GreyRaster } from './grey-raster';
import { drawText, SUIT_SPRITES, textWidth, type SuitCode } from './glyphs';
import { drawDealtron } from './dealtron';
import { halo, scanlines, vignette } from './fx';

export const LOGO_W = 288;
export const LOGO_H = 112;
/** Tag line scale: 14-px glyphs with 2-px strokes. */
export const LOGO_TAG_SCALE = 2;
export const LOGO_TAG = 'TERMINAL BLACKJACK';

const FAN_W = 36;
const FAN_H = 52;

/** A bold logo card: 2-px outline, black body, one rank (scale 3) over its suit (scale 2). */
function fanCard(r: GreyRaster, rank: string, suit: SuitCode, x: number, y: number): void {
  r.rect(x, y, FAN_W, FAN_H, 0, 'set');
  r.frame(x, y, FAN_W, FAN_H, 15, 'set');
  r.frame(x + 1, y + 1, FAN_W - 2, FAN_H - 2, 15, 'set');
  drawText(r, rank, x + 5, y + 5, 15, 3);
  r.blit(SUIT_SPRITES[suit], x + 5, y + 30, 15, 2);
}

export function renderLogo(scan = true): GreyRaster {
  const r = new GreyRaster(LOGO_W, LOGO_H);

  // Wordmark with a rule either side.
  const word = 'WASTELAND';
  const ww = textWidth(word) * 3;
  drawText(r, word, LOGO_W / 2, 4, 15, 3, 'center');
  r.rect(6, 13, Math.round(LOGO_W / 2 - ww / 2) - 14, 2, 8);
  r.rect(Math.round(LOGO_W / 2 + ww / 2) + 8, 13, LOGO_W - 7 - (Math.round(LOGO_W / 2 + ww / 2) + 8), 2, 8);

  // Fanned hand: J of clubs, K of hearts, A of spades (later cards on top).
  fanCard(r, 'J', 'C', 8, 34);
  fanCard(r, 'K', 'H', 30, 31);
  fanCard(r, 'A', 'S', 52, 28);

  // Giant 21, double-struck for a heavy CRT look.
  drawText(r, '21', 143, 31, 9, 7, 'center');
  drawText(r, '21', 142, 30, 15, 7, 'center');

  drawDealtron(r, 'smug', 208, 28);

  // Tag line: a 2-px rule, then the subtitle at scale 2, full brightness.
  r.rect(6, 86, LOGO_W - 12, 2, 7);
  drawText(r, LOGO_TAG, LOGO_W / 2, 93, 15, LOGO_TAG_SCALE, 'center');

  halo(r, 2, 13);
  vignette(r, 0.7);
  if (scan) scanlines(r);
  return r;
}
