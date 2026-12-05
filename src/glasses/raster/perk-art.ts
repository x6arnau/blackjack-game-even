// Perk illustrations (128×112): one original pixel icon per perk inside a notched terminal frame,
// with phosphor glow and scanlines. Locked perks render as a dim padlock.
import { GreyRaster } from './grey-raster';
import { drawText } from './glyphs';
import { drawCard } from './card-sprites';
import { drawDealtron } from './dealtron';
import { halo, scanlines } from './fx';

export const PERK_W = 128;
export const PERK_H = 112;

export type PerkArtId =
  | 'lucky_streak'
  | 'card_shark'
  | 'iron_nerves'
  | 'scavenger'
  | 'double_trouble'
  | 'high_roller'
  | 'survivor'
  | 'calculated_risk'
  | 'pack_mule'
  | 'comeback'
  | 'insured'
  | 'nemesis';

export const PERK_ART_IDS: readonly PerkArtId[] = [
  'lucky_streak', 'card_shark', 'iron_nerves', 'scavenger', 'double_trouble', 'high_roller',
  'survivor', 'calculated_risk', 'pack_mule', 'comeback', 'insured', 'nemesis',
];

function frame(r: GreyRaster, level: number): void {
  const w = PERK_W;
  const h = PERK_H;
  // Notched corners.
  r.polyline([6, 0, w - 7, 0, w - 1, 6, w - 1, h - 7, w - 7, h - 1, 6, h - 1, 0, h - 7, 0, 6, 6, 0], 1, level);
  r.polyline([8, 3, w - 9, 3, w - 4, 8, w - 4, h - 9, w - 9, h - 4, 8, h - 4, 3, h - 9, 3, 8, 8, 3], 1, Math.max(1, level - 6));
}

function star(r: GreyRaster, cx: number, cy: number, s: number, level: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? s : s * 0.45;
    pts.push(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  r.polygon(pts, level);
}

function heart(r: GreyRaster, cx: number, cy: number, s: number, level: number): void {
  r.disc(cx - s * 0.5, cy - s * 0.25, s * 0.55, level);
  r.disc(cx + s * 0.5, cy - s * 0.25, s * 0.55, level);
  r.polygon([cx - s * 1.05, cy - s * 0.05, cx + s * 1.05, cy - s * 0.05, cx, cy + s * 1.1], level);
}

const ICONS: Record<PerkArtId, (r: GreyRaster) => void> = {
  lucky_streak(r) {
    // Horseshoe (open end up) with nail holes, three stars.
    r.ring(64, 58, 26, 10, 14, 0, 180);
    r.rect(33, 34, 10, 24, 14);
    r.rect(85, 34, 10, 24, 14);
    for (const [x, y] of [[38, 40], [38, 52], [90, 40], [90, 52], [48, 78], [64, 82], [80, 78]]) r.rect(x - 1, y - 1, 3, 3, 0, 'set');
    star(r, 22, 22, 8, 12);
    star(r, 64, 20, 6, 9);
    star(r, 106, 22, 8, 12);
  },
  card_shark(r) {
    // Waves, a fin cutting through, a card floating behind.
    drawCard(r, { rank: 'A', suit: 'S' }, 18, 18);
    r.polygon([60, 74, 92, 74, 82, 30], 14);
    r.polygon([60, 74, 82, 30, 70, 50], 7);
    for (let i = 0; i < 2; i++) {
      const y = 80 + i * 10;
      const pts: number[] = [];
      for (let x = 10; x <= 118; x += 6) pts.push(x, y + ((x / 6) % 2 === 0 ? 0 : 4));
      r.polyline(pts, 2, i === 0 ? 13 : 8);
    }
  },
  iron_nerves(r) {
    // A riveted heart with a steel band.
    heart(r, 64, 52, 26, 13);
    r.rect(36, 50, 56, 8, 6, 'set');
    for (let x = 40; x <= 88; x += 8) r.rect(x, 52, 3, 3, 15);
    drawText(r, '11', 64, 88, 15, 2, 'center');
  },
  scavenger(r) {
    // A crimped bottle cap (play-money "chapa").
    for (let i = 0; i < 21; i++) {
      const a = (i / 21) * Math.PI * 2;
      r.disc(64 + Math.cos(a) * 32, 54 + Math.sin(a) * 32, 5, 10);
    }
    r.disc(64, 54, 32, 10);
    r.disc(64, 54, 24, 2, 'set');
    r.ring(64, 54, 24, 2, 14);
    star(r, 64, 54, 14, 15);
  },
  double_trouble(r) {
    drawCard(r, { rank: 'A', suit: 'H' }, 22, 30);
    drawCard(r, { rank: 'A', suit: 'S' }, 68, 30);
    r.polyline([41, 22, 41, 14, 87, 14, 87, 22], 2, 12);
    r.polygon([60, 8, 68, 8, 64, 14], 12);
  },
  high_roller(r) {
    // A tall stack of chips.
    for (let i = 0; i < 6; i++) {
      const y = 86 - i * 11;
      r.rect(36, y, 56, 9, 1, 'set');
      r.frame(36, y, 56, 9, i === 5 ? 15 : 11);
      for (let x = 42; x < 90; x += 10) r.rect(x, y + 3, 4, 3, 7);
    }
    drawText(r, 'MAX', 64, 14, 15, 2, 'center');
  },
  survivor(r) {
    // A shield with the hand count.
    r.polygon([30, 18, 98, 18, 98, 56, 64, 94, 30, 56], 10);
    r.polygon([36, 24, 92, 24, 92, 54, 64, 86, 36, 54], 1, 'set');
    drawText(r, '100', 64, 30, 15, 3, 'center');
  },
  calculated_risk(r) {
    drawText(r, '16', 40, 30, 15, 4, 'center');
    r.line(64, 48, 84, 48, 3, 12);
    r.polygon([84, 40, 96, 48, 84, 56], 12);
    drawCard(r, { rank: '5', suit: 'D' }, 76, 56);
    drawText(r, '21', 40, 74, 9, 3, 'center');
  },
  pack_mule(r) {
    for (let i = 0; i < 5; i++) drawCard(r, { rank: (['2', '3', '2', '4', '9'] as const)[i], suit: (['C', 'H', 'D', 'S', 'H'] as const)[i] }, 12 + i * 15, 30 - i * 2);
    drawText(r, 'X5', 64, 92, 15, 2, 'center');
  },
  comeback(r) {
    // A dipping line that shoots up into a star.
    r.polyline([14, 40, 34, 70, 50, 84, 66, 74, 84, 46, 100, 26], 3, 13);
    r.polygon([92, 22, 106, 18, 104, 32], 13);
    star(r, 110, 16, 7, 15);
    r.hline(12, 116, 96, 5);
  },
  insured(r) {
    // An umbrella against falling cards.
    r.ring(64, 56, 34, 4, 14, 180, 360);
    r.polygon([30, 56, 98, 56, 64, 24], 9);
    for (const x of [41, 64, 87]) r.ring(x, 56, 11.5, 2, 12, 0, 180);
    r.vline(64, 56, 92, 14);
    r.ring(58, 92, 6, 2, 14, 0, 180);
    drawText(r, '2:1', 102, 10, 11, 2, 'center');
  },
  nemesis(r) {
    drawDealtron(r, 'dizzy', 28, 20);
    drawText(r, '22+', 64, 86, 15, 2, 'center');
  },
};

export function renderPerkArt(id: PerkArtId, unlocked: boolean, scan = true): GreyRaster {
  const r = new GreyRaster(PERK_W, PERK_H);
  if (unlocked) {
    ICONS[id](r);
    halo(r, 2, 13);
    frame(r, 12);
  } else {
    // Padlock silhouette, dim.
    r.ring(64, 44, 16, 6, 6, 180, 360);
    r.rect(46, 44, 36, 34, 5);
    r.rect(61, 54, 6, 12, 0, 'set');
    drawText(r, '???', 64, 90, 5, 2, 'center');
    frame(r, 6);
  }
  if (scan) scanlines(r);
  return r;
}
