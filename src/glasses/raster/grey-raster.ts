// Software raster for the G2 image containers: draws straight into 16 grey levels (0–15) on
// black and encodes an 8-bit greyscale PNG (sample = level × 17) with fflate. No canvas, no
// anti-aliasing and no dithering, so the output is byte-identical in every WebView and in Node
// and tests can hash it. Adapted from apps/routex/src/map/render.ts (MIT, same author), extended
// with an occluding `set` mode, bitmap blits and the CRT effects in fx.ts.
import { zlibSync } from 'fflate';

export type Level = number; // 0–15
/** `max`: keep the brighter pixel. `set`: overwrite (occlusion). `clear`: knock out to black. */
export type Mode = 'max' | 'set' | 'clear';

/** A 1-bit bitmap: one string per row, `#` = lit. */
export type Bitmap = readonly string[];

export class GreyRaster {
  readonly data: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height);
  }

  get(x: number, y: number): Level {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[y * this.width + x];
  }

  put(x: number, y: number, level: Level, mode: Mode = 'max'): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x;
    const v = Math.max(0, Math.min(15, Math.round(level)));
    if (mode === 'clear') this.data[i] = 0;
    else if (mode === 'set') this.data[i] = v;
    else if (v > this.data[i]) this.data[i] = v;
  }

  rect(x: number, y: number, w: number, h: number, level: Level, mode: Mode = 'max'): void {
    for (let yy = Math.max(0, y); yy < Math.min(this.height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.width, x + w); xx++) this.put(xx, yy, level, mode);
    }
  }

  /** 1-px rectangle outline. */
  frame(x: number, y: number, w: number, h: number, level: Level, mode: Mode = 'max'): void {
    this.rect(x, y, w, 1, level, mode);
    this.rect(x, y + h - 1, w, 1, level, mode);
    this.rect(x, y, 1, h, level, mode);
    this.rect(x + w - 1, y, 1, h, level, mode);
  }

  hline(x0: number, x1: number, y: number, level: Level, mode: Mode = 'max'): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.put(x, y, level, mode);
  }

  vline(x: number, y0: number, y1: number, level: Level, mode: Mode = 'max'): void {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.put(x, y, level, mode);
  }

  /** Capsule from (x0, y0) to (x1, y1) of `width` (round caps). */
  line(x0: number, y0: number, x1: number, y1: number, width: number, level: Level, mode: Mode = 'max'): void {
    const r = width / 2;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x0, x1) + r));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y0, y1) + r));
    if (minX > maxX || minY > maxY) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const r2 = r * r;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        let t = len2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - (x0 + t * dx);
        const ey = py - (y0 + t * dy);
        if (ex * ex + ey * ey <= r2) this.put(x, y, level, mode);
      }
    }
  }

  /** Open polyline through flat x,y pairs. */
  polyline(pts: readonly number[], width: number, level: Level, mode: Mode = 'max'): void {
    for (let i = 2; i < pts.length; i += 2) this.line(pts[i - 2], pts[i - 1], pts[i], pts[i + 1], width, level, mode);
  }

  disc(cx: number, cy: number, r: number, level: Level, mode: Mode = 'max'): void {
    this.line(cx, cy, cx, cy, r * 2, level, mode);
  }

  /** Ring of radius r; optional angle window in degrees (0 = east, clockwise, y down). */
  ring(cx: number, cy: number, r: number, thickness: number, level: Level, fromDeg = 0, toDeg = 360, mode: Mode = 'max'): void {
    const outer = r + thickness / 2;
    const inner = r - thickness / 2;
    for (let y = Math.floor(cy - outer); y <= Math.ceil(cy + outer); y++) {
      for (let x = Math.floor(cx - outer); x <= Math.ceil(cx + outer); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        if (d > outer || d < inner) continue;
        let a = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (a < 0) a += 360;
        if (fromDeg <= toDeg ? a >= fromDeg && a <= toDeg : a >= fromDeg || a <= toDeg) this.put(x, y, level, mode);
      }
    }
  }

  /** Even-odd scanline fill of a polygon (flat x,y pairs). */
  polygon(pts: readonly number[], level: Level, mode: Mode = 'max'): void {
    const n = pts.length / 2;
    if (n < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 1; i < pts.length; i += 2) {
      minY = Math.min(minY, pts[i]);
      maxY = Math.max(maxY, pts[i]);
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY));
    const xs: number[] = [];
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < n; i++) {
        const ax = pts[i * 2];
        const ay = pts[i * 2 + 1];
        const bx = pts[((i + 1) % n) * 2];
        const by = pts[((i + 1) % n) * 2 + 1];
        if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(ax + ((py - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.max(0, Math.ceil(xs[k] - 0.5));
        const to = Math.min(this.width - 1, Math.floor(xs[k + 1] - 0.5));
        for (let x = from; x <= to; x++) this.put(x, y, level, mode);
      }
    }
  }

  /**
   * Draws a 1-bit bitmap at (x, y), each lit cell a `scale`×`scale` block. `rotate180` turns it
   * upside down inside the same box (the mirrored index in a card's bottom corner).
   */
  blit(bitmap: Bitmap, x: number, y: number, level: Level, scale = 1, mode: Mode = 'max', rotate180 = false): void {
    const h = bitmap.length;
    bitmap.forEach((row, gy) => {
      const w = row.length;
      for (let gx = 0; gx < w; gx++) {
        if (row[gx] !== '#') continue;
        const cx = rotate180 ? w - 1 - gx : gx;
        const cy = rotate180 ? h - 1 - gy : gy;
        this.rect(x + cx * scale, y + cy * scale, scale, scale, level, mode);
      }
    });
  }

  /** Copies another raster onto this one at (x, y) (`max`, or `set` for its non-zero pixels). */
  draw(src: GreyRaster, x: number, y: number, mode: 'max' | 'set' = 'max'): void {
    for (let yy = 0; yy < src.height; yy++) {
      for (let xx = 0; xx < src.width; xx++) {
        const v = src.data[yy * src.width + xx];
        if (mode === 'set' || v > 0) this.put(x + xx, y + yy, v, mode === 'set' ? 'set' : 'max');
      }
    }
  }

  /** Multiplies every level by `factor` (0–1), rounding; lit pixels stay ≥ 1. */
  dim(factor: number): void {
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      if (v > 0) this.data[i] = Math.max(1, Math.round(v * factor));
    }
  }

  /** Pixels at level > 0 (tests). */
  lit(): number {
    let n = 0;
    for (const v of this.data) if (v > 0) n++;
    return n;
  }

  toPng(): number[] {
    return encodeGreyPng(this.data, this.width, this.height);
  }
}

// ─────────────────────────── PNG ───────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** 8-bit greyscale PNG of 16-level data (sample = level × 17), as the `number[]` the SDK takes. */
export function encodeGreyPng(levels: Uint8Array, width: number, height: number): number[] {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // greyscale
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter: none
    for (let x = 0; x < width; x++) raw[y * (width + 1) + 1 + x] = Math.min(15, levels[y * width + x]) * 17;
  }
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out: number[] = [];
  for (const p of parts) for (const b of p) out.push(b);
  return out;
}

/** FNV-1a over a byte array (cache keys, test hashes). */
export function fnv1a(bytes: ArrayLike<number>): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
