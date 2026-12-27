import type { Suit } from '../../domain/cards';
import { encodeGreyPng } from './grey-raster';

const FONT_STACK = '"Inter", "SF Pro Display", "Segoe UI", -apple-system, BlinkMacSystemFont, "Roboto", sans-serif';

export type GreyLevel = number; // 0..15

export function grey(level: GreyLevel): string {
  const v = Math.max(0, Math.min(15, Math.round(level))) * 17;
  return `rgb(${v},${v},${v})`;
}

export function font(px: number, weight: 400 | 500 | 600 | 700 = 400): string {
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

export function renderCanvasPng(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): number[] {
  if (!scratchCanvas) scratchCanvas = document.createElement('canvas');
  if (scratchCanvas.width !== width) scratchCanvas.width = width;
  if (scratchCanvas.height !== height) scratchCanvas.height = height;
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return encodeGreyPng(new Uint8Array(width * height), width, height);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.textBaseline = 'middle';
  draw(ctx, width, height);

  const rgba = ctx.getImageData(0, 0, width, height).data;
  const levels = new Uint8Array(width * height);
  for (let i = 0; i < levels.length; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    levels[i] = Math.min(15, Math.round(lum / 17));
  }
  return encodeGreyPng(levels, width, height);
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
      ctx.lineTo(cx + 0.78 * r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - 0.78 * r, cy);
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

/** Smooth Offsuit-style minimalist disc chip with soft inner shading and bright rim highlight. */
export function drawOffsuitChip(
  ctx: CanvasRenderingContext2D,
  value: string,
  cx: number,
  cy: number,
  radius: number,
  variant: 'hero' | 'table' | 'side' | 'dim',
): void {
  const isHero = variant === 'hero';
  const isSide = variant === 'side';
  const isDim = variant === 'dim';

  ctx.save();

  // Soft shaded circular disc (Offsuit bevel look)
  const grad = ctx.createRadialGradient(cx, cy - radius * 0.25, radius * 0.1, cx, cy, radius);
  if (isHero) {
    grad.addColorStop(0, grey(15));
    grad.addColorStop(0.76, grey(13));
    grad.addColorStop(1, grey(10));
  } else if (isSide) {
    grad.addColorStop(0, grey(1));
    grad.addColorStop(0.85, grey(1));
    grad.addColorStop(1, grey(0));
  } else if (isDim) {
    grad.addColorStop(0, grey(5));
    grad.addColorStop(0.8, grey(4));
    grad.addColorStop(1, grey(3));
  } else {
    grad.addColorStop(0, grey(14));
    grad.addColorStop(0.76, grey(12));
    grad.addColorStop(1, grey(9));
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp Offsuit outer rim highlight
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = grey(isHero ? 15 : isSide ? 8 : isDim ? 6 : 15);
  ctx.lineWidth = isHero ? 1.8 : 1.2;
  ctx.stroke();

  // Subtle recessed inner bevel ring (hero only)
  if (isHero) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3.4, 0, Math.PI * 2);
    ctx.strokeStyle = grey(7);
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Clean centered regular/medium denomination
  const fontSize = isHero
    ? value.length >= 5
      ? 18
      : value.length >= 4
        ? 21
        : 26
    : isSide
      ? value.length >= 3
        ? 12.5
        : 15
      : value.length >= 3
        ? 10.5
        : 12;

  ctx.font = font(fontSize, 600);
  ctx.fillStyle = grey(isSide ? 13 : 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, cx, cy + 0.5);

  ctx.restore();
}

export type ActionIcon = 'hit' | 'stand' | 'double' | 'split';

/** Crisp Offsuit-inspired minimalist icons for the circular action buttons. */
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
      // Crisp '+' icon (Offsuit Hit)
      const s = 5.5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx + s, cy);
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
      break;
    }
    case 'stand': {
      // Minimalist open palm / stop hand icon (Offsuit Stand)
      // 4 fingers
      ctx.lineWidth = 1.7;
      const fingers = [
        { x: -3.2, top: -5.2, bot: 0.5 },
        { x: -1.1, top: -6.4, bot: 0.5 },
        { x: 1.1, top: -6.0, bot: 0.5 },
        { x: 3.2, top: -4.4, bot: 0.8 },
      ];
      for (const f of fingers) {
        ctx.beginPath();
        ctx.moveTo(cx + f.x, cy + f.top);
        ctx.lineTo(cx + f.x, cy + f.bot);
        ctx.stroke();
      }
      // Thumb on left
      ctx.beginPath();
      ctx.moveTo(cx - 5.4, cy - 0.8);
      ctx.lineTo(cx - 3.4, cy + 2.6);
      ctx.stroke();
      // Rounded palm base
      rrect(ctx, cx - 4.1, cy - 0.2, 8.2, 6.2, 3);
      ctx.fill();
      break;
    }
    case 'double': {
      // Double upward chevron (Offsuit Double)
      ctx.lineWidth = 1.9;
      for (const dy of [-2.4, 2.2]) {
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, cy + dy + 2.6);
        ctx.lineTo(cx, cy + dy - 2.0);
        ctx.lineTo(cx + 4.5, cy + dy + 2.6);
        ctx.stroke();
      }
      break;
    }
    case 'split': {
      // Diverging split arrows (Offsuit Split)
      ctx.lineWidth = 1.8;
      // Stem
      ctx.beginPath();
      ctx.moveTo(cx, cy + 5.5);
      ctx.lineTo(cx, cy + 1);
      // Left branch
      ctx.moveTo(cx, cy + 1);
      ctx.lineTo(cx - 4.8, cy - 4.2);
      // Right branch
      ctx.moveTo(cx, cy + 1);
      ctx.lineTo(cx + 4.8, cy - 4.2);
      ctx.stroke();
      // Arrowheads
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5.2, cy - 1.2);
      ctx.lineTo(cx - 5.2, cy - 4.6);
      ctx.lineTo(cx - 1.8, cy - 4.6);
      ctx.moveTo(cx + 5.2, cy - 1.2);
      ctx.lineTo(cx + 5.2, cy - 4.6);
      ctx.lineTo(cx + 1.8, cy - 4.6);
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
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - dir * size * 0.45, cy - size);
  ctx.lineTo(cx + dir * size * 0.45, cy);
  ctx.lineTo(cx - dir * size * 0.45, cy + size);
  ctx.stroke();
  ctx.restore();
}
