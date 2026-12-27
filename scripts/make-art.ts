// Original two-layer listing art. Reuse the same suit outlines as the G2 display.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { insideSuit } from '../src/glasses/raster/glyphs';

const width = 1152,
  height = 576;
const blank = () => new PNG({ width, height });
const face = blank(),
  backdrop = blank();

// Signed distance to a rounded playing card.
function card(x: number, y: number, rotation: number, ace: boolean) {
  const u = x * Math.cos(rotation) + y * Math.sin(rotation);
  const v = y * Math.cos(rotation) - x * Math.sin(rotation);
  const a = Math.abs(u) - 109,
    b = Math.abs(v) - 161;
  const edge = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 25;
  if (edge > 0) return null;
  if (edge > -6 || (edge < -15 && edge > -18)) return 24;
  const suit = ace ? 'S' : 'D';
  if (insideSuit(suit, u / 66, v / 72)) return 24;
  // Indices on diagonally opposite corners.
  const side = v < 0 ? 1 : -1;
  const i = u * side + 87,
    j = v * side + 130;
  if (insideSuit(suit, i / 14, (j - 44) / 15)) return 24;
  if (Math.abs(j) <= 23) {
    if (ace) {
      const t = (j + 23) * 0.36;
      if (Math.abs(Math.abs(i) - t) <= 4 || (Math.abs(j - 7) <= 3.5 && Math.abs(i) < 12)) return 24;
    } else if (
      (i >= -16 && i <= 16) &&
      (Math.abs(i + 11) <= 3.8 ||
        (j <= 3 && Math.abs(i + 9 + j * 0.92) <= 4.2) ||
        (j >= -3 && Math.abs(i + 9 - j * 0.92) <= 4.2))
    )
      return 24;
  }
  return 244;
}

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const dx = x - width / 2,
      dy = y - height / 2,
      k = (y * width + x) * 4;
    const ring = Math.hypot(dx * 0.82, dy - 22);
    const shade = Math.round(16 + Math.max(0, 1 - ring / 590) * 35 + (ring % 56 < 2 ? 15 : 0));
    backdrop.data.set([shade, shade, shade, 255], k);
    const grey = card(dx - 87, dy - 10, 0.22, false) ?? card(dx + 87, dy + 10, -0.22, true);
    if (grey !== null) face.data.set([grey, grey, grey, 255], k);
  }
}

mkdirSync('docs/store', { recursive: true });
for (const [name, png] of [
  ['foreground', face],
  ['background', backdrop],
] as const) {
  writeFileSync('docs/store/' + name + '.png', PNG.sync.write(png));
}
