import { moves, newGame, reduce, type Game, type Move } from '../domain/game';
import { type Rng } from '../domain/rng';
import { stackShoe } from '../domain/shoe';
import type { Card } from '../domain/cards';
import { loadGame } from './save';
import { removeKey, readKey, writeKey, type StorageBackend } from './storage';

export type Lang = 'es' | 'en';
export interface Snapshot {
  game: Game;
  connected: boolean;
  lang: Lang;
  revision: number;
  selected: number;
  options: Move[];
  saved: boolean;
}

export class GameStore {
  private game: Game;
  private state: Snapshot;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private lastSource?: 'phone' | 'glasses';
  private lastAt = -Infinity;

  constructor(
    private storage: StorageBackend,
    private rng: Rng,
    locale: string,
    dev: { stack?: Card[]; balance?: number } = {},
  ) {
    this.game = loadGame(storage) ?? newGame(rng, dev.balance);
    if (dev.stack) this.game.shoe = stackShoe(this.game.shoe, dev.stack);
    const lang = readKey(storage, 'settings');
    this.state = {
      game: this.visible(),
      connected: false,
      selected: 0,
      revision: 0,
      saved: true,
      lang: lang === 'es' || lang === 'en' ? lang : locale.startsWith('es') ? 'es' : 'en',
      options: moves(this.game),
    };
  }

  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private visible(): Game {
    const { round } = this.game;
    if (round?.phase !== 'player') return this.game;
    return { ...this.game, round: { ...round, dealer: round.dealer.slice(0, 1) } };
  }

  private publish(change: Partial<Snapshot>) {
    this.state = { ...this.state, ...change, revision: this.state.revision + 1 };
    for (const fn of this.listeners) fn();
  }

  private commit(game: Game) {
    this.game = game;
    const saved = writeKey(this.storage, 'game', JSON.stringify({ version: 1, game }));
    this.publish({ game: this.visible(), options: moves(game), selected: 0, saved });
    this.scheduleDealer();
  }

  private scheduleDealer() {
    clearTimeout(this.timer);
    if (!this.state.connected || this.game.round?.phase !== 'dealer') return;
    this.timer = setTimeout(() => {
      if (this.state.connected && this.game.round?.phase === 'dealer')
        this.commit(reduce(this.game, 'reveal', this.rng));
    }, 650);
  }

  connect(connected: boolean) {
    if (connected === this.state.connected) return;
    this.publish({ connected });
    this.scheduleDealer();
  }

  language(lang: Lang) {
    const saved = writeKey(this.storage, 'settings', lang);
    this.publish({ lang, saved: saved && this.state.saved });
  }

  reset() {
    if (this.game.round && this.game.round.phase !== 'settled') return;
    removeKey(this.storage, 'corrupt');
    this.commit(newGame(this.rng));
  }

  // Both screens submit a decision against the view the user actually saw.
  act(move: Move, revision: number, source: 'phone' | 'glasses') {
    if (!this.state.connected || revision !== this.state.revision || !this.state.options.includes(move))
      return;
    const now = performance.now();
    // A physical tap may arrive over Bluetooth after the matching touchscreen press.
    if (this.lastSource !== source && now - this.lastAt < 220) return;
    const next = reduce(this.game, move, this.rng);
    if (next === this.game) return;
    this.lastAt = now;
    this.lastSource = source;
    this.commit(next);
  }

  scroll(delta: 1 | -1) {
    const { connected, options, selected, revision } = this.state;
    if (!connected || !options.length) return;
    const bets = options.filter((x): x is number => typeof x === 'number');
    if (bets.length) {
      const index = bets.indexOf(this.game.bet);
      this.act(bets[(index + delta + bets.length) % bets.length], revision, 'glasses');
    } else if (options.length > 1) {
      this.publish({ selected: (selected + delta + options.length) % options.length });
    }
  }

  confirm(revision: number) {
    const { options, selected } = this.state;
    const move = options.includes('deal') ? 'deal' : options[selected];
    if (move !== undefined) this.act(move, revision, 'glasses');
  }
}
