import { it, expect } from 'vitest';
import { createView } from '../../../src/glasses/views/table';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend } from '../../../src/store/storage';
import { seededRng } from '../../../src/domain/rng';
import { cards } from '../domain/helpers';
import { getTextWidth } from '@evenrealities/pretext';
for (const lang of ['en', 'es']) {
  it('reuses card images when changing focus and hides the dealer in fallback ' + lang, () => {
    const g = new GameStore(memoryBackend(), seededRng(21), lang, { stack: cards('8S TH 8D KC 4S') });
    g.connect(true);
    g.confirm(1);
    const view = createView();
    const before = view(g.getSnapshot());
    expect(g.getSnapshot().options).toHaveLength(4);
    g.scroll(1);
    const after = view(g.getSnapshot());
    expect(after.images.first).toBe(before.images.first);
    expect(after.images.dealer).toBe(before.images.dealer);
    expect(after.images.buttons).not.toEqual(before.images.buttons);
    const text = view(g.getSnapshot(), true).textContents.body;
    expect(text).toContain('[?]');
    expect(text).not.toContain('K♣');
    for (const line of text.split('\n')) expect(getTextWidth(line)).toBeLessThanOrEqual(552);
  });
}
