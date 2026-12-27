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

/** Crisp upward pointer triangle (for the betting screen pointing up to the active native stake). */
export function drawUpPointer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  level: GreyLevel,
): void {
  ctx.save();
  ctx.fillStyle = grey(level);
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.65);
  ctx.lineTo(cx + size, cy + size * 0.5);
  ctx.lineTo(cx - size, cy + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
