// Renders the phone App on a fresh in-memory GameStore (seeded RNG), the way main.tsx renders it
// on the shared store.
import { render, type RenderResult } from '@testing-library/react';
import App, { type Tab } from '../../src/App';
import { seededRng } from '../../src/domain/rng';
import { GameStore } from '../../src/store/game-store';
import { memoryBackend, type StorageBackend } from '../../src/store/storage';

export type MemoryStorage = ReturnType<typeof memoryBackend>;

export function makeStore(storage: StorageBackend = memoryBackend(), seed = 1): GameStore {
  const store = new GameStore({ storage, rng: seededRng(seed), setTimer: () => 0 });
  store.load();
  return store;
}

/** Plays `rounds` full rounds: deal, decline insurance, stand on every hand. */
export function playRounds(store: GameStore, rounds: number): void {
  for (let i = 0; i < rounds; i++) {
    store.dispatch({ type: 'deal' });
    for (let guard = 0; guard < 10; guard++) {
      const round = store.getSnapshot().round;
      if (!round || round.phase === 'settled') break;
      if (round.phase === 'insurance') store.dispatch({ type: 'insurance', take: false });
      else store.dispatch({ type: 'action', action: 'stand' });
    }
  }
}

export interface Harness extends RenderResult {
  store: GameStore;
}

export function renderApp(options: { store?: GameStore; tab?: Tab; navigatorLanguage?: string } = {}): Harness {
  const store = options.store ?? makeStore();
  const r = render(<App store={store} navigatorLanguage={options.navigatorLanguage ?? 'en-GB'} initialTab={options.tab ?? 'play'} />);
  return { ...r, store };
}
