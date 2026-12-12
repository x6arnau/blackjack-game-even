// Dealer pacing: the reducer already resolved the dealer, this only animates it. Frames are the
// number of dealer cards visible (2 = hole revealed, then one per draw). Each frame updates the
// texts at once and queues one imgD frame; the next frame waits for the session to go idle
// (capped at 2.5 s) and then at least 600 ms. A tap skips to the final state (the result).
// When the image budget cannot cover the remaining frames (+2 spare), it jumps to the end.
// Text-only mode: plain 600 ms steps.
import { sleep, type Sleep, type Timers } from './timers';

export const PACE_STEP_MS = 600;
export const PACE_IDLE_CAP_MS = 2_500;
/** Image sends kept in reserve beyond the remaining frames. */
export const PACE_SPARE_SENDS = 2;

export interface PacerDeps {
  timers: Timers;
  whenIdle(): Promise<void>;
  imageSendsLeft(): number;
  textOnly(): boolean;
}

interface Run {
  frames: readonly number[];
  onFrame: (shown: number) => void;
  onDone: () => void;
  done: boolean;
  sleeps: Set<Sleep>;
}

export class DealerPacer {
  private run: Run | null = null;

  constructor(private readonly deps: PacerDeps) {}

  get active(): boolean {
    return this.run !== null;
  }

  /** Starts pacing; the first frame renders synchronously (no result flash in between). */
  start(frames: readonly number[], onFrame: (shown: number) => void, onDone: () => void): void {
    this.cancel();
    const run: Run = { frames, onFrame, onDone, done: false, sleeps: new Set() };
    this.run = run;
    void this.loop(run);
  }

  /** Jumps to the final state now (calls onDone synchronously). */
  skip(): void {
    if (this.run) this.finish(this.run);
  }

  /** Stops without calling onDone (the round changed under the pacer). */
  cancel(): void {
    const run = this.run;
    if (!run) return;
    run.done = true;
    this.run = null;
    this.wakeAll(run);
  }

  private finish(run: Run): void {
    if (run.done) return;
    run.done = true;
    if (this.run === run) this.run = null;
    this.wakeAll(run);
    run.onDone();
  }

  private wakeAll(run: Run): void {
    for (const s of [...run.sleeps]) s.wake();
    run.sleeps.clear();
  }

  private async pause(run: Run, ms: number, alongside?: Promise<void>): Promise<void> {
    if (run.done) return;
    const s = sleep(this.deps.timers, ms);
    run.sleeps.add(s);
    try {
      await (alongside ? Promise.race([alongside, s.promise]) : s.promise);
    } finally {
      s.wake();
      run.sleeps.delete(s);
    }
  }

  private async loop(run: Run): Promise<void> {
    try {
      for (let i = 0; i < run.frames.length; i++) {
        if (run.done) return;
        const textOnly = this.deps.textOnly();
        if (!textOnly && this.deps.imageSendsLeft() < run.frames.length - i + PACE_SPARE_SENDS) break;
        run.onFrame(run.frames[i]);
        if (!textOnly) await this.pause(run, PACE_IDLE_CAP_MS, this.deps.whenIdle());
        await this.pause(run, PACE_STEP_MS);
      }
    } catch {
      // never leave the table stuck mid-animation
    }
    this.finish(run);
  }
}
