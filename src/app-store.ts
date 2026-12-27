import { parseCards } from './domain/cards';
import { cryptoRng, seededRng } from './domain/rng';
import { GameStore } from './store/game-store';
import { localStorageBackend, removeKey } from './store/storage';

const storage = localStorageBackend(console.warn);

function simulatorGame() {
  const query = new URLSearchParams(location.search);
  if (query.get('reset') === '1') {
    removeKey(storage, 'game');
    removeKey(storage, 'settings');
  }
  const balance = query.get('balance');
  return new GameStore(
    storage,
    query.has('seed') ? seededRng(query.get('seed')!) : cryptoRng(),
    query.get('lang') ?? navigator.language,
    {
      stack: parseCards(query.get('stack') ?? '') ?? undefined,
      balance: balance !== null && /^\d+$/.test(balance) ? Number(balance) : undefined,
    },
  );
}

export const gameStore = import.meta.env.DEV
  ? simulatorGame()
  : new GameStore(storage, cryptoRng(), navigator.language);
