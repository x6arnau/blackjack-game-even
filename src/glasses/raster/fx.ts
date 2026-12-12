// CRT phosphor effects, applied last on a finished raster: scanlines (odd rows dimmed), a faint
// glow halo around bright strokes, and a vignette that darkens towards the edges.
import type { GreyRaster } from './grey-raster';

/** Odd rows drop to ~62 % brightness (level × 5 >> 3). Lit pixels stay ≥ 1. */
export function scanlines(r: GreyRaster): void {
  for (let y = 1; y < r.height; y += 2) {
    const row = y * r.width;
    for (let x = 0; x < r.width; x++) {
      const v = r.data[row + x];
      if (v > 0) r.data[row + x] = Math.max(1, (v * 5) >> 3);
    }
  }
}

/** Black pixels next to a pixel ≥ `threshold` light up at `level` (phosphor bleed). */
export function halo(r: GreyRaster, level = 2, threshold = 12): void {
  const src = r.data.slice();
  const w = r.width;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * w + x] !== 0) continue;
      let hot = false;
      for (let dy = -1; dy <= 1 && !hot; dy++) {
        for (let dx = -1; dx <= 1 && !hot; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= r.height) continue;
          if (src[yy * w + xx] >= threshold) hot = true;
        }
      }
      if (hot) r.data[y * w + x] = level;
    }
  }
}

/** Darkens towards the edges: `edge` = brightness factor at the corners (0–1). */
export function vignette(r: GreyRaster, edge = 0.55): void {
  const cx = (r.width - 1) / 2;
  const cy = (r.height - 1) / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      const i = y * r.width + x;
      const v = r.data[i];
      if (v === 0) continue;
      const t = Math.hypot(x - cx, y - cy) / maxD;
      const f = 1 - (1 - edge) * t * t;
      r.data[i] = Math.max(1, Math.round(v * f));
    }
  }
}
