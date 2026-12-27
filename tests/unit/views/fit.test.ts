import { it, expect } from 'vitest';
import { createView } from '../../../src/glasses/views/table';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend } from '../../../src/store/storage';
import { seededRng } from '../../../src/domain/rng';
import { cards } from '../domain/helpers';
import { getTextWidth } from '@evenrealities/pretext';

for (const lang of ['en', 'es']) {
  it('updates bet and action focus via native text with zero image changes and hides the dealer in fallback ' + lang, () => {
    const g = new GameStore(memoryBackend(), seededRng(21), lang, { stack: cards('8S TH 8D KC 4S') });
    g.connect(true);
    const view = createView();

    // Swiping stake on the betting screen sends zero image updates and updates native `bet` text.
    const betBefore = view(g.getSnapshot());
    g.scroll(1);
    const betAfter = view(g.getSnapshot());
    expect(betAfter.images.first).toBe(betBefore.images.first);
    expect(betAfter.images.dealer).toBe(betBefore.images.dealer);
    expect(betAfter.textContents.bet).not.toBe(betBefore.textContents.bet);
    expect(getTextWidth(betAfter.textContents.bet)).toBeLessThanOrEqual(544);

    // Deal a 4-option pair and verify focus cycling updates native `actions` text with zero image changes.
    g.confirm(g.getSnapshot().revision);
    const before = view(g.getSnapshot());
    expect(g.getSnapshot().options).toHaveLength(4);
    expect(Object.keys(before.images).sort()).toEqual(['dealer', 'first']);
    g.scroll(1);
    const after = view(g.getSnapshot());
    expect(after.images.first).toBe(before.images.first);
    expect(after.images.dealer).toBe(before.images.dealer);
    expect(after.textContents.actions).not.toBe(before.textContents.actions);
    expect(getTextWidth(after.textContents.actions)).toBeLessThanOrEqual(560);
    expect(getTextWidth(after.textContents.bet)).toBeLessThanOrEqual(544);

    const text = view(g.getSnapshot(), true).textContents.body;
    expect(text).toContain('[?]');
    expect(text).not.toContain('K♣');
    for (const line of text.split('\n')) expect(getTextWidth(line)).toBeLessThanOrEqual(552);
  });
}
