import { Framebuffer, drawText, font16x24, font8x12, roundRect, strokeCircle, textWidth } from 'g2-kit/core';
import { rankOf, suitOf, type Card } from '../../domain/cards';
import { evaluate } from '../../domain/hand';
import { insideSuit } from './glyphs';

export function caption(f: Framebuffer, s: string, x: number, y: number, level = 15, large = false) {
  drawText(f, s, x, y, { align: 'center', level, font: large ? font16x24 : font8x12 });
}

function card(
  f: Framebuffer,
  value: Card | null,
  x: number,
  y: number,
  w: number,
  h: number,
  level: number,
  step: number,
) {
  roundRect(f, x - 1, y - 1, w + 2, h + 2, 9, { fill: 0 });
  roundRect(f, x, y, w, h, 8, { fill: level });
  if (value === null) {
    for (let i = 5; i < w - 5; i++)
      for (let j = 5; j < h - 5; j++) if ((i + j) % 10 < 4) f.set(x + i, y + j, 0);
    return;
  }
  const rank = rankOf(value);
  const large = h >= 64 && textWidth(rank, font16x24) + 5 <= step;
  const offset = Math.min(Math.floor(step / 2), Math.floor(w * 0.36));
  caption(f, rank, x + offset, y + 6, 0, large);
  const suit = suitOf(value);
  const radius = Math.min(h >= 70 ? 11 : 7, Math.floor((step - 4) / 2));
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (insideSuit(suit, dx / radius, dy / radius)) {
        f.set(x + offset + dx, y + h - 7 - radius + dy, 0);
      }
    }
  }
}

export function chip(f: Framebuffer, value: number, x: number, y: number, highlight = true) {
  const size = value >= 100 ? 19 : 16;
  strokeCircle(f, x, y, size, highlight ? 15 : 6, 2);
  caption(f, String(value), x, y - 6, highlight ? 15 : 7);
}

export function drawHand(f: Framebuffer, cards: Card[], dealer: boolean, active = true) {
  const values: (Card | null)[] = dealer && cards.length === 1 ? [...cards, null] : cards;
  const n = values.length;
  const space = f.width - 46;
  const level = active ? 15 : 6;
  const compact = n > 9;
  const w = compact ? 33 : dealer ? 54 : 64;
  const h = compact ? 42 : dealer ? 76 : 88;
  const rows = compact ? 2 : 1;
  const count = Math.ceil(n / rows);
  const step = Math.min(Math.floor(w * 0.72), Math.floor((space - w) / Math.max(count - 1, 1)));
  const width = w + (count - 1) * step;
  const left = Math.round((f.width - width) / 2) - Math.max(0, Math.round((width - f.width + 86) / 2));
  const top = dealer ? Math.max(2, Math.floor((f.height - h * rows) / 2)) : Math.max(4, Math.floor((f.height - h * rows - 6) / 2));
  values.forEach((c, i) => {
    const row = Math.floor(i / count);
    card(
      f,
      c,
      left + (i % count) * step,
      top + row * (h + 2) + (compact ? 0 : Math.min(i, 3)),
      w,
      h,
      level,
      step,
    );
  });
  const total = evaluate(cards).total;
  caption(f, String(total), left + width + 22, top + Math.floor((h * rows) / 2) - 11, level, true);
  if (!dealer && active && f.width < 288)
    roundRect(f, Math.floor(f.width / 2) - 36, f.height - 7, 72, 3, 1, { fill: 15 });
}
