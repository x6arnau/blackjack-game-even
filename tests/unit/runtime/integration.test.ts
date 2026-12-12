// Controller + the real HudSession over a recording bridge: what actually goes over BLE per
// gesture (plan "Tests: sesión y controlador"): a bet swipe sends 0 images, the deal 2 cascades,
// a hit 1, a split 1 rebuild and 3 images, a re-split no rebuild, FOREGROUND_ENTER no rebuild,
// image failures → text.
import {
  ImageRawDataUpdateResult,
  StartUpPageCreateResult,
  type CreateStartUpPageContainer,
  type ImageRawDataUpdate,
  type RebuildPageContainer,
  type TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../../src/domain/rng';
import { ImageHealth } from '../../../src/glasses/image-health';
import type { HudCommand } from '../../../src/glasses/input';
import { HudSession, type BridgeLike } from '../../../src/glasses/session';
import { GameController } from '../../../src/runtime/controller';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend } from '../../../src/store/storage';
import { cards, FakeTimers, flush } from './fakes';

type Call = { kind: 'create' | 'rebuild' } | { kind: 'text'; name: string } | { kind: 'image'; name: string };

class RecordingBridge implements BridgeLike {
  calls: Call[] = [];
  exits: number[] = [];
  failImages = false;

  async createStartUpPageContainer(_c: CreateStartUpPageContainer) {
    this.calls.push({ kind: 'create' });
    return StartUpPageCreateResult.success;
  }
  async rebuildPageContainer(_c: RebuildPageContainer) {
    this.calls.push({ kind: 'rebuild' });
    return true;
  }
  async textContainerUpgrade(c: TextContainerUpgrade) {
    this.calls.push({ kind: 'text', name: c.containerName ?? '' });
    return true;
  }
  async updateImageRawData(d: ImageRawDataUpdate) {
    this.calls.push({ kind: 'image', name: d.containerName ?? '' });
    return this.failImages ? ImageRawDataUpdateResult.imageException : ImageRawDataUpdateResult.success;
  }
  shutDownPageContainer(mode?: number) {
    this.exits.push(mode ?? 0);
    return Promise.resolve(true);
  }
  count(kind: Call['kind'], from = 0): number {
    return this.calls.slice(from).filter((c) => c.kind === kind).length;
  }
  images(from = 0): string[] {
    return this.calls.slice(from).flatMap((c) => (c.kind === 'image' ? [c.name] : []));
  }
}

const CLICK: HudCommand = { type: 'click' };
const DOWN: HudCommand = { type: 'down' };
const UP: HudCommand = { type: 'up' };

function setup() {
  const timers = new FakeTimers();
  const bridge = new RecordingBridge();
  const health = new ImageHealth({ now: timers.now });
  let controller: GameController | null = null;
  const session = new HudSession(bridge, {
    health,
    now: timers.now,
    // The session's own pauses (first image after a rebuild, retries) move the fake clock.
    sleep: async (ms) => {
      timers.t += ms;
    },
    setTimer: timers.setTimer,
    log: () => undefined,
    warn: () => undefined,
  });
  const store = new GameStore({ storage: memoryBackend(), rng: seededRng(9), now: timers.now, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  store.load();
  store.updateSettings({ lang: 'en' });
  controller = new GameController({ store, session, bridge, timers, health, boot: false });
  controller.start();
  /** Lets the session queue drain and the message animations finish. */
  const settle = async () => {
    await flush();
    await timers.advance(5_000);
    await session.whenIdle();
    await flush();
  };
  return { timers, bridge, session, store, ctl: controller, settle };
}

describe('controller + HudSession over BLE', () => {
  it('counts rebuilds and image sends per gesture', async () => {
    const s = setup();
    await s.settle();
    expect(s.bridge.calls[0]).toEqual({ kind: 'create' });
    expect(s.bridge.images()).toEqual(['logo']);

    s.ctl.handle(CLICK); // menu → table
    await s.settle();
    let mark = s.bridge.calls.length;

    s.ctl.handle(UP); // bet swipe
    await s.settle();
    expect(s.bridge.count('image', mark)).toBe(0);
    expect(s.bridge.count('rebuild', mark)).toBe(0);
    expect(s.bridge.count('text', mark)).toBeGreaterThan(0);

    s.store.stackNextDeal(cards('8S 9H 8D 7C 3S 2H 5C 4D'));
    mark = s.bridge.calls.length;
    s.ctl.handle(CLICK); // deal
    await s.settle();
    expect(s.bridge.count('rebuild', mark)).toBe(0);
    expect(s.bridge.images(mark).sort()).toEqual(['imgA', 'imgD']);

    mark = s.bridge.calls.length;
    s.ctl.handle(DOWN);
    s.ctl.handle(DOWN);
    s.ctl.handle(DOWN); // [ SPLIT ]
    await s.settle();
    expect(s.bridge.count('image', mark)).toBe(0);
    mark = s.bridge.calls.length;
    s.ctl.handle(CLICK); // split
    await s.settle();
    expect(s.bridge.count('rebuild', mark)).toBe(1);
    // A rebuild clears every image: imgD (dealer cascade + header) and both split images, the
    // active hand's first. SPLIT has no DEALTRON.
    expect(s.bridge.images(mark)).toEqual(['imgA', 'imgB', 'imgD']);

    mark = s.bridge.calls.length;
    s.ctl.handle(CLICK); // hit hand 1
    await s.settle();
    expect(s.bridge.count('rebuild', mark)).toBe(0);
    expect(s.bridge.images(mark)).toEqual(['imgA']);

    mark = s.bridge.calls.length;
    s.ctl.handle({ type: 'foregroundEnter' });
    await s.settle();
    expect(s.bridge.calls.length).toBe(mark);
  });

  it('a re-split to 3 and 4 hands sends the changed split images without a rebuild', async () => {
    const s = setup();
    s.ctl.handle(CLICK);
    await s.settle();
    s.ctl.handle(UP); // bet 20: room for four hands
    await s.settle();
    s.store.stackNextDeal(cards('8S 9H 8D 7C 8H 8C 3S 2S'));
    s.ctl.handle(CLICK); // deal
    await s.settle();
    const split = async () => {
      for (let i = 0; i < 6 && !/\[ SPLIT \]/.test(s.session.activeState?.textContents.act ?? ''); i++) {
        s.ctl.handle(DOWN);
        await s.settle();
      }
      const at = s.bridge.calls.length;
      s.ctl.handle(CLICK);
      await s.settle();
      return at;
    };
    let mark = await split();
    expect(s.bridge.count('rebuild', mark)).toBe(1);
    mark = await split();
    expect(s.store.getSnapshot().round?.hands).toHaveLength(3);
    expect(s.bridge.count('rebuild', mark)).toBe(0);
    // Hand 1 (active, imgA) changed and hand 3 appeared in imgB; the dealer did not change.
    expect(s.bridge.images(mark)).toEqual(['imgA', 'imgB']);
    mark = await split();
    expect(s.store.getSnapshot().round?.hands).toHaveLength(4);
    expect(s.bridge.count('rebuild', mark)).toBe(0);
    expect(s.bridge.images(mark)).toEqual(['imgA', 'imgB']);
    expect(s.session.activeState?.layout.key).toBe('split');
  });

  it('a hit on a single hand sends exactly one image', async () => {
    const s = setup();
    s.ctl.handle(CLICK);
    await s.settle();
    s.store.stackNextDeal(cards('10S 6H 5D 10C 2S'));
    s.ctl.handle(CLICK);
    await s.settle();
    const mark = s.bridge.calls.length;
    s.ctl.handle(CLICK); // [ HIT ]
    await s.settle();
    expect(s.bridge.images(mark)).toEqual(['imgA']);
    expect(s.bridge.count('rebuild', mark)).toBe(0);
  });

  it('STAND sends each text once before the first dealer frame, and never the settled caps', async () => {
    const s = setup();
    s.ctl.handle(CLICK);
    await s.settle();
    s.store.stackNextDeal(cards('10S 6H 9D 10C 10H'));
    s.ctl.handle(CLICK); // deal
    await s.settle();
    s.ctl.handle(DOWN); // [ STAND ]
    await s.settle();
    const mark = s.bridge.calls.length;
    s.ctl.handle(CLICK); // stand: the round settles, the dealer is paced
    await flush();
    const calls = s.bridge.calls.slice(mark);
    const firstImage = calls.findIndex((c) => c.kind === 'image');
    expect(firstImage).toBeGreaterThan(0);
    const texts = calls.slice(0, firstImage).flatMap((c) => (c.kind === 'text' ? [c.name] : []));
    expect(texts.length).toBeGreaterThan(0);
    expect(new Set(texts).size).toBe(texts.length);
    // The header (caps) and the status bar keep the pre-settlement values while the dealer plays.
    expect(texts).not.toContain('hdr');
    expect(texts).not.toContain('bar');
    await s.settle();
    expect(s.session.activeState?.textContents.hdr).toMatch(/CAPS 1,010$/);
  });

  it('three failed image sends switch the table to the text-only layout', async () => {
    const s = setup();
    s.ctl.handle(CLICK);
    await s.settle();
    s.bridge.failImages = true;
    s.store.stackNextDeal(cards('10S 6H 5D 10C 2S 3D 4H'));
    s.ctl.handle(CLICK); // deal: imgA + imgD fail
    await s.settle();
    s.ctl.handle(CLICK); // hit: imgA fails → 3rd failure
    await s.settle();
    expect(s.session.imageChannelHealthy).toBe(false);
    s.ctl.refresh();
    await s.settle();
    expect(s.session.activeState?.layout.key).toBe('table.text');
  });
});
