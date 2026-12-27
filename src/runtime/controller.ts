import type { EvenAppBridge, EvenHubEvent } from '@evenrealities/even_hub_sdk';
import { ImageHealth } from '../glasses/image-health';
import { InputMapper } from '../glasses/input';
import { wlog, wwarn } from '../glasses/log';
import { HudSession } from '../glasses/session';
import { createView } from '../glasses/views/table';
import type { GameStore } from '../store/game-store';

export class GameController {
  private view = createView();
  private mapper = new InputMapper();
  private session: HudSession;
  private health = new ImageHealth({ log: wlog, onChange: () => this.refresh() });
  private painted = -1;
  private exiting = false;
  private stopped = false;
  private pendingProbe?: ReturnType<typeof setTimeout>;
  private frame = 0;

  constructor(
    private bridge: EvenAppBridge,
    private store: GameStore,
  ) {
    this.session = new HudSession(bridge, { health: this.health });
    store.subscribe(() => this.refresh());
  }

  connection(connected: boolean) {
    if (this.stopped) return;
    if (connected !== this.store.getSnapshot().connected) {
      this.session.invalidate();
      this.store.connect(connected);
    } else if (!this.session.activeState) this.refresh();
  }

  private refresh() {
    if (this.exiting || this.stopped) return;
    clearTimeout(this.pendingProbe);
    const frame = ++this.frame;
    const state = this.store.getSnapshot();
    this.health.maybeProbe(state.connected);
    const view = this.view(state, this.health.textOnly());
    void this.session.render(view).then(() => {
      if (frame !== this.frame || this.exiting) return;
      if (!this.session.painted(view)) {
        this.pendingProbe = setTimeout(() => this.refresh(), 450);
        return;
      }
      this.painted = state.revision;
      const wait = this.health.probeInMs();
      if (wait !== null && state.connected) this.pendingProbe = setTimeout(() => this.refresh(), wait + 20);
    });
  }

  input(event: EvenHubEvent, check: () => Promise<void>) {
    if (this.stopped) return;
    const cmd = this.mapper.map(event);
    if (cmd.type === 'none') return;
    if (cmd.type === 'systemExit') {
      this.stopped = true;
      clearTimeout(this.pendingProbe);
      this.exiting = true;
      this.store.connect(false);
      return;
    }
    if (this.exiting) {
      this.exiting = false;
      this.session.invalidate();
      this.refresh();
    }
    if (cmd.type === 'foregroundEnter') {
      void check();
      return;
    }
    if (cmd.type === 'doubleClick') {
      this.exiting = true;
      wlog('exit dialog');
      void this.bridge
        .shutDownPageContainer(1)
        .catch((error) => wwarn('exit request failed', error))
        .finally(() => {
          if (this.stopped) return;
          // A cancelled dialog may return directly to the phone without a new HUD input;
          // invalidate so the next paint rebuilds cleanly if the host tore down the page.
          this.exiting = false;
          this.session.invalidate();
          if (this.painted !== this.store.getSnapshot().revision) this.refresh();
        });
      return;
    }
    if (cmd.type === 'click') this.store.confirm(this.painted);
    if (cmd.type === 'up' || cmd.type === 'down') {
      const betting = this.store.getSnapshot().options.includes('deal');
      this.store.scroll((cmd.type === 'up') === betting ? 1 : -1);
    }
  }
}
