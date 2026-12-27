import { Framebuffer, roundRect, textWidth, font8x12, fillCircle } from 'g2-kit/core';
import { cardLabel, rankOf, suitOf, type Card } from '../../domain/cards';
import { evaluate } from '../../domain/hand';
import { profit } from '../../domain/round';
import { affordable } from '../../domain/rules';
import { labels, number, status } from '../../i18n';
import type { Snapshot } from '../../store/game-store';
import { fallback, tableLayout } from '../layouts';
import {
  drawActionIcon,
  drawBetChip,
  drawChevron,
  drawDownPointer,
  drawSuit,
  font,
  grey,
  hasCanvas2d,
  renderCanvasPng,
  renderCanvasSplitPng,
  rrect,
  type ActionIcon,
} from '../raster/canvas-hud';
import { caption, chip, drawHand } from '../raster/card-sprites';
import { encodeGreyPng } from '../raster/grey-raster';
import type { HudRenderState, TextColor } from '../types';
import { centerLine, fitLine, getTextWidth } from '../utils';

const SPACE_W = getTextWidth(' ') || 5;

function rightAlign(line: string, maxPx: number): string {
  const fitted = fitLine(line, maxPx);
  const pad = Math.max(0, maxPx - getTextWidth(fitted) - 4);
  return ' '.repeat(Math.floor(pad / SPACE_W)) + fitted;
}

interface ActionBtn {
  label: string;
  icon?: ActionIcon;
}

function actionItems(s: Snapshot): ActionBtn[] {
  const t = labels(s.lang);
  if (s.options.includes('deal')) return [{ label: t.deal + '  ' + s.game.bet }];
  return s.options
    .filter((m): m is 'hit' | 'stand' | 'double' | 'split' | 'refill' => typeof m === 'string' && m !== 'reveal')
    .map((m) => ({
      label: t[m],
      icon: m === 'refill' ? undefined : m,
    }));
}

/**
 * Offsuit-styled card tuned for real G2 micro-LED waveguides:
 * pure dark interior + crisp bright rounded frame + large bold bright rank & suit
 * (zero optical bloom over dark text strokes, crisp separation on overlap).
 */
function drawOffsuitCard(
  ctx: CanvasRenderingContext2D,
  value: Card | null,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number,
  active: boolean,
  dealer: boolean,
  hasPrevOverlap: boolean,
  step: number,
  compact: boolean,
): void {
  const r = compact ? 5.5 : Math.round(w * 0.15);
  const x = -w / 2;
  const y = -h / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (angleDeg !== 0) ctx.rotate((angleDeg * Math.PI) / 180);

  // Clean dark occlusion cutout behind every overlapping card so edges never collide
  const pad = hasPrevOverlap ? 2.5 : 1;
  rrect(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, r + 1.5);
  ctx.fillStyle = grey(0);
  ctx.fill();

  // Crisp bright rounded card frame on dark transparent interior
  const borderLevel = !active ? 5 : dealer ? 13 : 15;
  const inkLevel = !active ? 7 : 15;
  const suitLevel = !active ? 6 : dealer ? 14 : 15;

  rrect(ctx, x + 1, y + 1, w - 2, h - 2, r - 0.5);
  ctx.strokeStyle = grey(borderLevel);
  ctx.lineWidth = active ? 2 : 1.5;
  ctx.stroke();

  if (value === null) {
    // Offsuit diagonal-striped card back: bright strokes on dark glass (no blinding green slab)
    const inset = compact ? 4 : 6;
    ctx.save();
    rrect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(2, r - 4));
    ctx.clip();
    ctx.strokeStyle = grey(8);
    ctx.lineWidth = compact ? 1.4 : 1.8;
    const pitch = compact ? 6 : 8;
    for (let d = -h; d < w + h; d += pitch) {
      ctx.beginPath();
      ctx.moveTo(x + d, y + h);
      ctx.lineTo(x + d + h, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  const rank = rankOf(value);
  const suit = suitOf(value);

  if (compact) {
    const colX = x + Math.min(w / 2, Math.max(10, step / 2));
    ctx.font = font(14, 700);
    ctx.fillStyle = grey(inkLevel);
    ctx.textAlign = 'center';
    ctx.fillText(rank, colX, y + 13);
    drawSuit(ctx, suit, colX, y + h - 11, 5.8, suitLevel);
    ctx.restore();
    return;
  }

  // Large bold bright rank + suit in the clean Offsuit left column
  const tight = step > 0 && step < 34;
  const colCenter = x + Math.min(Math.round(w * 0.34), Math.max(13, Math.round(step * 0.48)));
  const rankSize = tight ? 20 : h >= 82 ? 27 : 23;
  const rankY = y + Math.round(h * 0.28);

  ctx.save();
  ctx.font = font(rankSize, 700);
  ctx.fillStyle = grey(inkLevel);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (rank === '10') {
    ctx.translate(colCenter, rankY);
    ctx.scale(tight ? 0.78 : 0.84, 1);
    ctx.fillText(rank, 0, 0);
  } else {
    ctx.fillText(rank, colCenter, rankY);
  }
  ctx.restore();

  const suitR = tight ? 7.8 : h >= 82 ? 10.5 : 8.8;
  const suitY = y + Math.round(h * 0.73);
  drawSuit(ctx, suit, colCenter, suitY, suitR, suitLevel);

  ctx.restore();
}

function drawTotalLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  cy: number,
  state: 'active' | 'dealer' | 'dim' | 'twentyone' | 'bust',
): void {
  ctx.save();
  if (state === 'twentyone') {
    // High-contrast bright-on-dark framed pill (pure level 0 interior avoids waveguide haze)
    ctx.font = font(18, 700);
    const tw = Math.ceil(ctx.measureText(label).width);
    const pw = Math.max(36, tw + 16);
    const ph = 28;
    const py = Math.round(cy - ph / 2);
    rrect(ctx, x, py, pw, ph, ph / 2);
    ctx.fillStyle = grey(0);
    ctx.fill();
    rrect(ctx, x + 1.2, py + 1.2, pw - 2.4, ph - 2.4, ph / 2 - 1.2);
    ctx.strokeStyle = grey(15);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = grey(15);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + pw / 2, cy + 0.5);
  } else {
    const isSoft = label.includes('/');
    const size = isSoft ? 17 : state === 'active' ? 20 : 18;
    const level = state === 'active' ? 15 : state === 'dealer' ? 13 : state === 'bust' ? 9 : 7;
    ctx.font = font(size, 700);
    ctx.fillStyle = grey(level);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 2, cy + 0.5);
  }
  ctx.restore();
}

function drawHandOffsuit(
  ctx: CanvasRenderingContext2D,
  w: number,
  cards: Card[],
  opts: { dealer: boolean; active: boolean; split: boolean; playerTurn: boolean },
): void {
  const { dealer, active, split, playerTurn } = opts;
  const values: (Card | null)[] = dealer && cards.length === 1 ? [...cards, null] : cards;
  const n = values.length;
  const compact = n > 8;

  const evalRes = evaluate(cards);
  const showSoft = !dealer && playerTurn && evalRes.soft && evalRes.total < 21;
  const scoreText = showSoft ? `${evalRes.total - 10}/${evalRes.total}` : String(evalRes.total);
  const scoreFontSize = showSoft ? 17 : 20;
  ctx.font = font(scoreFontSize, 700);
  const scoreW = Math.max(32, Math.ceil(ctx.measureText(scoreText).width) + (evalRes.total === 21 ? 16 : 6));
  const scoreGap = 9;

  const cardW = compact ? 33 : dealer ? 56 : split ? 56 : 66;
  const cardH = compact ? 41 : dealer ? 76 : split ? 78 : 88;
  const rows = compact ? 2 : 1;
  const count = Math.ceil(n / rows);

  const availCards = w - scoreW - scoreGap - 10;
  const idealStep = Math.round(cardW * 0.68);
  const step = count > 1 ? Math.min(idealStep, Math.max(20, Math.floor((availCards - cardW) / (count - 1)))) : 0;
  const cardsWidth = cardW + (count - 1) * step;
  const groupWidth = cardsWidth + scoreGap + scoreW;
  const left = Math.max(6, Math.round((w - groupWidth) / 2));
  const top = dealer ? (compact ? 2 : 7) : compact ? 38 : split ? 47 : 42;

  values.forEach((c, i) => {
    const row = Math.floor(i / count);
    const col = i % count;
    const cx = left + col * step + cardW / 2;
    const cy = top + row * (cardH + 3) + cardH / 2;
    const angle =
      compact || count === 1
        ? 0
        : count === 2
          ? col === 0
            ? -2.0
            : 2.0
          : ((col / (count - 1)) * 2 - 1) * 2.4;
    const arcDrop = compact || count <= 2 ? 0 : Math.abs((col / (count - 1)) * 2 - 1) * 1.4;
    drawOffsuitCard(ctx, c, cx, cy + arcDrop, cardW, cardH, angle, active, dealer, col > 0, step, compact);
  });

  const scoreState = !active
    ? 'dim'
    : evalRes.bust
      ? 'bust'
      : evalRes.total === 21
        ? 'twentyone'
        : dealer
          ? 'dealer'
          : 'active';

  drawTotalLabel(ctx, scoreText, left + cardsWidth + scoreGap, top + Math.round((cardH * rows) / 2), scoreState);

  if (!dealer && split && playerTurn && active) {
    const barW = Math.min(76, cardsWidth - 4);
    const barX = Math.round(left + (cardsWidth - barW) / 2);
    rrect(ctx, barX, 133, barW, 3, 1.5);
    ctx.fillStyle = grey(15);
    ctx.fill();
  }
}

/**
 * High-legibility G2 action bar:
 * - Non-split renders onto a wide 544×52 bar (2 seamless 272×52 tiles) so all 4 Spanish actions
 *   fit at bold 17px text + icon with generous padding.
 * - Split renders onto 288×52 (at most 3 actions) at bold 15.5px text.
 * - Selected button uses a thick glowing 3px border + subtle dark-green fill + bright 15 text
 *   (bright-on-dark avoids waveguide bloom completely).
 */
function drawButtonsOffsuit(ctx: CanvasRenderingContext2D, w: number, h: number, s: Snapshot): void {
  const r = s.game.round;
  const bets = affordable(s.game.balance);
  const wide = w > 300;

  if (!r) {
    ctx.font = font(15, 600);
    ctx.fillStyle = grey(11);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hint = bets.length
      ? s.lang === 'es'
        ? 'Desliza · Toca para repartir'
        : 'Swipe · Tap to deal'
      : s.lang === 'es'
        ? 'Toca para recargar'
        : 'Tap to refill';
    ctx.fillText(hint, w / 2, h / 2);
    return;
  }

  const items = actionItems(s);
  if (!items.length) {
    ctx.font = font(15, 600);
    ctx.fillStyle = grey(10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.lang === 'es' ? 'Turno del crupier...' : 'Dealer playing...', w / 2, h / 2);
    return;
  }

  // Single action (settled Deal · bet or Refill)
  if (items.length === 1 && !items[0].icon) {
    const label = items[0].label;
    const canChangeBet = s.options.includes('deal') && bets.length > 1;
    ctx.font = font(17, 700);
    const tw = Math.ceil(ctx.measureText(label).width);
    const pw = Math.min(230, Math.max(146, tw + 44));
    const ph = 42;
    const x = Math.round((w - pw) / 2);
    const y = Math.round((h - ph) / 2);

    if (canChangeBet) {
      drawChevron(ctx, x - 18, h / 2, -1, 6, 11);
      drawChevron(ctx, x + pw + 18, h / 2, 1, 6, 11);
    }

    rrect(ctx, x, y, pw, ph, ph / 2);
    ctx.fillStyle = grey(0);
    ctx.fill();
    rrect(ctx, x + 1.75, y + 1.75, pw - 3.5, ph - 3.5, ph / 2 - 1.75);
    ctx.strokeStyle = grey(15);
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ctx.fillStyle = grey(15);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 0.5);
    return;
  }

  const n = items.length;
  const showInlineIcon = wide;
  const labelSize = wide ? 16.5 : n >= 3 ? 15 : 16.5;
  ctx.font = font(labelSize, 700);

  const gap = wide ? 10 : n >= 3 ? 6 : 12;
  const btnH = 44;
  const y = Math.round((h - btnH) / 2);
  const rad = btnH / 2;
  const iconSlot = showInlineIcon ? 19 : 0;

  const widths = items.map((item) => {
    const tw = Math.ceil(ctx.measureText(item.label).width);
    const extra = showInlineIcon && item.icon ? iconSlot : 0;
    return wide ? Math.max(106, tw + extra + 28) : Math.max(76, tw + 20);
  });

  const totalGaps = gap * (n - 1);
  let totalW = widths.reduce((a, b) => a + b, 0) + totalGaps;
  if (totalW > w - 4) {
    const scale = (w - 4 - totalGaps) / (totalW - totalGaps);
    for (let i = 0; i < widths.length; i++) widths[i] = Math.floor(widths[i] * scale);
    totalW = widths.reduce((a, b) => a + b, 0) + totalGaps;
  }

  let x = Math.round((w - totalW) / 2);
  items.forEach((item, i) => {
    const bw = widths[i];
    const selected = i === s.selected;

    rrect(ctx, x, y, bw, btnH, rad);
    ctx.fillStyle = grey(0);
    ctx.fill();

    const inset = selected ? 1.75 : 0.7;
    rrect(ctx, x + inset, y + inset, bw - inset * 2, btnH - inset * 2, rad - inset);
    ctx.strokeStyle = grey(selected ? 15 : 4);
    ctx.lineWidth = selected ? 3.4 : 1.1;
    ctx.stroke();

    const ink = selected ? 15 : 6;
    ctx.font = font(labelSize, selected ? 700 : 500);
    const tw = Math.ceil(ctx.measureText(item.label).width);
    const cy = y + btnH / 2 + 0.5;

    if (showInlineIcon && item.icon) {
      const contentW = iconSlot + tw;
      const startX = x + Math.round((bw - contentW) / 2);
      drawActionIcon(ctx, item.icon, startX + 6, y + btnH / 2, ink);
      ctx.fillStyle = grey(ink);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, startX + iconSlot, cy);
    } else {
      ctx.fillStyle = grey(ink);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, x + bw / 2, cy);
    }

    x += bw + gap;
  });
}

function drawBettingHeaderOffsuit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lang: 'en' | 'es',
  broke: boolean,
): void {
  ctx.fillStyle = grey(15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (broke) {
    ctx.font = font(26, 600);
    ctx.fillText(lang === 'es' ? 'Recarga' : 'Free', w / 2, h * 0.34);
    ctx.fillText(lang === 'es' ? 'gratuita' : 'refill', w / 2, h * 0.72);
    return;
  }
  ctx.font = font(27, 600);
  if (lang === 'es') {
    ctx.fillText('Elige', w / 2, h * 0.32);
    ctx.fillText('tu apuesta', w / 2, h * 0.72);
  } else {
    ctx.fillText('Place', w / 2, h * 0.32);
    ctx.fillText('your bet', w / 2, h * 0.72);
  }
}

function drawBetTrayOffsuit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bet: number,
  bets: number[],
  lang: 'en' | 'es',
): void {
  ctx.save();
  rrect(ctx, 4.5, 6.5, w - 9, h + 30, 34);
  ctx.strokeStyle = grey(5);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  const cy = bets.length ? 83 : 76;
  if (!bets.length) {
    drawBetChip(ctx, '+' + number(1000, lang), w / 2, cy, 'hero');
    return;
  }

  drawDownPointer(ctx, w / 2, 22, 6, 15);

  const pos = bets.findIndex((b) => b === bet);
  const sideOffsets = bets.length > 2 ? [-1, 1] : bets.length === 2 ? [1] : [];
  for (const delta of sideOffsets) {
    const val = bets[(pos + delta + bets.length) % bets.length];
    drawBetChip(ctx, String(val), w / 2 + delta * 92, cy, 'side');
  }

  drawBetChip(ctx, String(bet), w / 2, cy, 'hero');
}

// Headless g2-kit Framebuffer fallback (used when Canvas 2D is unavailable, e.g. Node unit tests).
function drawButtonsFb(f: Framebuffer, s: Snapshot) {
  const choices = actionItems(s).map((b) => b.label);
  if (!choices.length) {
    caption(f, labels(s.lang).dealer + ' ...', Math.floor(f.width / 2), 18, 9);
    return;
  }
  const widths = choices.map((c) => textWidth(c, font8x12));
  const spare = Math.min(76, Math.floor((f.width - 4 - widths.reduce((a, b) => a + b, 0)) / choices.length) - 5);
  let x = Math.floor((f.width - widths.reduce((a, b) => a + b + spare + 5, 0) + 5) / 2);
  choices.forEach((label, i) => {
    const w = widths[i] + spare;
    const selected = i === s.selected;
    roundRect(f, x, 8, w, 36, 17, selected ? { fill: 15 } : { stroke: 7, width: 2 });
    caption(f, label, x + Math.floor(w / 2), 20, selected ? 0 : 12);
    x += w + 5;
  });
}

function sliceFramebuffer(f: Framebuffer, tileW: number): [number[], number[]] {
  const left = new Uint8Array(tileW * f.height);
  const right = new Uint8Array(tileW * f.height);
  for (let y = 0; y < f.height; y++) {
    const row = y * f.width;
    left.set(f.data.subarray(row, row + tileW), y * tileW);
    right.set(f.data.subarray(row + tileW, row + tileW * 2), y * tileW);
  }
  return [encodeGreyPng(left, tileW, f.height), encodeGreyPng(right, tileW, f.height)];
}

function drawBetChipFb(f: Framebuffer, bet: number) {
  fillCircle(f, 144, 60, 37, 15);
  fillCircle(f, 144, 60, 33, 0);
  fillCircle(f, 144, 60, 31, 15);
  caption(f, String(bet), 144, 48, 0, true);
}

function textTable(s: Snapshot): HudRenderState {
  const { game: g, lang, selected } = s;
  const r = g.round;
  const t = labels(lang);
  const line = (cards: number[]) => cards.map(cardLabel).join(' ') + '   ' + evaluate(cards).total;
  const lines = ['Twenty One     ' + t.balance + ' ' + number(g.balance, lang), status(s)];
  if (r) {
    lines.push(t.dealer + '   ' + line(r.dealer) + (r.phase === 'player' ? '  [?]' : ''));
    r.hands.forEach((h, i) =>
      lines.push((r.phase === 'player' && r.active === i ? '> ' : '') + line(h.cards) + '   (' + h.stake + ')'),
    );
  } else lines.push(t.instructions);
  const btns = actionItems(s).map((b) => b.label);
  lines.push('', btns.map((a, i) => (i === selected ? '[ ' + a + ' ]' : a)).join('   '));
  return {
    screen: 'table',
    variant: 'text',
    layout: fallback,
    images: {},
    textContents: { body: lines.map((l) => centerLine(l, 548)).join('\n') },
  };
}

function formatNote(s: Snapshot): { lines: string[]; color: TextColor } {
  const { game: g, lang } = s;
  const r = g.round;
  const t = labels(lang);
  if (!s.saved) return { lines: lang === 'es' ? ['Error al', 'guardar'] : ['Save', 'failed'], color: 4 };
  if (!r) return { lines: [], color: 2 };
  if (r.phase === 'player') {
    if (r.hands.length === 2) return { lines: [`${t.hand} ${r.active + 1} / 2`], color: 4 };
    return { lines: [], color: 2 };
  }
  if (r.phase === 'dealer') return { lines: [], color: 2 };
  const net = profit(r);
  const delta = net === 0 ? '' : (net > 0 ? '+' : '') + number(net, lang);
  if (r.hands[0].outcome === 'blackjack') {
    return { lines: [t.blackjack, delta].filter(Boolean), color: 4 };
  }
  if (net > 0) return { lines: [t.won, delta], color: 4 };
  if (net < 0) return { lines: [t.loss, delta], color: 3 };
  return { lines: [t.push], color: 3 };
}

// Cache only the latest drawing per slot. The session separately deduplicates BLE sends.
export function createView() {
  const cache = new Map<string, { key: string; bytes: number[] }>();
  const splitBarCache = new Map<string, { key: string; pair: [number[], number[]] }>();
  return function render(s: Snapshot, textOnly = false): HudRenderState {
    if (textOnly || !s.connected) return textTable(s);
    const { game: g, lang } = s;
    const r = g.round;
    const t = labels(lang);
    const split = r?.hands.length === 2;
    const layout = tableLayout(split);
    const images: HudRenderState['images'] = {};
    const useCanvas = hasCanvas2d();

    function paint(
      name: string,
      parts: unknown[],
      draw2d: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
      drawFb: (f: Framebuffer) => void,
    ) {
      const d = layout.image.find((i) => i.containerName === name)!;
      const key = JSON.stringify([useCanvas ? 'c2d' : 'fb', d.width, d.height, lang, ...parts]);
      let item = cache.get(name);
      if (item?.key !== key) {
        const bytes = useCanvas
          ? renderCanvasPng(d.width, d.height, draw2d)
          : (() => {
              const f = new Framebuffer(d.width, d.height);
              drawFb(f);
              return encodeGreyPng(f.data, f.width, f.height);
            })();
        item = { key, bytes };
        cache.set(name, item);
      }
      images[name] = item.bytes;
    }

    const bets = affordable(g.balance);

    paint(
      'dealer',
      [r?.dealer, r?.phase, bets.length === 0 && !r],
      (ctx, w, h) => {
        if (r) {
          drawHandOffsuit(ctx, w, r.dealer, {
            dealer: true,
            active: true,
            split: false,
            playerTurn: r.phase === 'player',
          });
        } else {
          drawBettingHeaderOffsuit(ctx, w, h, lang, bets.length === 0);
        }
      },
      (f) => {
        if (r) drawHand(f, r.dealer, true);
        else {
          caption(f, 'Twenty One', 144, 18, 15, true);
          caption(f, bets.length ? t.choose : t.free, 144, 58, 10);
        }
      },
    );

    if (r) {
      r.hands.forEach((hand, i) => {
        const active = r.phase === 'player' ? r.active === i : !(split && hand.outcome === 'loss');
        paint(
          i ? 'second' : 'first',
          [hand, active, r.phase, split],
          (ctx, w) => {
            const chipY = 18;
            drawBetChip(ctx, String(hand.stake), w / 2, chipY, active ? 'table' : 'dim');

            if (hand.outcome && split) {
              const sym =
                hand.outcome === 'win' || hand.outcome === 'blackjack'
                  ? `+${hand.stake}`
                  : hand.outcome === 'loss'
                    ? `-${hand.stake}`
                    : '=';
              ctx.font = font(15, 700);
              const chipW = Math.max(34, Math.ceil(ctx.measureText(String(hand.stake)).width) + 18);
              ctx.fillStyle = grey(hand.outcome === 'loss' ? 8 : 15);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(sym, w / 2 + Math.ceil(chipW / 2) + 8, chipY + 0.5);
            }

            drawHandOffsuit(ctx, w, hand.cards, {
              dealer: false,
              active,
              split,
              playerTurn: r.phase === 'player',
            });
          },
          (f) => {
            chip(f, hand.stake, f.width / 2, 21, active);
            drawHand(f, hand.cards, false, active);
            if (hand.outcome && split)
              caption(
                f,
                hand.outcome === 'win' ? '+' : hand.outcome === 'loss' ? '-' : '=',
                f.width / 2 + 40,
                11,
                15,
                true,
              );
          },
        );
      });
    } else {
      paint(
        'first',
        [g.bet, bets],
        (ctx, w, h) => {
          drawBetTrayOffsuit(ctx, w, h, g.bet, bets, lang);
        },
        (f) => {
          if (!bets.length) {
            caption(f, '+1000', 144, 52, 15, true);
            return;
          }
          const pos = bets.findIndex((b) => b === g.bet);
          const delta = bets.length > 2 ? [-1, 1] : bets.length === 2 ? [1] : [];
          for (const i of delta) chip(f, bets[(pos + i + bets.length) % bets.length], 144 + i * 89, 60, false);
          drawBetChipFb(f, g.bet);
          caption(f, lang === 'es' ? 'Desliza para elegir' : 'Swipe to choose', 144, 116, 11);
        },
      );
    }

    const btnParts = [actionItems(s), s.selected, r?.phase ?? 'bet', bets.length];
    if (split) {
      paint(
        'buttons',
        btnParts,
        (ctx, w, h) => drawButtonsOffsuit(ctx, w, h, s),
        (f) => drawButtonsFb(f, s),
      );
    } else {
      // Wide 544×52 bar split cleanly across two 272×52 tiles for large 17px bold buttons on real G2.
      const d = layout.image.find((i) => i.containerName === 'buttons')!;
      const key = JSON.stringify([useCanvas ? 'c2d-w' : 'fb-w', d.width, d.height, lang, ...btnParts]);
      let item = splitBarCache.get('wide');
      if (item?.key !== key) {
        const pair: [number[], number[]] = useCanvas
          ? renderCanvasSplitPng(d.width, d.height, (ctx, w, h) => drawButtonsOffsuit(ctx, w, h, s))
          : (() => {
              const f = new Framebuffer(d.width * 2, d.height);
              drawButtonsFb(f, s);
              return sliceFramebuffer(f, d.width);
            })();
        item = { key, pair };
        splitBarCache.set('wide', item);
      }
      images.buttons = item.pair[0];
      images.buttons2 = item.pair[1];
    }

    const noteInfo = formatNote(s);

    return {
      screen: 'table',
      variant: r?.phase ?? (bets.length ? 'betting' : 'refill'),
      layout,
      images,
      imagePriority: split
        ? ['buttons', r?.active ? 'second' : 'first', 'dealer']
        : ['buttons', 'buttons2', 'first', 'dealer'],
      textContents: {
        balance: number(g.balance, lang),
        note: noteInfo.lines.map((l) => rightAlign(l, 126)).join('\n'),
        badge: r?.phase === 'settled' && !bets.length ? fitLine(t.broke, 126) : '',
      },
      textColors: {
        balance: 4,
        note: noteInfo.color,
        badge: 3,
      },
    };
  };
}
