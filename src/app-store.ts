// The single GameStore instance shared by the phone UI (React) and the glasses HUD, backed by
// localStorage. Dev-only URL parameters (ignored in production builds) drive the simulator
// scenarios and screenshots:
//   ?reset=1          start from a fresh save (clears w21.* keys)
//   ?seed=<n|text>    deterministic shuffles (seeded RNG)
//   ?stack=AS,KH,…    put these cards on top of the shoe for the next deal
//                     (deal order: player, dealer up, player, dealer hole, then hits/draws)
//   ?lang=en|es       force the language
//   ?caps=<n>         set the bankroll (e.g. caps=0 for the broke screen)
//   ?xp=<n>           set the XP total (level-up shots)
//   ?boot=0           skip the boot sequence
import { parseCards, type Card } from './domain/cards';
import { cryptoRng, seededRng } from './domain/rng';
import { GameStore, type LoadStatus } from './store/game-store';
import { localStorageBackend, removeKey } from './store/storage';
import type { Lang } from './store/settings';

export interface DevParams {
  reset: boolean;
  seed?: string;
  stack?: Card[];
  lang?: Lang;
  caps?: number;
  xp?: number;
  boot: boolean;
}

export function readDevParams(search: string): DevParams {
  const q = new URLSearchParams(search);
  const stack = q.get('stack');
  const lang = q.get('lang');
  const caps = q.get('caps');
  const xp = q.get('xp');
  return {
    reset: q.get('reset') === '1',
    seed: q.get('seed') ?? undefined,
    stack: stack ? (parseCards(stack) ?? undefined) : undefined,
    lang: lang === 'en' || lang === 'es' ? lang : undefined,
    caps: caps !== null && /^\d+$/.test(caps) ? Number(caps) : undefined,
    xp: xp !== null && /^\d+$/.test(xp) ? Number(xp) : undefined,
    boot: q.get('boot') !== '0',
  };
}

const search = typeof window !== 'undefined' ? window.location.search : '';
export const devParams: DevParams = import.meta.env.DEV ? readDevParams(search) : { reset: false, boot: true };

const storage = localStorageBackend((err) => console.warn('[w21] storage error', err));
if (devParams.reset) {
  removeKey(storage, 'game');
  removeKey(storage, 'settings');
}

export const gameStore = new GameStore({
  storage,
  rng: devParams.seed !== undefined ? seededRng(devParams.seed) : cryptoRng(),
});
export const loadStatus: LoadStatus = gameStore.load();

if (devParams.lang) gameStore.updateSettings({ lang: devParams.lang });
if (devParams.caps !== undefined) gameStore.devSetCaps(devParams.caps);
if (devParams.xp !== undefined) gameStore.devSetXp(devParams.xp);
if (devParams.stack) gameStore.stackNextDeal(devParams.stack);
