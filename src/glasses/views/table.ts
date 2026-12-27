import { Framebuffer, roundRect, textWidth, font8x12, fillCircle } from 'g2-kit/core';
import { cardLabel } from '../../domain/cards';
import { evaluate } from '../../domain/hand';
import { affordable } from '../../domain/rules';
import { labels, number, status } from '../../i18n';
import type { Snapshot } from '../../store/game-store';
import { fallback, tableLayout } from '../layouts';
import { caption, chip, drawHand } from '../raster/card-sprites';
import { encodeGreyPng } from '../raster/grey-raster';
import type { HudRenderState } from '../types';
import { centerLine, fitLine } from '../utils';

function actions(s: Snapshot) {
  const t = labels(s.lang);
  if (s.options.includes('deal')) return [t.deal + '  ' + s.game.bet];
  return s.options.map((m) => (typeof m === 'number' || m === 'reveal' ? '' : t[m]));
}

function textTable(s: Snapshot): HudRenderState {
  const { game: g, lang, selected } = s;
  const r = g.round,
    t = labels(lang);
  const line = (cards: number[]) => cards.map(cardLabel).join(' ') + '   ' + evaluate(cards).total;
  const lines = ['Twenty One     ' + t.balance + ' ' + number(g.balance, lang), status(s)];
  if (r) {
    lines.push(t.dealer + '   ' + line(r.dealer) + (r.phase === 'player' ? '  [?]' : ''));
    r.hands.forEach((h, i) =>
      lines.push(
        (r.phase === 'player' && r.active === i ? '> ' : '') + line(h.cards) + '   (' + h.stake + ')',
      ),
    );
  } else lines.push(t.instructions);
  lines.push(
    '',
    actions(s)
      .map((a, i) => (i === selected ? '[ ' + a + ' ]' : a))
      .join('   '),
  );
  return {
    screen: 'table',
    variant: 'text',
    layout: fallback,
    images: {},
    textContents: { body: lines.map((l) => centerLine(l, 548)).join('\n') },
  };
}

function drawButtons(f: Framebuffer, s: Snapshot) {
  const choices = actions(s);
  if (!choices.length) {
    caption(f, labels(s.lang).dealer + ' ...', 144, 14, 9);
    return;
  }
  const widths = choices.map((c) => textWidth(c, font8x12));
  const spare = Math.min(76, Math.floor((284 - widths.reduce((a, b) => a + b, 0)) / choices.length) - 5);
  let x = Math.floor((f.width - widths.reduce((a, b) => a + b + spare + 5, 0) + 5) / 2);
  choices.forEach((label, i) => {
    const w = widths[i] + spare;
    const selected = i === s.selected;
    roundRect(f, x, 4, w, 36, 17, selected ? { fill: 15 } : { stroke: 7, width: 2 });
    caption(f, label, x + Math.floor(w / 2), 16, selected ? 0 : 12);
    x += w + 5;
  });
}

// Cache only the latest drawing per slot. The session separately deduplicates BLE sends.
export function createView() {
  const cache = new Map<string, { key: string; bytes: number[] }>();
  return function render(s: Snapshot, textOnly = false): HudRenderState {
    if (textOnly || !s.connected) return textTable(s);
    const { game: g, lang } = s,
      r = g.round,
      t = labels(lang);
    const split = r?.hands.length === 2;
    const layout = tableLayout(split);
    const images: HudRenderState['images'] = {};
    function paint(name: string, parts: unknown[], draw: (f: Framebuffer) => void) {
      const d = layout.image.find((i) => i.containerName === name)!;
      const key = JSON.stringify([d.width, lang, ...parts]);
      let item = cache.get(name);
      if (item?.key !== key) {
        const f = new Framebuffer(d.width, d.height);
        draw(f);
        item = { key, bytes: encodeGreyPng(f.data, f.width, f.height) };
        cache.set(name, item);
      }
      images[name] = item.bytes;
    }
    const bets = affordable(g.balance);
    paint('dealer', [r?.dealer, bets.length === 0 && !r], (f) => {
      if (r) drawHand(f, r.dealer, true);
      else {
        caption(f, 'Twenty One', 144, 22, 15, true);
        caption(f, bets.length ? t.choose : t.free, 144, 65, 10);
      }
    });
    if (r) {
      r.hands.forEach((hand, i) => {
        const active = r.phase !== 'player' || r.active === i;
        paint(i ? 'second' : 'first', [hand, active], (f) => {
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
        });
      });
    } else {
      paint('first', [g.bet, bets], (f) => {
        if (!bets.length) {
          caption(f, '+1000', 144, 52, 15, true);
          return;
        }
        const pos = bets.findIndex((b) => b === g.bet);
        const delta = bets.length > 2 ? [-1, 1] : bets.length === 2 ? [1] : [];
        for (const i of delta) chip(f, bets[(pos + i + bets.length) % bets.length], 144 + i * 89, 60, false);
        fillCircle(f, 144, 60, 37, 15);
        stroke(f);
        caption(f, String(g.bet), 144, 48, 0, true);
        caption(f, lang === 'es' ? 'Desliza para elegir' : 'Swipe to choose', 144, 116, 11);
      });
    }
    paint('buttons', [actions(s), s.selected], (f) => drawButtons(f, s));
    const msg = status(s);
    const note = !s.saved
      ? lang === 'es'
        ? 'Error al\nguardar'
        : 'Save failed'
      : !r
        ? ''
        : r.phase === 'settled'
          ? msg.replace(' ', '\n')
          : r.phase === 'player' && split
            ? t.hand + ' ' + (r.active + 1)
            : msg;
    return {
      screen: 'table',
      variant: r?.phase ?? (bets.length ? 'betting' : 'refill'),
      layout,
      images,
      imagePriority: ['buttons', r?.active ? 'second' : 'first', 'dealer'],
      textContents: {
        balance: t.balance + '\n' + number(g.balance, lang),
        note: note
          .split('\n')
          .map((l) => fitLine(l, 135))
          .join('\n'),
        badge: r?.phase === 'settled' && !bets.length ? t.broke : '',
      },
    };
  };
}

function stroke(f: Framebuffer) {
  fillCircle(f, 144, 60, 33, 0);
  fillCircle(f, 144, 60, 31, 15);
}
