// Table view regressions: text-only card columns list one card per line (split: one line per hand,
// hands 1–2 / 3–4), long split hands in text-only mode keep their newest cards, the SPLIT
// long press shows the rules summary, bet-limit notes, gesture flashes, and the header / bar never
// give the result away during dealer pacing.
import { describe, expect, it } from 'vitest';
import { cardLabel, parseCards, rankOf } from '../../../src/domain/cards';
import { LAYOUT_SPLIT_TEXT, LAYOUT_TABLE_TEXT, textBox } from '../../../src/glasses/layouts';
import { getTextWidth } from '../../../src/glasses/utils';
import { applyFlash, compose, defaultViewUi, sameRender, type ViewInput, type ViewUi } from '../../../src/glasses/views';
import { splitHandLine } from '../../../src/glasses/views/table';
import { CARD_BACK_TEXT, cardsColumn } from '../../../src/glasses/views/text-cards';
import type { GameState } from '../../../src/domain/game';
import { DEAL, HIT, SPLIT, STAND } from '../domain/helpers';
import { gameAfter, SPLIT_LONG } from './fixtures';

function view(game: GameState, ui: Partial<ViewUi>, textOnly = false, extra: Partial<ViewInput> = {}): ViewInput {
  return { game, lang: 'en', scanlines: true, textOnly, ui: { ...defaultViewUi(), screen: 'table', ...ui }, ...extra };
}

describe('text-only card columns', () => {
  it('TABLE_TEXT lists one card per line in deal order, the hole card as ▒▒ until the reveal', () => {
    const dealt = compose(view(gameAfter('KS 6H 5D 10C', [DEAL]), {}, true));
    expect(dealt.layout.key).toBe('table.text');
    expect(dealt.textContents.cardsD).toBe(`6♥\n${CARD_BACK_TEXT}`);
    expect(dealt.textContents.cardsA).toBe('K♠\n5◆');
    const settled = compose(view(gameAfter('10S 6H 9D 10C 10H', [DEAL, STAND]), {}, true));
    expect(settled.textContents.cardsD).toBe('6♥\n10♣\n10♥');
    // Before the deal both columns are blank.
    const betting = compose(view(gameAfter('10S 9H 10D 8C', []), {}, true));
    expect([betting.textContents.cardsD, betting.textContents.cardsA]).toEqual([' ', ' ']);
  });

  it('a hand longer than the column is spread evenly, a few cards per line (5 lines)', () => {
    const lines = textBox(LAYOUT_TABLE_TEXT, 'cardsA').lines;
    expect(lines).toBe(5);
    const five = compose(view(gameAfter('2S 10H 3D 8C 2H 2D 10C', [DEAL, HIT, HIT, HIT]), {}, true));
    expect(five.textContents.cardsA).toBe('2♠\n3◆\n2♥\n2◆\n10♣');
    const six = compose(view(gameAfter('AS 10H 2D 8C AH 2H AC 3C', [DEAL, HIT, HIT, HIT, HIT]), {}, true));
    expect(six.variant).toBe('player');
    expect(six.textContents.cardsA).toBe('A♠ 2◆\nA♥ 2♥\nA♣ 3♣');
  });

  it('cardsColumn: blank for no cards, never more lines than the box', () => {
    const px = textBox(LAYOUT_TABLE_TEXT, 'cardsA').px;
    expect(cardsColumn([], px, 5)).toBe(' ');
    expect(cardsColumn([null], px, 5)).toBe(CARD_BACK_TEXT);
    // Real columns hold 5 lines; a hand under 22 never needs more than 2–3 short cards per line.
    const cards = parseCards('2S 3S 4S 5S 6S 7S 8S 9S 10S')!;
    for (let lines = 5; lines <= 10; lines++) {
      const out = cardsColumn(cards, px, lines).split('\n');
      expect(out.length, `lines=${lines}`).toBeLessThanOrEqual(lines);
      // Every card stays, in deal order (ranks only when the suits would not fit); never a cut line.
      const shown = out.join(' ').split(' ');
      expect(shown.length, `lines=${lines}`).toBe(cards.length);
      shown.forEach((label, i) => expect(label.startsWith(rankOf(cards[i])), `lines=${lines}`).toBe(true));
      if (lines >= cards.length) expect(out, `lines=${lines}`).toEqual(cards.map(cardLabel));
    }
    // The longest real hand (11 cards) still fits the 5-line column without a cut.
    const longest = cardsColumn(parseCards('AS AH AD AC 2S 2H 2D 2C 3S 3H 3D')!, px, 5);
    expect(longest).not.toContain('...');
    expect(longest.split(/\s+/)).toEqual(['A', 'A', 'A', 'A', '2', '2', '2', '2', '3', '3', '3']);
    expect(longest.split('\n').length).toBeLessThanOrEqual(5);
  });

  it('SPLIT_TEXT: cardsA holds hands 1–2, cardsB hands 3–4, one line per hand', () => {
    const two = compose(view(gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]), {}, true));
    expect(two.layout.key).toBe('split.text');
    expect(two.textContents.cardsA).toBe('▶1 8♠ 3♠\n 2 8◆'); // hand 2 gets its second card when its turn comes
    expect(two.textContents.cardsB.trim()).toBe('');
    const three = compose(view(gameAfter('8S 9H 8D 7C 8H 2C 3S 2S', [DEAL, SPLIT, SPLIT]), {}, true));
    expect(three.layout.key).toBe('split.text');
    const a = three.textContents.cardsA.split('\n');
    const b = three.textContents.cardsB.split('\n');
    expect(a).toHaveLength(2);
    expect(a[0]).toMatch(/^▶1 /);
    expect(a[1]).toMatch(/^ 2 /);
    expect(b).toEqual([expect.stringMatching(/^ 3 /)]);
  });
});

describe('split text-only hands', () => {
  it('a 7-card split hand keeps its newest cards behind a leading …', () => {
    const game = SPLIT_LONG();
    const hand = game.round!.hands[0];
    expect(hand.cards.length).toBeGreaterThanOrEqual(7);
    const px = textBox(LAYOUT_SPLIT_TEXT, 'cardsA').px;
    const line = splitHandLine(hand, 0, true, px);
    expect(getTextWidth(line)).toBeLessThanOrEqual(px);
    expect(line.startsWith('▶1 …')).toBe(true);
    expect(line.endsWith(cardLabel(hand.cards[hand.cards.length - 1]))).toBe(true);
    expect(line.endsWith('...')).toBe(false);
    const state = compose(view(game, {}, true));
    expect(state.layout.key).toBe('split.text');
    expect(state.textContents.cardsA.split('\n')[0]).toBe(line);
  });

  it('a short hand is shown whole', () => {
    const game = gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]);
    const px = textBox(LAYOUT_SPLIT_TEXT, 'cardsA').px;
    expect(splitHandLine(game.round!.hands[0], 0, true, px)).toBe('▶1 8♠ 3♠');
  });
});

describe('table action bar feedback', () => {
  it('SPLIT long press swaps the hands summary for the rules summary on the hint line', () => {
    const game = gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]);
    const plain = compose(view(game, {}));
    const rules = compose(view(game, { showRules: true }));
    expect(plain.textContents.hint).toMatch(/^▶ HAND 1: 11 │ HAND 2: 8/);
    expect(rules.textContents.hint).toMatch(/^6 DECKS · S17/);
    // The actions stay on act line 1.
    expect(rules.textContents.act).toBe(plain.textContents.act);
    expect(plain.textContents.act).toMatch(/^\[ HIT \]/);
  });

  it('bet-limit notes take the hint line', () => {
    const game = gameAfter('10S 9H 10D 8C', []);
    expect(compose(view(game, { limitNote: 'min' })).textContents.hint).toBe('> MINIMUM BET: 10 CAPS');
    expect(compose(view(game, { limitNote: 'max' })).textContents.hint).toBe('> MAXIMUM BET: 500 CAPS');
    const es = compose({ ...view(game, { limitNote: 'min' }), lang: 'es' });
    expect(es.textContents.hint).toBe('> APUESTA MÍNIMA: 10 CHAPAS');
    // Text-only TABLE has no hint overlay: the note goes to act line 2.
    expect(compose(view(game, { limitNote: 'min' }, true)).textContents.act.split('\n')[1]).toBe('> MINIMUM BET: 10 CAPS');
  });

  it('a flash only changes the brightness of one box', () => {
    const game = gameAfter('10S 9H 10D 8C', []);
    const base = compose(view(game, {}));
    const flashed = compose(view(game, { flashBox: 'act' }));
    expect(flashed.textContents).toEqual(base.textContents);
    expect(flashed.images).toEqual(base.images);
    expect(flashed.textColors?.act).toBe(2);
    expect(sameRender(base, flashed)).toBe(false);
    expect(sameRender(base, compose(view(game, {})))).toBe(true);
    // Dim boxes light up instead (bar defaults to 2).
    expect(applyFlash(base, 'bar').textColors?.bar).toBe(4);
    expect(applyFlash(base, 'nope')).toBe(base);
  });
});

describe('dealer pacing does not leak the result', () => {
  it('header caps and the status bar come from the pre-settlement game', () => {
    const before = gameAfter('10S 6H 9D 10C 10H', [DEAL], { bet: 10, caps: 1000 });
    const after = gameAfter('10S 6H 9D 10C 10H', [DEAL, STAND], { bet: 10, caps: 1000 });
    expect(after.caps).toBe(1010);
    const turn = compose(view(before, {}));
    for (const pacingShown of [1, 2, 3]) {
      const frame = compose(view(after, { pacingShown }, false, { pacingBase: before }));
      expect(frame.variant).toBe('dealer');
      expect(frame.textContents.hdr).toBe(turn.textContents.hdr);
      expect(frame.textContents.bar).toBe(turn.textContents.bar);
    }
    const result = compose(view(after, {}));
    expect(result.textContents.hdr).toMatch(/CAPS 1,010$/);
  });
});
