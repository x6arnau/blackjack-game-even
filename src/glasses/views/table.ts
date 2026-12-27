import { Framebuffer } from 'g2-kit/core';
import { cardLabel, makeCard, rankOf, suitOf, type Card } from '../../domain/cards';
import { evaluate } from '../../domain/hand';
import { profit } from '../../domain/round';
import { affordable } from '../../domain/rules';
import { labels, number, status } from '../../i18n';
import type { Snapshot } from '../../store/game-store';
import { fallback, tableLayout } from '../layouts';
import {
  drawSuit,
  drawUpPointer,
  font,
  grey,
  hasCanvas2d,
  renderCanvasPng,
  rrect,
} from '../raster/canvas-hud';
import { caption, drawHand } from '../raster/card-sprites';
import { encodeGreyPng } from '../raster/grey-raster';
import type { HudRenderState, TextColor } from '../types';
import { centerLine, fitLine, getTextWidth } from '../utils';

const SPACE_W = getTextWidth(' ') || 5;
const PAD_LEFT = ' '.repeat(Math.round(getTextWidth('▶ ') / SPACE_W));
const PAD_RIGHT = ' '.repeat(Math.round(getTextWidth(' ◀') / SPACE_W));
const ACE_SPADES = makeCard('A', 'S');

function rightAlign(line: string, maxPx: number): string {
  const fitted = fitLine(line, maxPx);
  const pad = Math.max(0, maxPx - getTextWidth(fitted) - 4);
  return ' '.repeat(Math.floor(pad / SPACE_W)) + fitted;
}

function actionLabels(s: Snapshot): string[] {
  const t = labels(s.lang);
  if (s.options.includes('deal')) return [t.deal + ' · ' + s.game.bet];
  return s.options
    .filter((m): m is 'hit' | 'stand' | 'double' | 'split' | 'refill' => typeof m === 'string' && m !== 'reveal')
    .map((m) => t[m]);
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
    ctx.strokeStyle = grey(active ? 8 : 6);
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
  h: number,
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
  const top = dealer ? (compact ? 1 : 5) : compact ? 11 : split ? 12 : 11;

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
    rrect(ctx, barX, h - 9, barW, 3, 1.5);
    ctx.fillStyle = grey(15);
    ctx.fill();
  }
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

/**
 * Static Offsuit tabletop graphic below the native bet carousel.
 * Because it does not depend on the active stake, swiping stakes sends zero image frames (~60 ms).
 */
function drawBettingBackdropOffsuit(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  drawUpPointer(ctx, w / 2, 7, 6, 15);
  ctx.save();
  rrect(ctx, 10.5, 18.5, w - 21, h + 30, 32);
  ctx.strokeStyle = grey(4);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Subtle iconic A♠ + striped hole-card fan centered inside the tray
  drawOffsuitCard(ctx, ACE_SPADES, w / 2 - 19, 67, 48, 66, -4.5, true, true, false, 36, false);
  drawOffsuitCard(ctx, null, w / 2 + 19, 67, 48, 66, 4.5, true, true, true, 36, false);
}

/**
 * Instant native LVGL action bar (`textContainerUpgrade`, ~60 ms on G2 hardware).
 * Uses pixel-matched padding around unselected labels so words stay stationary as `▶ ... ◀` moves.
 */
function formatActions(s: Snapshot): { text: string; color: TextColor } {
  const maxW = 556;
  const r = s.game.round;
  const bets = affordable(s.game.balance);
  const t = labels(s.lang);

  if (!r) {
    if (!bets.length) return { text: centerLine(`▶ ${t.refill} ◀`, maxW), color: 4 };
    const hint = s.lang === 'es' ? 'Desliza · Toca para repartir' : 'Swipe · Tap to deal';
    return { text: centerLine(hint, maxW), color: 3 };
  }

  if (s.options.includes('deal')) {
    const btn = `▶ ${t.deal} · ${s.game.bet} ◀`;
    const line = bets.length > 1 ? `◁   ${btn}   ▷` : btn;
    return { text: centerLine(line, maxW), color: 4 };
  }

  const items = actionLabels(s);
  if (!items.length) {
    const msg = s.lang === 'es' ? 'Turno del crupier...' : 'Dealer playing...';
    return { text: centerLine(msg, maxW), color: 2 };
  }

  if (items.length === 1) return { text: centerLine(`▶ ${items[0]} ◀`, maxW), color: 4 };

  const slots = items.map((label, i) => (i === s.selected ? `▶ ${label} ◀` : `${PAD_LEFT}${label}${PAD_RIGHT}`));
  let gap = items.length >= 4 ? 3 : items.length === 3 ? 5 : 8;
  while (gap > 1 && getTextWidth(slots.join(' '.repeat(gap))) > maxW) gap--;
  return { text: centerLine(slots.join(' '.repeat(gap)), maxW), color: 4 };
}

/** Instant native stake carousel (Betting / Refill) or active single-hand stake (`◎ 10`). */
function formatBet(s: Snapshot): { text: string; color: TextColor } {
  const maxW = 540;
  const { game: g, lang } = s;
  const r = g.round;
  const bets = affordable(g.balance);

  if (!r) {
    if (!bets.length) return { text: centerLine(`▶  +${number(1000, lang)}  ◀`, maxW), color: 4 };
    const cur = `▶  ${g.bet}  ◀`;
    if (bets.length === 1) return { text: centerLine(cur, maxW), color: 4 };

    const pos = bets.findIndex((b) => b === g.bet);
    const curW = getTextWidth(cur);
    const curStart = Math.floor((maxW - curW) / 2);
    const gapPx = 40;
    const gap = ' '.repeat(Math.floor(gapPx / SPACE_W));

    if (bets.length === 2) {
      const next = String(bets[(pos + 1) % bets.length]);
      return { text: ' '.repeat(Math.floor(curStart / SPACE_W)) + cur + gap + next, color: 4 };
    }

    const prev = String(bets[(pos - 1 + bets.length) % bets.length]);
    const next = String(bets[(pos + 1) % bets.length]);
    const prevW = getTextWidth(prev);
    const prevStart = Math.max(0, curStart - gapPx - prevW);
    const gapL = Math.max(SPACE_W, curStart - prevStart - prevW);
    return {
      text:
        ' '.repeat(Math.floor(prevStart / SPACE_W)) +
        prev +
        ' '.repeat(Math.floor(gapL / SPACE_W)) +
        cur +
        gap +
        next,
      color: 4,
    };
  }

  return { text: centerLine(`◎ ${r.hands[0].stake}`, maxW), color: 4 };
}

type HandState = NonNullable<Snapshot['game']['round']>['hands'][number];

function formatSplitBet(hand: HandState, active: boolean): { text: string; color: TextColor } {
  let label = `◎ ${hand.stake}`;
  if (hand.outcome) {
    const sym =
      hand.outcome === 'win' || hand.outcome === 'blackjack'
        ? `+${hand.stake}`
        : hand.outcome === 'loss'
          ? `-${hand.stake}`
          : '=';
    label += `  ${sym}`;
  }
  const color: TextColor = !active ? 2 : hand.outcome === 'loss' ? 2 : 4;
  return { text: centerLine(label, 262), color };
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
  const btns = actionLabels(s);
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
      [r?.dealer, bets.length === 0 && !r],
      (ctx, w, h) => {
        if (r) {
          drawHandOffsuit(ctx, w, h, r.dealer, {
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
          caption(f, 'Twenty One', 144, 16, 15, true);
          caption(f, bets.length ? t.choose : t.free, 144, 54, 10);
        }
      },
    );

    if (r) {
      r.hands.forEach((hand, i) => {
        const active = r.phase === 'player' ? r.active === i : !(split && hand.outcome === 'loss');
        const evalRes = evaluate(hand.cards);
        const showSoft = r.phase === 'player' && evalRes.soft && evalRes.total < 21;
        const showBar = split && r.phase === 'player' && active;
        paint(
          i ? 'second' : 'first',
          [hand.cards, active, showSoft, showBar, split],
          (ctx, w, h) => {
            drawHandOffsuit(ctx, w, h, hand.cards, {
              dealer: false,
              active,
              split,
              playerTurn: r.phase === 'player',
            });
          },
          (f) => {
            drawHand(f, hand.cards, false, active);
          },
        );
      });
    } else {
      paint(
        'first',
        ['idle'],
        (ctx, w, h) => drawBettingBackdropOffsuit(ctx, w, h),
        (f) => drawHand(f, [ACE_SPADES], false, true),
      );
    }

    const actionsInfo = formatActions(s);
    const noteInfo = formatNote(s);
    const textContents: Record<string, string> = {
      actions: actionsInfo.text,
      balance: number(g.balance, lang),
      note: noteInfo.lines.map((l) => rightAlign(l, 126)).join('\n'),
      badge: r?.phase === 'settled' && !bets.length ? fitLine(t.broke, 126) : '',
    };
    const textColors: Record<string, TextColor> = {
      actions: actionsInfo.color,
      balance: 4,
      note: noteInfo.color,
      badge: 3,
    };

    if (split && r) {
      const active0 = r.phase === 'player' ? r.active === 0 : r.hands[0].outcome !== 'loss';
      const active1 = r.phase === 'player' ? r.active === 1 : r.hands[1].outcome !== 'loss';
      const b0 = formatSplitBet(r.hands[0], active0);
      const b1 = formatSplitBet(r.hands[1], active1);
      textContents.bet = b0.text;
      textContents.bet2 = b1.text;
      textColors.bet = b0.color;
      textColors.bet2 = b1.color;
    } else {
      const b = formatBet(s);
      textContents.bet = b.text;
      textColors.bet = b.color;
    }

    const imagePriority = split
      ? r?.phase === 'dealer'
        ? ['dealer', 'first', 'second']
        : [r?.active ? 'second' : 'first', r?.active ? 'first' : 'second', 'dealer']
      : r?.phase === 'dealer'
        ? ['dealer', 'first']
        : ['first', 'dealer'];

    return {
      screen: 'table',
      variant: r?.phase ?? (bets.length ? 'betting' : 'refill'),
      layout,
      images,
      imagePriority,
      textContents,
      textColors,
    };
  };
}
