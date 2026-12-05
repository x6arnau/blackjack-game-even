// Injectable clock and timers for the runtime (tests drive a fake clock). Timers from the SDK
// WebView are never monkeypatched.

export interface Timers {
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export const realTimers: Timers = {
  now: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface Sleep {
  promise: Promise<void>;
  /** Resolves the promise now and drops the timer. */
  wake(): void;
}

/** A sleep that can be woken early (skip) or cancelled. */
export function sleep(timers: Timers, ms: number): Sleep {
  let resolve: () => void = () => undefined;
  let done = false;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  const handle = timers.setTimer(() => {
    done = true;
    resolve();
  }, ms);
  return {
    promise,
    wake: () => {
      if (done) return;
      done = true;
      timers.clearTimer(handle);
      resolve();
    },
  };
}
