import { it, expect, vi, afterEach } from 'vitest';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend, STORAGE_KEYS } from '../../../src/store/storage';
import { seededRng } from '../../../src/domain/rng';
import { cards } from '../domain/helpers';
afterEach(() => vi.useRealTimers());
it('isolates old saves and preserves a live split, stake and language across a cold start', () => {
  const b = memoryBackend({ 'w21.game': 'old' });
  const g = new GameStore(b, seededRng(15), 'es', { stack: cards('8S TH 8C 8D 7H 2C') });
  expect(g.getSnapshot().game.balance).toBe(1000);
  g.connect(true);
  g.language('en');
  g.confirm(g.getSnapshot().revision);
  g.act('split', g.getSnapshot().revision, 'glasses');
  const next = new GameStore(b, seededRng(14), 'es');
  expect(next.getSnapshot().lang).toBe('en');
  expect(next.getSnapshot().game).toEqual(g.getSnapshot().game);
  expect(next.getSnapshot().game.round?.dealer).toHaveLength(1);
  expect(next.getSnapshot().game.balance).toBe(980);
  expect(b.get('w21.game')).toBe('old');
});
it('ignores a stale tap, pauses dealer while offline and resumes without double payout', () => {
  vi.useFakeTimers();
  const g = new GameStore(memoryBackend(), seededRng(5), 'es', { stack: cards('8S TH 6C 8D 5C') });
  g.confirm(0);
  expect(g.getSnapshot().game.round).toBeNull();
  g.connect(true);
  g.confirm(1);
  const id = g.getSnapshot().revision;
  vi.advanceTimersByTime(500);
  g.act('hit', id, 'phone');
  g.act('hit', id, 'glasses');
  g.confirm(g.getSnapshot().revision);
  expect(g.getSnapshot().game.round?.hands[0].cards).toHaveLength(3);
  vi.advanceTimersByTime(400);
  g.act('stand', g.getSnapshot().revision, 'glasses');
  g.connect(false);
  vi.advanceTimersByTime(5000);
  expect(g.getSnapshot().game.balance).toBe(990);
  g.connect(true);
  vi.advanceTimersByTime(5000);
  expect(g.getSnapshot().game.balance).toBe(1010);
  expect(g.getSnapshot().game.stats.hands).toBe(1);
});
it('keeps damaged saves for recovery and handles unwritable storage', () => {
  const b = memoryBackend({ [STORAGE_KEYS.game]: 'invalid' });
  const g = new GameStore(b, seededRng(22), 'en');
  expect(b.get(STORAGE_KEYS.corrupt)).toBe('invalid');
  b.set = () => false;
  g.connect(true);
  g.confirm(1);
  expect(g.getSnapshot().saved).toBe(false);
});

it('restores a dealer draw on cold start without paying twice', () => {
  vi.useFakeTimers();
  const storage = memoryBackend();
  const first = new GameStore(storage, seededRng(7), 'en', { stack: cards('TS 5D 9S 6C 7H') });
  first.connect(true);
  first.confirm(first.getSnapshot().revision);
  first.act('stand', first.getSnapshot().revision, 'glasses');
  vi.advanceTimersByTime(650);
  expect(first.getSnapshot().game.round?.dealer).toHaveLength(3);
  first.connect(false);
  for (let i = 0; i < 2; i++) {
    const next = new GameStore(storage, seededRng(9), 'es');
    next.connect(true);
    vi.advanceTimersByTime(3000);
    expect(next.getSnapshot().game.balance).toBe(1010);
    expect(next.getSnapshot().game.stats.hands).toBe(1);
    next.connect(false);
  }
});
it('deletes a damaged save copy on confirmed reset and retains language', () => {
  const storage = memoryBackend({ [STORAGE_KEYS.game]: 'invalid' });
  const g = new GameStore(storage, seededRng(6), 'en');
  g.language('es');
  g.reset();
  expect(storage.get(STORAGE_KEYS.corrupt)).toBeNull();
  expect(storage.get(STORAGE_KEYS.settings)).toBe('es');
});
