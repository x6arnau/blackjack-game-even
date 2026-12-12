// DealerPacer: frame order and timing (idle wait capped at 2.5 s, then ≥ 600 ms), skip, cancel,
// the image-budget jump and plain 600 ms steps in text-only mode.
import { describe, expect, it } from 'vitest';
import { DealerPacer, PACE_IDLE_CAP_MS, PACE_STEP_MS } from '../../../src/runtime/dealer-pacer';
import { FakeTimers, flush } from './fakes';

function setup(opts: { sendsLeft?: number; textOnly?: boolean; idle?: () => Promise<void> } = {}) {
  const timers = new FakeTimers();
  const frames: { shown: number; at: number }[] = [];
  let done = 0;
  const pacer = new DealerPacer({
    timers,
    whenIdle: opts.idle ?? (() => Promise.resolve()),
    imageSendsLeft: () => opts.sendsLeft ?? 30,
    textOnly: () => opts.textOnly ?? false,
  });
  const start = (list: number[]) =>
    pacer.start(
      list,
      (shown) => frames.push({ shown, at: timers.t }),
      () => {
        done += 1;
      },
    );
  return { timers, frames, pacer, start, done: () => done };
}

describe('DealerPacer', () => {
  it('renders the first frame synchronously, then one frame per step at ≥ 600 ms', async () => {
    const s = setup();
    const t0 = s.timers.t;
    s.start([2, 3, 4]);
    expect(s.frames).toEqual([{ shown: 2, at: t0 }]);
    expect(s.pacer.active).toBe(true);
    await s.timers.advance(PACE_STEP_MS - 1);
    expect(s.frames).toHaveLength(1);
    await s.timers.advance(1);
    expect(s.frames.map((f) => f.shown)).toEqual([2, 3]);
    await s.timers.advance(PACE_STEP_MS * 2);
    expect(s.frames.map((f) => f.shown)).toEqual([2, 3, 4]);
    expect(s.done()).toBe(1);
    expect(s.pacer.active).toBe(false);
  });

  it('waits for the session to go idle, capped at 2.5 s', async () => {
    const s = setup({ idle: () => new Promise<void>(() => undefined) });
    const t0 = s.timers.t;
    s.start([2, 3]);
    await s.timers.advance(PACE_IDLE_CAP_MS + PACE_STEP_MS - 1);
    expect(s.frames).toHaveLength(1);
    await s.timers.advance(1);
    expect(s.frames[1]).toEqual({ shown: 3, at: t0 + PACE_IDLE_CAP_MS + PACE_STEP_MS });
  });

  it('skip jumps to the end synchronously; no frame comes after it', async () => {
    const s = setup();
    s.start([2, 3, 4]);
    s.pacer.skip();
    expect(s.done()).toBe(1);
    expect(s.pacer.active).toBe(false);
    await s.timers.advance(10_000);
    expect(s.frames).toHaveLength(1);
    expect(s.done()).toBe(1);
    expect(s.timers.pending).toBe(0);
  });

  it('cancel stops without the final callback', async () => {
    const s = setup();
    s.start([2, 3]);
    s.pacer.cancel();
    await s.timers.advance(10_000);
    expect(s.done()).toBe(0);
    expect(s.frames).toHaveLength(1);
  });

  it('jumps to the end when the image budget cannot cover the remaining frames + 2', async () => {
    const s = setup({ sendsLeft: 4 });
    s.start([2, 3, 4]);
    expect(s.frames).toHaveLength(0);
    expect(s.done()).toBe(1);
    const t = setup({ sendsLeft: 5 });
    t.start([2, 3, 4]);
    expect(t.frames).toHaveLength(1);
    await flush();
  });

  it('text-only mode steps every 600 ms without waiting for images', async () => {
    let idleCalls = 0;
    const s = setup({
      textOnly: true,
      sendsLeft: 0,
      idle: () => {
        idleCalls += 1;
        return Promise.resolve();
      },
    });
    s.start([2, 3]);
    await s.timers.advance(PACE_STEP_MS);
    expect(s.frames.map((f) => f.shown)).toEqual([2, 3]);
    await s.timers.advance(PACE_STEP_MS);
    expect(s.done()).toBe(1);
    expect(idleCalls).toBe(0);
  });
});
