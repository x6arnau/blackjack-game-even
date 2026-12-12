// Observable game store shared by the phone UI and the glasses HUD.
//   - getSnapshot() returns a new object reference after every change (useSyncExternalStore).
//   - dispatch(event) reduces, notifies and persists synchronously, except setBet / stepBet,
//     whose saves are debounced (BET_SAVE_DEBOUNCE_MS) so a burst of swipes costs one write.
//   - flush() writes a pending debounced save now (FOREGROUND_EXIT / SYSTEM_EXIT). A failed write
//     (quota, privacy mode) keeps the store dirty, so flush() and the next change retry it.
//   - load(): an unreadable save is copied to `w21.game.corrupt` and a fresh game starts.
import type { Card } from '../domain/cards';
import { newGame, reduce, stackNextDeal, type GameEffect, type GameEvent, type GameState } from '../domain/game';
import { levelForXp } from '../domain/progression';
import type { Rng } from '../domain/rng';
import { DEFAULT_RULES, validateRules, type RulesConfig } from '../domain/rules';
import { deserializeGame, serializeGame } from './save';
import { defaultSettings, loadSettings, sanitizeSettings, saveSettings, type Settings } from './settings';
import { readKey, removeKey, writeKey, type StorageBackend } from './storage';

export const BET_SAVE_DEBOUNCE_MS = 500;

export type LoadStatus = 'fresh' | 'restored' | 'corrupt';

export interface GameStoreOptions {
  storage: StorageBackend;
  rng: Rng;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  /**
   * Cancels a setTimer handle. Optional even with a custom setTimer: superseded timers are also
   * ignored through a generation check, so the debounce holds when they cannot be cancelled.
   */
  clearTimer?: (handle: unknown) => void;
  debounceMs?: number;
}

export interface DispatchResult {
  effects: GameEffect[];
  error?: string;
}

export type SettingsPatch = Partial<Omit<Settings, 'v'>>;

/** DEFAULT_RULES with the user's overrides applied. */
export function rulesFromSettings(settings: Settings): RulesConfig {
  return validateRules({ ...DEFAULT_RULES, ...settings.ruleOverrides });
}

export class GameStore {
  private readonly storage: StorageBackend;
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly debounceMs: number;
  private state: GameState;
  private settings: Settings;
  private listeners = new Set<() => void>();
  private timer: unknown = null;
  /** Bumped on every schedule / cancel; a timer callback from an older generation is ignored. */
  private timerGen = 0;
  /** The in-memory state has changes not yet written successfully. */
  private dirty = false;

  constructor(opts: GameStoreOptions) {
    this.storage = opts.storage;
    this.rng = opts.rng;
    this.now = opts.now ?? (() => Date.now());
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    // A custom setTimer's handles mean nothing to clearTimeout: without a matching clearTimer,
    // cancelling is a no-op and the generation check drops stale callbacks.
    this.clearTimer =
      opts.clearTimer ?? (opts.setTimer ? () => undefined : (h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.debounceMs = opts.debounceMs ?? BET_SAVE_DEBOUNCE_MS;
    this.settings = defaultSettings();
    this.state = newGame(rulesFromSettings(this.settings), this.rng);
  }

  /** Reads settings and the saved game. Never throws. */
  load(): LoadStatus {
    this.cancelTimer();
    this.settings = loadSettings(this.storage);
    const raw = readKey(this.storage, 'game');
    let status: LoadStatus;
    if (raw === null) {
      this.state = newGame(rulesFromSettings(this.settings), this.rng);
      status = 'fresh';
    } else {
      const restored = deserializeGame(raw);
      if (restored) {
        this.state = restored;
        status = 'restored';
      } else {
        writeKey(this.storage, 'corrupt', raw);
        this.state = newGame(rulesFromSettings(this.settings), this.rng);
        this.persist();
        status = 'corrupt';
      }
    }
    this.notify();
    return status;
  }

  getSnapshot = (): GameState => this.state;

  getSettings = (): Settings => this.settings;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  dispatch(event: GameEvent): DispatchResult {
    const res = reduce(this.state, event, this.rng);
    if (res.state !== this.state) {
      this.state = res.state;
      if (event.type === 'setBet' || event.type === 'stepBet') this.schedule();
      else this.persist();
      this.notify();
    }
    return res.error !== undefined ? { effects: res.effects, error: res.error } : { effects: res.effects };
  }

  /** Writes a pending (or previously failed) save immediately. */
  flush(): void {
    if (this.dirty) this.persist();
  }

  /** True while a change has not been written successfully (debounce pending or write failed). */
  hasUnsavedChanges(): boolean {
    return this.dirty;
  }

  /** Saves settings; a ruleOverrides change is applied to the game through `setRules`. */
  updateSettings(patch: SettingsPatch): DispatchResult {
    const next = sanitizeSettings({ ...this.settings, ...patch, v: 1 });
    this.settings = next;
    saveSettings(this.storage, next);
    let result: DispatchResult = { effects: [] };
    if (patch.ruleOverrides !== undefined) {
      result = this.dispatch({ type: 'setRules', rules: rulesFromSettings(next) });
    }
    this.notify();
    return result;
  }

  /** Dev/test: the next deal uses `cards` in order. */
  stackNextDeal(cards: readonly Card[]): void {
    this.state = stackNextDeal(this.state, cards, this.rng);
    this.persist();
    this.notify();
  }

  /** Dev only (`?caps=`): sets the bankroll between rounds (broke screen, high-roller shots). */
  devSetCaps(caps: number): void {
    if (this.state.round && this.state.round.phase !== 'settled') return;
    if (!Number.isSafeInteger(caps) || caps < 0) return;
    this.state = { ...this.state, caps };
    this.persist();
    this.notify();
  }

  /** Dev only (`?xp=`): sets the XP total (level-up screenshots). */
  devSetXp(xp: number): void {
    if (!Number.isSafeInteger(xp) || xp < 0) return;
    this.state = { ...this.state, progression: { ...this.state.progression, xp, level: levelForXp(xp) } };
    this.persist();
    this.notify();
  }

  /** Wipes the save and the settings and starts a fresh game. */
  resetAll(): void {
    this.cancelTimer();
    removeKey(this.storage, 'game');
    removeKey(this.storage, 'settings');
    this.settings = defaultSettings();
    this.state = newGame(rulesFromSettings(this.settings), this.rng);
    this.persist();
    this.notify();
  }

  private schedule(): void {
    this.dirty = true;
    this.cancelTimer();
    const gen = this.timerGen;
    this.timer = this.setTimer(() => {
      if (gen !== this.timerGen) return; // superseded or cancelled
      this.timer = null;
      if (this.dirty) this.persist();
    }, this.debounceMs);
  }

  private cancelTimer(): void {
    this.timerGen++;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }

  /** Writes the state; stays dirty when the write fails so flush() / the next change retry. */
  private persist(): boolean {
    this.cancelTimer();
    let ok = false;
    try {
      ok = writeKey(this.storage, 'game', serializeGame(this.state, this.now()));
    } catch {
      ok = false; // serialization failure: keep dirty, never throw out of the store
    }
    this.dirty = !ok;
    return ok;
  }

  private notify(): void {
    for (const fn of [...this.listeners]) {
      try {
        fn();
      } catch {
        // a failing listener must not break the store
      }
    }
  }
}
