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
  drawChevron,
  drawDownPointer,
  drawOffsuitChip,
  drawSuit,
  font,
  grey,
  hasCanvas2d,
  renderCanvasPng,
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

/** Offsuit-inspired pillowy playing card with gentle fan tilt & soft overlap shadow. */
function drawOffsuitCard(
  ctx: CanvasRenderingContext2D,
  value: Card | null,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number,
  active: boolean,
  hasPrevOverlap: boolean,
  step: number,
  compact: boolean,
): void {
  const r = compact ? 5.5 : Math.round(w * 0.16);
  const x = -w / 2;
  const y = -h / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (angleDeg !== 0) ctx.rotate((angleDeg * Math.PI) / 180);

  // Soft drop-shadow cast onto the card behind
  if (hasPrevOverlap) {
    const shW = Math.min(7, Math.max(3.5, step * 0.18));
    ctx.save();
    rrect(ctx, x - shW, y + 1, shW + 3, h - 2, r);
    const sh = ctx.createLinearGradient(x - shW, 0, x + 1, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    sh.addColorStop(0.82, 'rgba(0,0,0,0.92)');
    sh.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = sh;
    ctx.fill();
    ctx.restore();
  }

  // Smooth card body: bright when active, muted grey when inactive/lost split
  const bodyLevel = active ? 15 : 4;
  rrect(ctx, x, y, w, h, r);
  ctx.fillStyle = grey(bodyLevel);
  ctx.fill();

  // Crisp hairline separation on overlapped active edge
  if (hasPrevOverlap && active) {
    ctx.save();
    rrect(ctx, x - 0.8, y - 0.8, w + 1.6, h + 1.6, r + 0.5);
    ctx.strokeStyle = grey(0);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    rrect(ctx, x, y, w, h, r);
    ctx.fillStyle = grey(bodyLevel);
    ctx.fill();
  }

  if (value === null) {
    // Minimalist diagonal-striped card back with generous outer frame
    const inset = compact ? 3.5 : 5.5;
    ctx.save();
    rrect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(2, r - 4));
    ctx.clip();
    ctx.strokeStyle = grey(0);
    ctx.lineWidth = compact ? 1.3 : 1.7;
    const pitch = compact ? 5.5 : 7.4;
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
  const ink = 0;

  if (compact) {
    const colX = x + Math.min(w / 2, Math.max(10, step / 2));
    ctx.font = font(12.5, 500);
    ctx.fillStyle = grey(ink);
    ctx.textAlign = 'center';
    ctx.fillText(rank, colX, y + 12);
    drawSuit(ctx, suit, colX, y + h - 11, 5.5, ink);
    ctx.restore();
    return;
  }

  const tight = step > 0 && step < 32;
  const colCenter = x + Math.min(Math.round(w * 0.31), Math.max(12, Math.round(step * 0.45)));
  const rankSize = tight ? 19 : h >= 80 ? 24 : 20;
  const rankY = y + Math.round(h * 0.28);

  ctx.save();
  ctx.font = font(rankSize, 500);
  ctx.fillStyle = grey(ink);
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

  const suitR = tight ? 7.2 : h >= 80 ? 9.2 : 7.6;
  const suitY = y + Math.round(h * 0.74);
  drawSuit(ctx, suit, colCenter, suitY, suitR, ink);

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
    ctx.font = font(13.5, 600);
    const tw = ctx.measureText(label).width;
    const pw = Math.max(28, Math.ceil(tw) + 12);
    const ph = 22;
    rrect(ctx, x, Math.round(cy - ph / 2), pw, ph, ph / 2);
    ctx.fillStyle = grey(15);
    ctx.fill();
    ctx.fillStyle = grey(0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + pw / 2, cy + 0.5);
  } else {
    const level = state === 'active' ? 13 : state === 'dealer' ? 10 : state === 'bust' ? 7 : 5;
    ctx.font = font(15, 500);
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
  ctx.font = font(15, 500);
  const scoreW = Math.max(24, Math.ceil(ctx.measureText(scoreText).width) + 10);
  const scoreGap = 10;

  const cardW = compact ? 33 : dealer ? 52 : split ? 54 : 62;
  const cardH = compact ? 41 : dealer ? 72 : split ? 76 : 86;
  const rows = compact ? 2 : 1;
  const count = Math.ceil(n / rows);

  const availCards = w - scoreW - scoreGap - 14;
  const idealStep = Math.round(cardW * 0.66);
  const step = count > 1 ? Math.min(idealStep, Math.max(19, Math.floor((availCards - cardW) / (count - 1)))) : 0;
  const cardsWidth = cardW + (count - 1) * step;
  const groupWidth = cardsWidth + scoreGap + scoreW;
  const left = Math.max(8, Math.round((w - groupWidth) / 2));
  const top = dealer ? (compact ? 2 : 8) : compact ? 38 : split ? 48 : 44;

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
            ? -2.2
            : 2.2
          : ((col / (count - 1)) * 2 - 1) * 2.8;
    const arcDrop = compact || count <= 2 ? 0 : Math.abs((col / (count - 1)) * 2 - 1) * 1.5;
    drawOffsuitCard(ctx, c, cx, cy + arcDrop, cardW, cardH, angle, active, col > 0, step, compact);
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
    const barW = Math.min(72, cardsWidth - 6);
    const barX = Math.round(left + (cardsWidth - barW) / 2);
    rrect(ctx, barX, 134, barW, 2.5, 1.25);
    ctx.fillStyle = grey(12);
    ctx.fill();
  }
}

function drawButtonsOffsuit(ctx: CanvasRenderingContext2D, w: number, h: number, s: Snapshot): void {
  const r = s.game.round;
  const bets = affordable(s.game.balance);

  if (!r) {
    ctx.font = font(12.5, 400);
    ctx.fillStyle = grey(8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hint = bets.length
      ? s.lang === 'es'
        ? 'Desliza · Toca para repartir'
        : 'Swipe · Tap to deal'
      : s.lang === 'es'
        ? 'Toca para recargar'
        : 'Tap to refill';
    ctx.fillText(hint, w / 2, h / 2 + 2);
    return;
  }

  const items = actionItems(s);
  if (!items.length) {
    ctx.font = font(13, 400);
    ctx.fillStyle = grey(8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.lang === 'es' ? 'Turno del crupier...' : 'Dealer playing...', w / 2, h / 2);
    return;
  }

  if (items.length === 1 && !items[0].icon) {
    const label = items[0].label;
    const canChangeBet = s.options.includes('deal') && bets.length > 1;
    ctx.font = font(13.5, 600);
    const tw = Math.ceil(ctx.measureText(label).width);
    const pw = Math.min(180, Math.max(108, tw + 38));
    const ph = 34;
    const x = Math.round((w - pw) / 2);
    const y = Math.round((h - ph) / 2);

    if (canChangeBet) {
      drawChevron(ctx, x - 14, h / 2, -1, 5, 8);
      drawChevron(ctx, x + pw + 14, h / 2, 1, 5, 8);
    }

    rrect(ctx, x, y, pw, ph, ph / 2);
    ctx.fillStyle = grey(15);
    ctx.fill();
    ctx.fillStyle = grey(0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 0.5);
    return;
  }

  const n = items.length;
  const labelSize = n >= 4 ? 10.5 : 11.5;
  ctx.font = font(labelSize, 500);
  const gap = n >= 4 ? 5 : 12;
  const btnH = 48;
  const y = Math.round((h - btnH) / 2);
  const rad = n >= 4 ? 18 : 22;

  const widths = items.map((item) => {
    const tw = Math.ceil(ctx.measureText(item.label).width);
    return n >= 4 ? Math.max(60, tw + 18) : Math.max(68, tw + 26);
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
    if (selected) {
      ctx.fillStyle = grey(15);
      ctx.fill();
    } else {
      ctx.fillStyle = grey(0);
      ctx.fill();
      rrect(ctx, x + 0.75, y + 0.75, bw - 1.5, btnH - 1.5, rad - 0.5);
      ctx.strokeStyle = grey(7);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    const cx = x + bw / 2;
    if (item.icon) {
      drawActionIcon(ctx, item.icon, cx, y + 15.5, selected ? 0 : 14);
    }
    ctx.font = font(labelSize, selected ? 600 : 500);
    ctx.fillStyle = grey(selected ? 0 : 13);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, cx, y + 33.5);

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
    ctx.font = font(26, 400);
    ctx.fillText(lang === 'es' ? 'Recarga' : 'Free', w / 2, h * 0.34);
    ctx.fillText(lang === 'es' ? 'gratuita' : 'refill', w / 2, h * 0.72);
    return;
  }
  ctx.font = font(27, 400);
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
  rrect(ctx, 4.5, 8.5, w - 9, h + 30, 34);
  ctx.strokeStyle = grey(4);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  const cy = bets.length ? 84 : 76;
  if (!bets.length) {
    drawOffsuitChip(ctx, '+' + number(1000, lang), w / 2, cy, 41, 'hero');
    return;
  }

  drawDownPointer(ctx, w / 2, 24, 5.5, 15);

  const pos = bets.findIndex((b) => b === bet);
  const sideOffsets = bets.length > 2 ? [-1, 1] : bets.length === 2 ? [1] : [];
  for (const delta of sideOffsets) {
    const val = bets[(pos + delta + bets.length) % bets.length];
    drawOffsuitChip(ctx, String(val), w / 2 + delta * 90, cy, 24, 'side');
  }

  drawOffsuitChip(ctx, String(bet), w / 2, cy, 39, 'hero');
}

// Headless g2-kit Framebuffer fallback (used when Canvas 2D is unavailable, e.g. Node unit tests).
function drawButtonsFb(f: Framebuffer, s: Snapshot) {
  const choices = actionItems(s).map((b) => b.label);
  if (!choices.length) {
    caption(f, labels(s.lang).dealer + ' ...', 144, 18, 9);
    return;
  }
  const widths = choices.map((c) => textWidth(c, font8x12));
  const spare = Math.min(76, Math.floor((284 - widths.reduce((a, b) => a + b, 0)) / choices.length) - 5);
  let x = Math.floor((f.width - widths.reduce((a, b) => a + b + spare + 5, 0) + 5) / 2);
  choices.forEach((label, i) => {
    const w = widths[i] + spare;
    const selected = i === s.selected;
    roundRect(f, x, 8, w, 36, 17, selected ? { fill: 15 } : { stroke: 7, width: 2 });
    caption(f, label, x + Math.floor(w / 2), 20, selected ? 0 : 12);
    x += w + 5;
  });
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
    if (r.hands.length === 2) return { lines: [`${t.hand} ${r.active + 1} / 2`], color: 3 };
    return { lines: [], color: 2 };
  }
  if (r.phase === 'dealer') return { lines: [], color: 2 };
  const net = profit(r);
  const delta = net === 0 ? '' : (net > 0 ? '+' : '') + number(net, lang);
  if (r.hands[0].outcome === 'blackjack') {
    return { lines: [t.blackjack, delta].filter(Boolean), color: 4 };
  }
  if (net > 0) return { lines: [t.won, delta], color: 4 };
  if (net < 0) return { lines: [t.loss, delta], color: 2 };
  return { lines: [t.push], color: 3 };
}

// Cache only the latest drawing per slot. The session separately deduplicates BLE sends.
export function createView() {
  const cache = new Map<string, { key: string; bytes: number[] }>();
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
            const chipY = 19;
            const chipR = hand.stake >= 100 ? 15.5 : 14;
            drawOffsuitChip(ctx, String(hand.stake), w / 2, chipY, chipR, active ? 'table' : 'dim');

            if (hand.outcome && split) {
              const sym =
                hand.outcome === 'win' || hand.outcome === 'blackjack'
                  ? `+${hand.stake}`
                  : hand.outcome === 'loss'
                    ? `-${hand.stake}`
                    : '=';
              ctx.font = font(12, 600);
              ctx.fillStyle = grey(hand.outcome === 'loss' ? 6 : 14);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(sym, w / 2 + chipR + 8, chipY + 0.5);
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

    paint(
      'buttons',
      [actionItems(s), s.selected, r?.phase ?? 'bet', bets.length],
      (ctx, w, h) => drawButtonsOffsuit(ctx, w, h, s),
      (f) => drawButtonsFb(f, s),
    );

    const noteInfo = formatNote(s);

    return {
      screen: 'table',
      variant: r?.phase ?? (bets.length ? 'betting' : 'refill'),
      layout,
      images,
      imagePriority: ['buttons', r?.active ? 'second' : 'first', 'dealer'],
      textContents: {
        balance: number(g.balance, lang),
        note: noteInfo.lines.map((l) => rightAlign(l, 126)).join('\n'),
        badge: r?.phase === 'settled' && !bets.length ? fitLine(t.broke, 126) : '',
      },
      textColors: {
        balance: 3,
        note: noteInfo.color,
        badge: 2,
      },
    };
  };
}
