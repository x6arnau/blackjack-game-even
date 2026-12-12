// Test doubles for the runtime: a manual clock with timers, a session that records render states,
// an exit-only bridge, and a GameStore on memory storage with a seeded RNG.
import { parseCards, type Card } from '../../../src/domain/cards';
import { seededRng } from '../../../src/domain/rng';
import type { HudRenderState } from '../../../src/glasses/types';
import { GameController, type HealthLike, type SessionLike } from '../../../src/runtime/controller';
import type { Timers } from '../../../src/runtime/timers';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend } from '../../../src/store/storage';

/** Lets pending promise continuations run (several macrotask turns). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 6; i++) await new Promise<void>((resolve) => setImmediate(resolve));
}

export class FakeTimers implements Timers {
  t = 1_000_000;
  private seq = 0;
  private queue: { id: number; at: number; fn: () => void }[] = [];

  now = (): number => this.t;

  setTimer = (fn: () => void, ms: number): unknown => {
    const id = ++this.seq;
    this.queue.push({ id, at: this.t + Math.max(0, ms), fn });
    return id;
  };

  clearTimer = (handle: unknown): void => {
    this.queue = this.queue.filter((q) => q.id !== handle);
  };

  get pending(): number {
    return this.queue.length;
  }

  /** Moves the clock forward, firing due timers in order and letting promises settle between them. */
  async advance(ms: number): Promise<void> {
    const target = this.t + ms;
    for (;;) {
      await flush();
      const due = this.queue.filter((q) => q.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      this.queue = this.queue.filter((q) => q !== due);
      this.t = Math.max(this.t, due.at);
      due.fn();
    }
    this.t = target;
    await flush();
  }
}

export class FakeSession implements SessionLike {
  states: HudRenderState[] = [];
  sendsLeft = 30;
  idleCalls = 0;

  render(state: HudRenderState): Promise<void> {
    this.states.push(state);
    return Promise.resolve();
  }

  whenIdle(): Promise<void> {
    this.idleCalls += 1;
    return Promise.resolve();
  }

  imageSendsLeft(): number {
    return this.sendsLeft;
  }

  get last(): HudRenderState {
    const s = this.states[this.states.length - 1];
    if (!s) throw new Error('nothing rendered');
    return s;
  }

  /** States rendered since index `from`. */
  since(from: number): HudRenderState[] {
    return this.states.slice(from);
  }
}

export class FakeBridge {
  exits: number[] = [];

  shutDownPageContainer(mode?: number): Promise<boolean> {
    this.exits.push(mode ?? 0);
    return Promise.resolve(true);
  }
}

export function cards(text: string): Card[] {
  const c = parseCards(text);
  if (!c) throw new Error(`bad cards ${text}`);
  return c;
}

export interface Rig {
  timers: FakeTimers;
  session: FakeSession;
  bridge: FakeBridge;
  store: GameStore;
  ctl: GameController;
}

export function rig(
  opts: { boot?: boolean; lang?: 'en' | 'es'; caps?: number; seed?: number; health?: (timers: FakeTimers) => HealthLike } = {},
): Rig {
  const timers = new FakeTimers();
  const session = new FakeSession();
  const bridge = new FakeBridge();
  const store = new GameStore({
    storage: memoryBackend(),
    rng: seededRng(opts.seed ?? 5),
    now: timers.now,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  store.load();
  store.updateSettings({ lang: opts.lang ?? 'en' });
  if (opts.caps !== undefined) store.devSetCaps(opts.caps);
  const ctl = new GameController({ store, session, bridge, timers, boot: opts.boot ?? false, health: opts.health?.(timers) });
  ctl.start();
  return { timers, session, bridge, store, ctl };
}

/** Text of one line of a container in the last render. */
export function line(state: HudRenderState, name: string, index = 0): string {
  return (state.textContents[name] ?? '').split('\n')[index] ?? '';
}
