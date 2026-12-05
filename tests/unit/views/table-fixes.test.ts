// Table view regressions: long split hands in text-only mode keep their newest cards, the SPLIT
// long press shows the rules summary, bet-limit notes, gesture flashes, and the header / bar never
// give the result away during dealer pacing.
import { describe, expect, it } from 'vitest';
import { cardLabel } from '../../../src/domain/cards';
import { LAYOUT_SPLIT_TEXT, textBox } from '../../../src/glasses/layouts';
import { getTextWidth } from '../../../src/glasses/utils';
import { applyFlash, compose, defaultViewUi, sameRender, type ViewInput, type ViewUi } from '../../../src/glasses/views';
import { splitHandLine } from '../../../src/glasses/views/table';
import type { GameState } from '../../../src/domain/game';
import { DEAL, SPLIT, STAND } from '../domain/helpers';
import { gameAfter, SPLIT_LONG } from './fixtures';

function view(game: GameState, ui: Partial<ViewUi>, textOnly = false, extra: Partial<ViewInput> = {}): ViewInput {
  return { game, lang: 'en', scanlines: true, textOnly, ui: { ...defaultViewUi(), screen: 'table', ...ui }, ...extra };
}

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
