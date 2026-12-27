import type { Suit } from '../../domain/cards';
import { encodeGreyPng } from './grey-raster';

const FONT_STACK = '"Inter", "SF Pro Display", "Segoe UI", -apple-system, BlinkMacSystemFont, "Roboto", sans-serif';

export type GreyLevel = number; // 0..15

export function grey(level: GreyLevel): string {
  const v = Math.max(0, Math.min(15, Math.round(level))) * 17;
  return `rgb(${v},${v},${v})`;
}

export function font(px: number, weight: 400 | 500 | 600 | 700 = 700): string {
  return `${weight} ${px}px ${FONT_STACK}`;
}

let scratchCanvas: HTMLCanvasElement | null = null;
let canvasSupported: boolean | null = null;

export function hasCanvas2d(): boolean {
  if (canvasSupported !== null) return canvasSupported;
  if (typeof document === 'undefined') {
    canvasSupported = false;
    return false;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    canvasSupported = Boolean(ctx && typeof ctx.fillText === 'function' && typeof ctx.getImageData === 'function');
  } catch {
    canvasSupported = false;
  }
  return canvasSupported;
}

function drawToLevels(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): Uint8Array {
  if (!scratchCanvas) scratchCanvas = document.createElement('canvas');
  if (scratchCanvas.width !== width) scratchCanvas.width = width;
  if (scratchCanvas.height !== height) scratchCanvas.height = height;
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  const levels = new Uint8Array(width * height);
  if (!ctx) return levels;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.textBaseline = 'middle';
  draw(ctx, width, height);

  const rgba = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < levels.length; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    levels[i] = Math.min(15, Math.round(lum / 17));
  }
  return levels;
}

export function renderCanvasPng(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): number[] {
  return encodeGreyPng(drawToLevels(width, height, draw), width, height);
}

/** Renders a wide virtual canvas (`tileW * 2 × height`) and splits it seamlessly into left and right PNGs. */
export function renderCanvasSplitPng(
  tileW: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): [number[], number[]] {
  const fullW = tileW * 2;
  const full = drawToLevels(fullW, height, draw);
  const left = new Uint8Array(tileW * height);
  const right = new Uint8Array(tileW * height);
  for (let y = 0; y < height; y++) {
    const row = y * fullW;
    left.set(full.subarray(row, row + tileW), y * tileW);
    right.set(full.subarray(row + tileW, row + fullW), y * tileW);
  }
  return [encodeGreyPng(left, tileW, height), encodeGreyPng(right, tileW, height)];
}

export function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawSuit(
  ctx: CanvasRenderingContext2D,
  suit: Suit,
  cx: number,
  cy: number,
  r: number,
  level: GreyLevel,
): void {
  ctx.save();
  ctx.fillStyle = grey(level);
  ctx.beginPath();
  switch (suit) {
    case 'D': {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + 0.80 * r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - 0.80 * r, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'H': {
      ctx.moveTo(cx, cy - 0.34 * r);
      ctx.bezierCurveTo(cx + 0.14 * r, cy - 0.98 * r, cx + 1.04 * r, cy - 0.86 * r, cx + 0.96 * r, cy - 0.14 * r);
      ctx.bezierCurveTo(cx + 0.88 * r, cy + 0.36 * r, cx + 0.32 * r, cy + 0.66 * r, cx, cy + 0.98 * r);
      ctx.bezierCurveTo(cx - 0.32 * r, cy + 0.66 * r, cx - 0.88 * r, cy + 0.36 * r, cx - 0.96 * r, cy - 0.14 * r);
      ctx.bezierCurveTo(cx - 1.04 * r, cy - 0.86 * r, cx - 0.14 * r, cy - 0.98 * r, cx, cy - 0.34 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'S': {
      ctx.moveTo(cx, cy - 0.98 * r);
      ctx.bezierCurveTo(cx + 0.30 * r, cy - 0.56 * r, cx + 0.98 * r, cy - 0.22 * r, cx + 0.94 * r, cy + 0.22 * r);
      ctx.bezierCurveTo(cx + 0.90 * r, cy + 0.66 * r, cx + 0.26 * r, cy + 0.68 * r, cx + 0.10 * r, cy + 0.32 * r);
      ctx.quadraticCurveTo(cx + 0.12 * r, cy + 0.74 * r, cx + 0.36 * r, cy + 0.96 * r);
      ctx.lineTo(cx - 0.36 * r, cy + 0.96 * r);
      ctx.quadraticCurveTo(cx - 0.12 * r, cy + 0.74 * r, cx - 0.10 * r, cy + 0.32 * r);
      ctx.bezierCurveTo(cx - 0.26 * r, cy + 0.68 * r, cx - 0.90 * r, cy + 0.66 * r, cx - 0.94 * r, cy + 0.22 * r);
      ctx.bezierCurveTo(cx - 0.98 * r, cy - 0.22 * r, cx - 0.30 * r, cy - 0.56 * r, cx, cy - 0.98 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'C': {
      ctx.arc(cx, cy - 0.44 * r, 0.43 * r, 0, Math.PI * 2);
      ctx.moveTo(cx - 0.48 * r + 0.42 * r, cy + 0.14 * r);
      ctx.arc(cx - 0.48 * r, cy + 0.14 * r, 0.42 * r, 0, Math.PI * 2);
      ctx.moveTo(cx + 0.48 * r + 0.42 * r, cy + 0.14 * r);
      ctx.arc(cx + 0.48 * r, cy + 0.14 * r, 0.42 * r, 0, Math.PI * 2);
      ctx.moveTo(cx + 0.24 * r, cy);
      ctx.arc(cx, cy, 0.24 * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 0.09 * r, cy + 0.16 * r);
      ctx.quadraticCurveTo(cx - 0.12 * r, cy + 0.72 * r, cx - 0.36 * r, cy + 0.96 * r);
      ctx.lineTo(cx + 0.36 * r, cy + 0.96 * r);
      ctx.quadraticCurveTo(cx + 0.12 * r, cy + 0.72 * r, cx + 0.09 * r, cy + 0.16 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/**
 * High-legibility G2 waveguide chip: bright bold digits on dark transparent interior
 * (eliminates optical green bloom that washes out dark text on bright discs).
 */
export function drawBetChip(
  ctx: CanvasRenderingContext2D,
  value: string,
  cx: number,
  cy: number,
  variant: 'hero' | 'table' | 'side' | 'dim',
): void {
  ctx.save();

  if (variant === 'hero' || variant === 'side') {
    const isHero = variant === 'hero';
    const r = isHero ? 40 : 25;
    const borderLevel = isHero ? 15 : 8;
    const textLevel = isHero ? 15 : 11;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grey(0);
    ctx.fill();

    // Crisp outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = grey(borderLevel);
    ctx.lineWidth = isHero ? 3 : 1.5;
    ctx.stroke();

    // Subtle inner accent ring on selected hero chip
    if (isHero) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = grey(6);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const fontSize = isHero ? (value.length >= 5 ? 20 : value.length >= 4 ? 23 : 29) : value.length >= 3 ? 14 : 16.5;
    ctx.font = font(fontSize, 700);
    ctx.fillStyle = grey(textLevel);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, cx, cy + 0.5);
    ctx.restore();
    return;
  }

  // Table bet chip: spacious dark-interior rounded chip/pill with large bold bright denomination
  const isDim = variant === 'dim';
  const fontSize = 16;
  ctx.font = font(fontSize, 700);
  const tw = Math.ceil(ctx.measureText(value).width);
  const h = 30;
  const w = Math.max(h + 4, tw + 18);
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);

  rrect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = grey(0);
  ctx.fill();

  rrect(ctx, x + 1, y + 1, w - 2, h - 2, h / 2 - 1);
  ctx.strokeStyle = grey(isDim ? 5 : 14);
  ctx.lineWidth = isDim ? 1.5 : 2;
  ctx.stroke();

  ctx.fillStyle = grey(isDim ? 7 : 15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, cx, cy + 0.5);
  ctx.restore();
}

export type ActionIcon = 'hit' | 'stand' | 'double' | 'split';

/** Crisp Offsuit-inspired minimalist icons sized for real G2 waveguide legibility. */
export function drawActionIcon(
  ctx: CanvasRenderingContext2D,
  kind: ActionIcon,
  cx: number,
  cy: number,
  level: GreyLevel,
): void {
  ctx.save();
  ctx.strokeStyle = grey(level);
  ctx.fillStyle = grey(level);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'hit': {
      const s = 6;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx + s, cy);
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
      break;
    }
    case 'stand': {
      ctx.lineWidth = 1.9;
      const fingers = [
        { x: -3.5, top: -5.6, bot: 0.6 },
        { x: -1.2, top: -6.8, bot: 0.6 },
        { x: 1.2, top: -6.4, bot: 0.6 },
        { x: 3.5, top: -4.8, bot: 0.8 },
      ];
      for (const f of fingers) {
        ctx.beginPath();
        ctx.moveTo(cx + f.x, cy + f.top);
        ctx.lineTo(cx + f.x, cy + f.bot);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - 5.8, cy - 0.8);
      ctx.lineTo(cx - 3.6, cy + 2.8);
      ctx.stroke();
      rrect(ctx, cx - 4.4, cy - 0.2, 8.8, 6.6, 3.2);
      ctx.fill();
      break;
    }
    case 'double': {
      ctx.lineWidth = 2.2;
      for (const dy of [-2.8, 2.5]) {
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy + dy + 2.8);
        ctx.lineTo(cx, cy + dy - 2.2);
        ctx.lineTo(cx + 5, cy + dy + 2.8);
        ctx.stroke();
      }
      break;
    }
    case 'split': {
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 6);
      ctx.lineTo(cx, cy + 1);
      ctx.moveTo(cx, cy + 1);
      ctx.lineTo(cx - 5.2, cy - 4.6);
      ctx.moveTo(cx, cy + 1);
      ctx.lineTo(cx + 5.2, cy - 4.6);
      ctx.stroke();
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(cx - 5.6, cy - 1.2);
      ctx.lineTo(cx - 5.6, cy - 5);
      ctx.lineTo(cx - 1.8, cy - 5);
      ctx.moveTo(cx + 5.6, cy - 1.2);
      ctx.lineTo(cx + 5.6, cy - 5);
      ctx.lineTo(cx + 1.8, cy - 5);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function drawDownPointer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  level: GreyLevel,
): void {
  ctx.save();
  ctx.fillStyle = grey(level);
  ctx.beginPath();
  ctx.moveTo(cx - size, cy - size * 0.5);
  ctx.lineTo(cx + size, cy - size * 0.5);
  ctx.lineTo(cx, cy + size * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawChevron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: -1 | 1,
  size: number,
  level: GreyLevel,
): void {
  ctx.save();
  ctx.strokeStyle = grey(level);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - dir * size * 0.45, cy - size);
  ctx.lineTo(cx + dir * size * 0.45, cy);
  ctx.lineTo(cx - dir * size * 0.45, cy + size);
  ctx.stroke();
  ctx.restore();
}
