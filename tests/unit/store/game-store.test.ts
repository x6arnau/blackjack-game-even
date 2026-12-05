import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCards } from '../../../src/domain/cards';
import { seededRng } from '../../../src/domain/rng';
import { DEFAULT_RULES } from '../../../src/domain/rules';
import { BET_SAVE_DEBOUNCE_MS, GameStore } from '../../../src/store/game-store';
import { deserializeGame } from '../../../src/store/save';
import { defaultSettings, loadSettings } from '../../../src/store/settings';
import { memoryBackend, STORAGE_KEYS, type StorageBackend } from '../../../src/store/storage';

function makeStore(storage = memoryBackend(), seed = 1) {
  const store = new GameStore({ storage, rng: seededRng(seed), now: () => 1_000 });
  return { store, storage };
}

function saved(storage: ReturnType<typeof memoryBackend>) {
  const raw = storage.data.get(STORAGE_KEYS.game);
  return raw ? deserializeGame(raw) : null;
}

describe('GameStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts fresh without a save', () => {
    const { store } = makeStore();
    expect(store.load()).toBe('fresh');
    expect(store.getSnapshot().caps).toBe(1000);
    expect(store.getSettings()).toEqual(defaultSettings());
  });

  it('saves and resumes mid player turn', () => {
    const { store, storage } = makeStore();
    store.load();
    store.dispatch({ type: 'setBet', bet: 100 });
    store.stackNextDeal(parseCards('8S 9H 8D 7C 3S 10S 5D 2S')!);
    expect(store.dispatch({ type: 'deal' }).error).toBeUndefined();
    store.dispatch({ type: 'action', action: 'split' });
    const before = store.getSnapshot();
    expect(before.round?.phase).toBe('player');
    expect(saved(storage)).toEqual(before);

    // Cold restart: a new store on the same storage.
    const { store: again } = makeStore(storage, 99);
    expect(again.load()).toBe('restored');
    expect(again.getSnapshot()).toEqual(before);
    expect(again.dispatch({ type: 'action', action: 'stand' }).error).toBeUndefined();
    const r = again.getSnapshot().round!;
    expect(r.active).toBe(1);
    expect(r.hands[1].cards).toHaveLength(2);
  });

  it('backs up a corrupt save and starts fresh', () => {
    const storage = memoryBackend({ [STORAGE_KEYS.game]: '{"v":1,"caps":' });
    const { store } = makeStore(storage);
    expect(store.load()).toBe('corrupt');
    expect(storage.data.get(STORAGE_KEYS.corrupt)).toBe('{"v":1,"caps":');
    expect(store.getSnapshot().caps).toBe(1000);
    expect(saved(storage)).toEqual(store.getSnapshot());
  });

  it('treats an invalid shape as corrupt', () => {
    const storage = memoryBackend({ [STORAGE_KEYS.game]: JSON.stringify({ v: 1, caps: -3 }) });
    const { store } = makeStore(storage);
    expect(store.load()).toBe('corrupt');
    expect(storage.data.get(STORAGE_KEYS.corrupt)).toContain('-3');
  });

  it('debounces bet changes by 500 ms', () => {
    const { store, storage } = makeStore();
    store.load();
    store.dispatch({ type: 'deal' });
    store.dispatch({ type: 'action', action: 'stand' });
    while (store.getSnapshot().round?.phase !== 'settled') {
      const phase = store.getSnapshot().round?.phase;
      store.dispatch(phase === 'insurance' ? { type: 'insurance', take: false } : { type: 'action', action: 'stand' });
    }
    const betBefore = saved(storage)!.bet;
    store.dispatch({ type: 'stepBet', dir: 1 });
    store.dispatch({ type: 'stepBet', dir: 1 });
    expect(store.getSnapshot().bet).not.toBe(betBefore);
    expect(saved(storage)!.bet).toBe(betBefore);
    vi.advanceTimersByTime(BET_SAVE_DEBOUNCE_MS - 1);
    expect(saved(storage)!.bet).toBe(betBefore);
    store.dispatch({ type: 'stepBet', dir: 1 }); // restarts the window
    vi.advanceTimersByTime(BET_SAVE_DEBOUNCE_MS - 1);
    expect(saved(storage)!.bet).toBe(betBefore);
    vi.advanceTimersByTime(1);
    expect(saved(storage)!.bet).toBe(store.getSnapshot().bet);
  });

  it('flush writes a pending bet save at once', () => {
    const { store, storage } = makeStore();
    store.load();
    store.dispatch({ type: 'setBet', bet: 200 });
    expect(saved(storage)).toBeNull();
    store.flush();
    expect(saved(storage)!.bet).toBe(200);
    vi.advanceTimersByTime(1_000);
    expect(saved(storage)!.bet).toBe(200);
  });

  it('other events persist synchronously and cancel the pending debounce', () => {
    const { store, storage } = makeStore();
    store.load();
    store.dispatch({ type: 'setBet', bet: 50 });
    store.dispatch({ type: 'deal' });
    expect(saved(storage)!.round).not.toBeNull();
    expect(saved(storage)!.bet).toBe(50);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('snapshots are new references on change and stable otherwise', () => {
    const { store } = makeStore();
    store.load();
    const fn = vi.fn();
    const unsubscribe = store.subscribe(fn);
    const a = store.getSnapshot();
    expect(store.getSnapshot()).toBe(a);
    const err = store.dispatch({ type: 'action', action: 'hit' });
    expect(err.error).toBe('not-player-turn');
    expect(store.getSnapshot()).toBe(a);
    expect(fn).not.toHaveBeenCalled();
    store.dispatch({ type: 'setBet', bet: 20 });
    expect(store.getSnapshot()).not.toBe(a);
    expect(fn).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.dispatch({ type: 'setBet', bet: 30 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('returns reducer effects', () => {
    const { store } = makeStore();
    store.load();
    store.stackNextDeal(parseCards('AS 5H KD 6C')!);
    const res = store.dispatch({ type: 'deal' });
    expect(res.effects.some((e) => e.type === 'roundSettled')).toBe(true);
  });

  it('updateSettings persists and applies rule overrides', () => {
    const { store, storage } = makeStore();
    store.load();
    const s0 = store.getSettings();
    store.updateSettings({ lang: 'es', scanlines: false });
    expect(store.getSettings()).not.toBe(s0);
    expect(loadSettings(storage)).toMatchObject({ lang: 'es', scanlines: false });
    store.updateSettings({ ruleOverrides: { hitSoft17: true, decks: 2 } });
    expect(store.getSnapshot().rules.hitSoft17).toBe(true);
    expect(store.getSnapshot().rules.decks).toBe(2);
    expect(saved(storage)!.rules.hitSoft17).toBe(true);
    // Removing the override restores the default.
    store.updateSettings({ ruleOverrides: {} });
    expect(store.getSnapshot().rules).toEqual({ ...DEFAULT_RULES });
  });

  it('rule overrides mid-round wait for the next deal', () => {
    const { store } = makeStore();
    store.load();
    store.stackNextDeal(parseCards('10S 9H 6D 8C')!);
    store.dispatch({ type: 'deal' });
    store.updateSettings({ ruleOverrides: { lateSurrender: false } });
    expect(store.getSnapshot().rules.lateSurrender).toBe(true);
    expect(store.getSnapshot().pendingRules?.lateSurrender).toBe(false);
  });

  it('fresh games use the stored rule overrides', () => {
    const storage = memoryBackend({ [STORAGE_KEYS.settings]: JSON.stringify({ v: 1, lang: 'en', scanlines: true, ruleOverrides: { hitSoft17: true } }) });
    const { store } = makeStore(storage);
    store.load();
    expect(store.getSnapshot().rules.hitSoft17).toBe(true);
    expect(store.getSettings().lang).toBe('en');
  });

  it('settings fall back to defaults when unreadable', () => {
    const storage = memoryBackend({ [STORAGE_KEYS.settings]: '{oops' });
    expect(loadSettings(storage)).toEqual(defaultSettings());
    const other = memoryBackend({ [STORAGE_KEYS.settings]: JSON.stringify({ v: 1, lang: 'fr', scanlines: 'no', ruleOverrides: { das: 'x', decks: 4 } }) });
    expect(loadSettings(other)).toEqual({ v: 1, lang: null, scanlines: true, ruleOverrides: { decks: 4 } });
  });

  it('resetAll wipes the game and settings', () => {
    const { store, storage } = makeStore();
    store.load();
    store.updateSettings({ lang: 'es', ruleOverrides: { das: false } });
    store.dispatch({ type: 'deal' });
    store.resetAll();
    expect(store.getSnapshot().round).toBeNull();
    expect(store.getSnapshot().caps).toBe(1000);
    expect(store.getSettings()).toEqual(defaultSettings());
    expect(storage.data.has(STORAGE_KEYS.settings)).toBe(false);
    expect(saved(storage)).toEqual(store.getSnapshot());
  });

  it('a failing listener does not break dispatch', () => {
    const { store } = makeStore();
    store.load();
    store.subscribe(() => {
      throw new Error('boom');
    });
    expect(() => store.dispatch({ type: 'setBet', bet: 20 })).not.toThrow();
  });
});

describe('GameStore resilience', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Memory backend whose next `failures` game writes fail. */
  function flaky(failures: number) {
    const mem = memoryBackend();
    let left = failures;
    const backend: StorageBackend = {
      get: (k) => mem.get(k),
      set: (k, v) => {
        if (k === STORAGE_KEYS.game && left > 0) {
          left--;
          return false;
        }
        return mem.set(k, v);
      },
      remove: (k) => mem.remove(k),
    };
    return { backend, mem, fail: (n: number) => (left = n) };
  }

  it('a failed debounced write stays dirty and flush retries it', () => {
    const f = flaky(0);
    const store = new GameStore({ storage: f.backend, rng: seededRng(1), now: () => 1 });
    store.load();
    f.fail(1);
    store.dispatch({ type: 'setBet', bet: 200 });
    vi.advanceTimersByTime(BET_SAVE_DEBOUNCE_MS);
    expect(saved(f.mem)?.bet).not.toBe(200);
    expect(store.hasUnsavedChanges()).toBe(true);
    store.flush();
    expect(saved(f.mem)!.bet).toBe(200);
    expect(store.hasUnsavedChanges()).toBe(false);
  });

  it('a failed synchronous write is retried by flush', () => {
    const f = flaky(0);
    const store = new GameStore({ storage: f.backend, rng: seededRng(1), now: () => 1 });
    store.load();
    f.fail(1);
    store.dispatch({ type: 'deal' });
    expect(saved(f.mem)?.round ?? null).toBeNull();
    store.flush();
    expect(saved(f.mem)).toEqual(store.getSnapshot());
  });

  it('debounce holds with a custom setTimer and no clearTimer', () => {
    vi.useRealTimers();
    let now = 0;
    const timers: { at: number; fn: () => void }[] = [];
    const advance = (ms: number) => {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        timers.shift();
        now = t.at;
        t.fn();
      }
      now = end;
    };
    const storage = memoryBackend();
    const store = new GameStore({ storage, rng: seededRng(1), now: () => now, setTimer: (fn, ms) => timers.push({ at: now + ms, fn }) });
    store.load();
    const writes: number[] = [];
    const set = storage.set.bind(storage);
    storage.set = (k, v) => {
      if (k === STORAGE_KEYS.game) writes.push(now);
      return set(k, v);
    };
    store.dispatch({ type: 'stepBet', dir: 1 });
    advance(400);
    store.dispatch({ type: 'stepBet', dir: 1 });
    advance(499);
    expect(writes).toEqual([]);
    advance(1);
    expect(writes).toEqual([900]);
    expect(saved(storage)!.bet).toBe(store.getSnapshot().bet);
    advance(5_000);
    expect(writes).toEqual([900]);
  });

  it('resumes from the insurance phase after a cold restart', () => {
    const storage = memoryBackend();
    const store = new GameStore({ storage, rng: seededRng(1), now: () => 1 });
    store.load();
    store.dispatch({ type: 'setBet', bet: 100 });
    store.stackNextDeal(parseCards('10S AH 9D KC')!); // dealer A up, 10 hole: blackjack
    store.dispatch({ type: 'deal' });
    expect(store.getSnapshot().round!.phase).toBe('insurance');
    const capsBefore = store.getSnapshot().caps;

    const again = new GameStore({ storage, rng: seededRng(42), now: () => 2 });
    expect(again.load()).toBe('restored');
    expect(again.getSnapshot()).toEqual(store.getSnapshot());
    expect(again.dispatch({ type: 'insurance', take: true }).error).toBeUndefined();
    const g = again.getSnapshot();
    expect(g.round!.phase).toBe('settled');
    expect(g.round!.dealerBlackjack).toBe(true);
    // Insurance 50 staked and paid 3x (150); main bet 100 lost: net 0 for the round.
    expect(g.caps).toBe(capsBefore - 50 + 150);
    expect(saved(storage)).toEqual(g);
  });
});
