// Controller regressions: a cancelled exit dialog makes the image channel suspect, nothing renders
// under the exit dialog (boot included), every gesture gets visible feedback, one render per
// gesture, and dealer pacing never shows the settled caps / streak / XP early.
import { describe, expect, it } from 'vitest';
import { ImageHealth } from '../../../src/glasses/image-health';
import type { HudCommand } from '../../../src/glasses/input';
import { MENU_ITEM } from '../../../src/glasses/menu';
import type { HudRenderState } from '../../../src/glasses/types';
import { sameRender } from '../../../src/glasses/views';
import { LIMIT_NOTE_MS, NUDGE_MS } from '../../../src/runtime/controller';
import { cards, line, rig, type Rig } from './fakes';

const CLICK: HudCommand = { type: 'click' };
const DOUBLE: HudCommand = { type: 'doubleClick' };
const UP: HudCommand = { type: 'up' };
const DOWN: HudCommand = { type: 'down' };
const LONG: HudCommand = { type: 'longPress' };

function act(r: Rig, label: string): void {
  for (let i = 0; i < 6; i++) {
    if (line(r.session.last, 'act').includes(`[ ${label} ]`)) {
      r.ctl.handle(CLICK);
      return;
    }
    r.ctl.handle(DOWN);
  }
  throw new Error(`action ${label} not offered: ${r.session.last.textContents.act}`);
}

/** The gesture produced exactly one render, and it differs from what was on screen. */
function expectFeedback(r: Rig, cmd: HudCommand): HudRenderState {
  const before = r.session.last;
  const n = r.session.states.length;
  r.ctl.handle(cmd);
  expect(r.session.states.length).toBe(n + 1);
  expect(sameRender(before, r.session.last)).toBe(false);
  return r.session.last;
}

function rigWithHealth(opts: { boot?: boolean } = {}): { r: Rig; health: () => ImageHealth } {
  let health: ImageHealth | null = null;
  let ref: Rig | null = null;
  const r = rig({
    ...opts,
    health: (timers) => (health = new ImageHealth({ now: timers.now, onChange: () => ref?.ctl.refresh() })),
  });
  ref = r;
  return { r, health: () => health! };
}

describe('exit dialog', () => {
  it('a gesture after the exit dialog marks the image channel suspect (text-only until a probe succeeds)', () => {
    const { r, health } = rigWithHealth();
    r.ctl.handle(DOUBLE);
    expect(r.bridge.exits).toEqual([1]);
    expect(health().state.name).toBe('healthy');
    // Cancelled: the next gesture still works and the channel is suspect.
    r.ctl.handle(DOWN);
    expect(line(r.session.last, 'body')).toMatch(/\[ STATS \]/);
    expect(health().state.name).toBe('unhealthy');
    r.ctl.handle(UP);
    r.ctl.handle(CLICK);
    // The first table frame is the probe (image layout); a failed probe falls back to text.
    expect(r.session.last.layout.key).toBe('table');
    expect(health().state.name).toBe('probing');
    health().record(false);
    expect(r.session.last.layout.key).toBe('table.text');
    expect(r.session.last.images).toEqual({});
  });

  it('nothing renders under the exit dialog until the next gesture', () => {
    const r = rig();
    r.ctl.handle(DOUBLE);
    const n = r.session.states.length;
    r.store.updateSettings({ lang: 'es' });
    expect(r.session.states.length).toBe(n);
    r.ctl.handle(DOWN);
    expect(r.session.states.length).toBe(n + 1);
    expect(line(r.session.last, 'body')).toMatch(/^JUGAR/);
  });

  it('2×tap during BOOT stops the boot steps (no rebuild under the dialog); a later gesture opens MENU', async () => {
    const r = rig({ boot: true });
    r.ctl.handle(DOUBLE);
    expect(r.bridge.exits).toEqual([1]);
    const n = r.session.states.length;
    await r.timers.advance(3_000);
    expect(r.session.states.length).toBe(n);
    expect(r.session.last.screen).toBe('boot');
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('menu');
    expect(r.bridge.exits).toEqual([1]);
  });

  it('any swipe or long press also skips the boot text', () => {
    for (const cmd of [UP, DOWN, LONG]) {
      const r = rig({ boot: true });
      r.ctl.handle(cmd);
      expect(r.session.last.screen).toBe('menu');
    }
  });
});

describe('every gesture gets visible feedback', () => {
  it('bet swipes at the limits say MIN / MAX and blink the bet, then settle back', async () => {
    const r = rig({ caps: 100_000 });
    r.ctl.handle(CLICK);
    const down = expectFeedback(r, DOWN);
    expect(r.store.getSnapshot().bet).toBe(10);
    expect(line(down, 'hint')).toBe('> MINIMUM BET: 10 CAPS');
    expect(down.textColors?.plr).toBe(2);
    await r.timers.advance(LIMIT_NOTE_MS);
    expect(line(r.session.last, 'hint')).toBe('TAP DEAL · 2×TAP MENU · HOLD: RULES');
    expect(r.session.last.textColors?.plr).toBe(4);
    for (let i = 0; i < 40 && r.store.getSnapshot().bet < 500; i++) r.ctl.handle(UP);
    expect(r.store.getSnapshot().bet).toBe(500);
    const up = expectFeedback(r, UP);
    expect(line(up, 'hint')).toBe('> MAXIMUM BET: 500 CAPS');
  });

  it('swipes and long press during dealer pacing blink the TAP TO SKIP bar', async () => {
    const r = rig();
    r.ctl.handle(CLICK);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    act(r, 'STAND');
    expect(r.ctl.pacing).toBe(true);
    // Repeated gestures alternate the blink brightness, so each one still changes the screen.
    const colors = [UP, DOWN, LONG].map((cmd) => {
      const s = expectFeedback(r, cmd);
      expect(s.variant).toBe('dealer');
      return s.textColors?.act;
    });
    expect(colors).toEqual([2, 1, 2]);
    expect(r.ctl.pacing).toBe(true);
    await r.timers.advance(NUDGE_MS);
    expect(r.session.last.textColors?.act).toBeUndefined();
  });

  it('swipes on the broke screen blink the SCAVENGE bar', () => {
    const r = rig({ caps: 0 });
    r.ctl.handle(CLICK);
    expect(r.session.last.variant).toBe('broke');
    expect(expectFeedback(r, UP).textColors?.act).toBe(2);
    expect(expectFeedback(r, DOWN).textColors?.act).toBe(1);
  });

  it('long press on MENU and PERKS blinks the hints; INFO swipes past the ends blink the page header', () => {
    const r = rig();
    expect(expectFeedback(r, LONG).textColors?.foot).toBe(4);
    r.ctl.handle(DOWN);
    r.ctl.handle(DOWN);
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('perks');
    expect(expectFeedback(r, LONG).textColors?.foot).toBe(4);
    r.ctl.handle(CLICK);
    expect(r.session.last.variant).toBe('perks');
    r.ctl.handle(DOWN);
    r.ctl.handle(CLICK);
    expect(r.session.last.variant).toBe('help1');
    expect(expectFeedback(r, UP).textColors?.hdr).toBe(4);
    r.ctl.handle(DOWN);
    r.ctl.handle(DOWN);
    expect(r.session.last.variant).toBe('help3');
    const end = expectFeedback(r, DOWN);
    expect(end.variant).toBe('help3');
    expect(end.textColors?.hdr).toBe(4);
    expect(expectFeedback(r, LONG).textColors?.hdr).toBe(2);
  });

  it('SPLIT long press swaps the hands summary for the rules summary', () => {
    const r = rig();
    r.ctl.handle(CLICK);
    r.store.stackNextDeal(cards('8S 9H 8D 7C 3S 2H 5C'));
    r.ctl.handle(CLICK);
    act(r, 'SPLIT');
    expect(line(r.session.last, 'hint')).toMatch(/^▶ HAND 1: /);
    const s = expectFeedback(r, LONG);
    expect(line(s, 'hint')).toMatch(/^6 DECKS · S17/);
    expect(line(s, 'act')).toMatch(/^\[ HIT \]/);
    expect(s.layout.key).toBe('split2');
  });
});

describe('one render per gesture', () => {
  it('STAND (pacing start), a skip tap and a contextual-menu skip each render once', () => {
    const r = rig();
    r.ctl.handle(CLICK);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    act(r, 'STAND');
    expect(r.ctl.pacing).toBe(true);
    let n = r.session.states.length;
    r.ctl.handle(CLICK);
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.states.length).toBe(n + 1);
    expect(r.session.last.variant).toBe('result');

    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    r.ctl.handle(DOWN);
    expect(line(r.session.last, 'act')).toMatch(/\[ STAND \]/);
    n = r.session.states.length;
    r.ctl.handle(CLICK);
    expect(r.session.states.length).toBe(n + 1);
    expect(r.session.last.variant).toBe('dealer');
    n = r.session.states.length;
    r.ctl.handle({ type: 'menu', itemID: MENU_ITEM.stats });
    expect(r.session.states.length).toBe(n + 1);
    expect(r.session.last.screen).toBe('info');
  });
});

describe('dealer pacing hides the settled bankroll', () => {
  it('hdr and bar on every dealer frame equal the player turn; the result shows the new caps', async () => {
    const r = rig();
    r.ctl.handle(CLICK);
    r.store.stackNextDeal(cards('10S 6H 9D 10C 10H'));
    r.ctl.handle(CLICK);
    await r.timers.advance(5_000);
    const turn = r.session.last;
    expect(turn.variant).toBe('player');
    expect(turn.textContents.hdr).toMatch(/CAPS 990$/);
    const from = r.session.states.length;
    act(r, 'STAND');
    await r.timers.advance(10_000);
    const frames = r.session.since(from).filter((s) => s.variant === 'dealer');
    expect(frames.length).toBeGreaterThanOrEqual(2);
    for (const f of frames) {
      expect(f.textContents.hdr).toBe(turn.textContents.hdr);
      expect(f.textContents.bar).toBe(turn.textContents.bar);
    }
    expect(r.session.last.variant).toBe('result');
    expect(r.session.last.textContents.hdr).toMatch(/CAPS 1,010$/);
  });
});
