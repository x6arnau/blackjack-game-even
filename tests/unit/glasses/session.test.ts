// HudSession against a fake bridge (adapted from routex): serial calls, create once, menu on
// every rebuild, text upgrades only on change, stale image generations dropped, image health
// after 3 failures, the 600/min image cap and renders that arrive while a rebuild is in flight.
import {
  CreateStartUpPageContainer,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  RebuildPageContainer,
  StartUpPageCreateResult,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import {
  LAYOUT_BOOT,
  LAYOUT_INFO,
  LAYOUT_PERKS,
  LAYOUT_SPLIT,
  LAYOUT_TABLE,
  LAYOUT_TABLE_TEXT,
} from './session-fixtures';
import { menuItems } from '../../../src/glasses/menu';
import {
  FIRST_IMAGE_DELAY_MS,
  HudSession,
  IMAGE_CAP_PER_MIN,
  IMAGE_CAP_WINDOW_MS,
  type BridgeLike,
} from '../../../src/glasses/session';
import type { HudRenderState, LayoutDescriptor } from '../../../src/glasses/types';

type Call =
  | { kind: 'create'; arg: CreateStartUpPageContainer; at: number }
  | { kind: 'rebuild'; arg: RebuildPageContainer; at: number }
  | { kind: 'text'; arg: TextContainerUpgrade; at: number }
  | { kind: 'image'; arg: ImageRawDataUpdate; at: number };

class FakeBridge implements BridgeLike {
  calls: Call[] = [];
  inFlight = 0;
  maxInFlight = 0;
  createResult: StartUpPageCreateResult = StartUpPageCreateResult.success;
  imageResults: ImageRawDataUpdateResult[] = [];

  constructor(private readonly clock: { now: number }) {}

  private async run<T>(call: Call, result: T): Promise<T> {
    this.calls.push(call);
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    await Promise.resolve();
    await Promise.resolve();
    this.clock.now += 5;
    this.inFlight -= 1;
    return result;
  }

  createStartUpPageContainer(arg: CreateStartUpPageContainer) {
    return this.run({ kind: 'create', arg, at: this.clock.now }, this.createResult);
  }
  /** When true, rebuilds stay in flight until `release()` (a slow BLE rebuild). */
  holdRebuilds = false;
  rebuildResults: boolean[] = [];
  private held: (() => void)[] = [];

  rebuildPageContainer(arg: RebuildPageContainer) {
    const result = this.rebuildResults.shift() ?? true;
    if (!this.holdRebuilds) return this.run({ kind: 'rebuild', arg, at: this.clock.now }, result);
    this.calls.push({ kind: 'rebuild', arg, at: this.clock.now });
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    return new Promise<boolean>((resolve) => {
      this.held.push(() => {
        this.clock.now += 165;
        this.inFlight -= 1;
        resolve(result);
      });
    });
  }

  /** Resolves the oldest held rebuild and lets the queue run on. */
  async release(): Promise<void> {
    const next = this.held.shift();
    if (!next) throw new Error('no rebuild in flight');
    next();
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }

  get heldCount(): number {
    return this.held.length;
  }
  textContainerUpgrade(arg: TextContainerUpgrade) {
    return this.run({ kind: 'text', arg, at: this.clock.now }, true);
  }
  updateImageRawData(arg: ImageRawDataUpdate) {
    const result = this.imageResults.shift() ?? ImageRawDataUpdateResult.success;
    return this.run({ kind: 'image', arg, at: this.clock.now }, result);
  }

  of<K extends Call['kind']>(kind: K): Extract<Call, { kind: K }>[] {
    return this.calls.filter((c) => c.kind === kind) as Extract<Call, { kind: K }>[];
  }
}

function setup(options: { ignoreImageHealth?: boolean } = {}) {
  const clock = { now: 1_000 };
  const bridge = new FakeBridge(clock);
  const logs: string[] = [];
  const health: boolean[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const session = new HudSession(bridge, {
    ...options,
    setTimer: (fn, ms) => void timers.push({ fn, ms }),
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
      await Promise.resolve();
    },
    log: (l) => logs.push(l),
    warn: (l) => logs.push(`WARN ${l}`),
    onImageHealthChange: (h) => health.push(h),
  });
  return { clock, bridge, logs, health, session, timers };
}

// ─────────────────────────── state builders ───────────────────────────

const MENU = menuItems(['Stats', 'Help', 'Rules', 'Menu']);

function texts(layout: LayoutDescriptor, patch: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of layout.text)
    out[d.containerName] = d.containerName === 'evt' ? ' ' : `${d.containerName.toUpperCase()} ${layout.key}`;
  return { ...out, ...patch };
}

function bootState(): HudRenderState {
  return { screen: 'boot', layout: LAYOUT_BOOT, textContents: texts(LAYOUT_BOOT), images: {} };
}

function infoState(patch: Record<string, string> = {}): HudRenderState {
  return {
    screen: 'info',
    variant: 'stats',
    layout: LAYOUT_INFO,
    textContents: texts(LAYOUT_INFO, patch),
    images: {},
  };
}

function perksState(): HudRenderState {
  return {
    screen: 'perks',
    layout: LAYOUT_PERKS,
    textContents: texts(LAYOUT_PERKS),
    images: { imgPerk: [42, 42] },
  };
}

/** Text-only table (no images): the counterpart of routex's text-only platform screen. */
function tableTextState(patch: Record<string, string> = {}): HudRenderState {
  return {
    screen: 'table',
    variant: 'text',
    layout: LAYOUT_TABLE_TEXT,
    textContents: texts(LAYOUT_TABLE_TEXT, patch),
    images: {},
    menu: MENU,
  };
}

function tableState(
  patch: Record<string, string> = {},
  imgA: number[] | null = [10, 11, 12],
  extra: Partial<HudRenderState> = {},
): HudRenderState {
  return {
    screen: 'table',
    layout: LAYOUT_TABLE,
    textContents: texts(LAYOUT_TABLE, patch),
    images: { imgD: [1, 2, 3], imgBot: [4, 5, 6], imgA },
    menu: MENU,
    ...extra,
  };
}

function splitState(): HudRenderState {
  return {
    screen: 'table',
    variant: 'split',
    layout: LAYOUT_SPLIT,
    textContents: texts(LAYOUT_SPLIT),
    images: { imgD: [1, 2, 3], imgA: [7], imgB: [8] },
    menu: MENU,
  };
}

describe('HudSession', () => {
  it('creates the startup page once, then rebuilds; never overlaps bridge calls', async () => {
    const { bridge, session } = setup();
    void session.render(bootState());
    void session.render(infoState());
    void session.render(tableState());
    await session.whenIdle();
    expect(bridge.of('create')).toHaveLength(1);
    expect(bridge.of('rebuild').length).toBeGreaterThanOrEqual(1);
    expect(bridge.maxInFlight).toBe(1);
    // Startup page is the boot card (text only).
    expect(bridge.of('create')[0].arg.imageObject).toBeUndefined();
  });

  it('falls back to rebuild when create fails (hot reload)', async () => {
    const { bridge, session } = setup();
    bridge.createResult = StartUpPageCreateResult.invalid;
    await session.render(bootState());
    expect(bridge.of('create')).toHaveLength(1);
    expect(bridge.of('rebuild')).toHaveLength(1);
    expect(session.generation).toBe(1);
  });

  it('re-sends the menu on every table rebuild and omits it elsewhere', async () => {
    const { bridge, session } = setup();
    await session.render(bootState());
    await session.render(tableState());
    await session.render(splitState());
    await session.render(infoState());
    await session.render(tableTextState());
    await session.render(perksState());
    const rebuilds = bridge.of('rebuild');
    expect(rebuilds).toHaveLength(5);
    const menus = rebuilds.map((r) => r.arg.menuObject?.menuItems?.map((m) => m.itemID) ?? null);
    expect(menus).toEqual([[1, 2, 3, 4], [1, 2, 3, 4], null, [1, 2, 3, 4], null]);
    for (const r of rebuilds) expect(r.arg).toBeInstanceOf(RebuildPageContainer);
  });

  it('upgrades only the texts that changed, with textColor', async () => {
    const { bridge, session } = setup();
    await session.render(tableState());
    const before = bridge.of('text').length;
    // Same state again: nothing to send.
    await session.render(tableState());
    expect(bridge.of('text').length).toBe(before);
    // Result flash: only msg changes (text + colour 4).
    await session.render(
      tableState({ msg: '> YOU WIN 100 CAPS_' }, [10, 11, 12], { textColors: { msg: 4 } }),
    );
    const upgrades = bridge.of('text').slice(before);
    expect(upgrades.map((u) => u.arg.containerName)).toEqual(['msg']);
    expect(upgrades[0].arg.textColor).toBe(4);
    expect(upgrades[0].arg).toBeInstanceOf(TextContainerUpgrade);
    // A colour-only change is an upgrade too.
    await session.render(
      tableState({ msg: '> YOU WIN 100 CAPS_' }, [10, 11, 12], { textColors: { msg: 1 } }),
    );
    expect(
      bridge
        .of('text')
        .slice(before)
        .map((u) => u.arg.textColor),
    ).toEqual([4, 1]);
    expect(bridge.of('rebuild')).toHaveLength(0); // first page was the create
  });

  it('table phases are text upgrades only (same layout, no rebuild)', async () => {
    const { bridge, session } = setup();
    await session.render(tableState());
    await session.render(tableState({ msg: '> INSURANCE 25?', act: '[ NO ]  YES' }));
    expect(bridge.of('rebuild')).toHaveLength(0);
    expect(bridge.of('text').map((c) => c.arg.containerName)).toEqual(['msg', 'act']);
  });

  it('sends images after a 120 ms pause, in layout order unless prioritised, deduped by hash', async () => {
    const { bridge, session, logs } = setup();
    await session.render(bootState());
    await session.render(tableState());
    const rebuild = bridge.of('rebuild')[0];
    const images = bridge.of('image');
    expect(images.map((i) => i.arg.containerName)).toEqual(['imgD', 'imgBot', 'imgA']);
    expect(images[0].at - rebuild.at).toBeGreaterThanOrEqual(FIRST_IMAGE_DELAY_MS);
    expect(logs).toContain('frame-complete gen=2 images=3/3');
    // Same frames again → no sends; a new player hand → one send.
    await session.render(tableState());
    expect(bridge.of('image')).toHaveLength(3);
    await session.render(tableState({}, [99, 98]));
    expect(bridge.of('image').map((i) => i.arg.containerName)).toEqual(['imgD', 'imgBot', 'imgA', 'imgA']);
  });

  it('imagePriority sends the named containers first', async () => {
    const { bridge, session } = setup();
    await session.render(bootState());
    await session.render(tableState({}, [10], { imagePriority: ['imgA', 'imgD'] }));
    expect(bridge.of('image').map((i) => i.arg.containerName)).toEqual(['imgA', 'imgD', 'imgBot']);
  });

  it('a null image is not sent', async () => {
    const { bridge, session } = setup();
    await session.render(tableState({}, null));
    expect(bridge.of('image').map((i) => i.arg.containerName)).toEqual(['imgD', 'imgBot']);
  });

  it('latest frame wins per container', async () => {
    const { bridge, session } = setup();
    await session.render(tableState());
    // A text change keeps the queue busy while two frames arrive: only the newest goes out.
    void session.render(tableState({ msg: 'HIT' }, [1, 1, 1]));
    void session.render(tableState({ msg: 'HIT' }, [2, 2, 2]));
    await session.whenIdle();
    const sent = bridge.of('image').map((i) => i.arg.imageData);
    expect(sent).not.toContainEqual([1, 1, 1]);
    expect(sent[sent.length - 1]).toEqual([2, 2, 2]);
  });

  it('drops frames queued for a page that was replaced', async () => {
    const { bridge, session } = setup();
    await session.render(tableState());
    void session.render(tableState({ msg: 'HIT' }, [1, 1, 1]));
    void session.render(infoState());
    await session.whenIdle();
    const sent = bridge.of('image').map((i) => i.arg.imageData);
    expect(sent).not.toContainEqual([1, 1, 1]);
    expect(bridge.maxInFlight).toBe(1);
  });

  it('retries once after sendFailed, marks the channel unhealthy after 3 failures', async () => {
    const { bridge, session, health, logs } = setup();
    await session.render(tableState());
    bridge.imageResults = [
      ImageRawDataUpdateResult.sendFailed,
      ImageRawDataUpdateResult.success, // retry succeeds
      ImageRawDataUpdateResult.imageException,
      ImageRawDataUpdateResult.imageException,
      ImageRawDataUpdateResult.imageException,
    ];
    await session.render(tableState({}, [3]));
    expect(session.imageChannelHealthy).toBe(true);
    await session.render(tableState({}, [4]));
    await session.render(tableState({}, [5]));
    expect(session.imageChannelHealthy).toBe(true);
    await session.render(tableState({}, [6]));
    expect(session.imageChannelHealthy).toBe(false);
    expect(health).toEqual([false]);
    expect(logs).toContain('image channel healthy=false');
    // A straggler success does not restore it: only a recovery probe does.
    await session.render(tableState({}, [7]));
    expect(session.imageChannelHealthy).toBe(false);
    expect(health).toEqual([false]);
  });

  it('global cap: at most 600 image sends per minute; the rest is held (latest wins), texts still go', async () => {
    const { bridge, session, clock, logs, timers } = setup();
    await session.render(tableState());
    expect(bridge.of('image')).toHaveLength(3);
    for (let i = 0; i < IMAGE_CAP_PER_MIN + 5; i++) await session.render(tableState({}, [100 + i]));
    const sent = bridge.of('image');
    expect(sent).toHaveLength(IMAGE_CAP_PER_MIN);
    expect(session.imageSendsLeft()).toBe(0);
    expect(logs.filter((l) => l.startsWith('image cap held'))).toHaveLength(1);
    expect(timers).toHaveLength(1);
    // A text change while held: the upgrade goes, no image.
    const textCount = bridge.of('text').length;
    await session.render(tableState({ msg: 'STAND' }, [999]));
    expect(bridge.of('text').length).toBeGreaterThan(textCount);
    expect(bridge.of('image')).toHaveLength(IMAGE_CAP_PER_MIN);
    // The window frees a slot: only the newest held frame goes.
    clock.now = sent[0].at + IMAGE_CAP_WINDOW_MS + 1;
    timers.shift()!.fn();
    await session.whenIdle();
    const after = bridge.of('image');
    expect(after).toHaveLength(IMAGE_CAP_PER_MIN + 1);
    expect(after[after.length - 1].arg.imageData).toEqual([999]);
    // Never more than 600 in any 60 s window.
    const at = after.map((c) => c.at);
    for (let i = 0; i < at.length; i++) {
      expect(at.filter((t) => t >= at[i] && t < at[i] + IMAGE_CAP_WINDOW_MS).length).toBeLessThanOrEqual(
        IMAGE_CAP_PER_MIN,
      );
    }
  });

  it('dev flag imageHealth=ignore keeps the channel healthy', async () => {
    const { bridge, session, health } = setup({ ignoreImageHealth: true });
    await session.render(tableState());
    bridge.imageResults = [
      ImageRawDataUpdateResult.imageException,
      ImageRawDataUpdateResult.imageException,
      ImageRawDataUpdateResult.imageException,
    ];
    for (const b of [[1], [2], [3]]) await session.render(tableState({}, b));
    expect(session.imageChannelHealthy).toBe(true);
    expect(health).toEqual([]);
  });

  it('logs screen changes and frame-complete per generation', async () => {
    const { session, logs } = setup();
    await session.render(bootState());
    await session.render(infoState());
    expect(logs.filter((l) => !l.startsWith('WARN'))).toEqual([
      'screen=boot gen=1',
      'frame-complete gen=1 images=0/0',
      'screen=info:stats gen=2',
      'frame-complete gen=2 images=0/0',
    ]);
  });

  it('caps text at 999 bytes on create and sends the rest as an upgrade (≤ 1999)', async () => {
    const { bridge, session } = setup();
    const long = 'ñ'.repeat(900); // 1800 bytes
    await session.render(infoState({ body: long }));
    const created = bridge.of('create')[0].arg.textObject!.find((t) => t.containerName === 'body')!;
    expect(new TextEncoder().encode(created.content!).length).toBeLessThanOrEqual(999);
    const upgrade = bridge.of('text').find((t) => t.arg.containerName === 'body')!;
    expect(upgrade.arg.content).toBe(long);
  });

  it('never sends empty text (the host rejects it)', async () => {
    const { bridge, session } = setup();
    await session.render(infoState({ foot: '' }));
    const foot = bridge.of('create')[0].arg.textObject!.find((t) => t.containerName === 'foot')!;
    expect(foot.content).toBe(' ');
  });

  describe('renders while a rebuild is in flight', () => {
    const withHdr = (state: HudRenderState, hdr: string): HudRenderState => ({
      ...state,
      textContents: { ...state.textContents, hdr },
    });
    const flush = async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    };
    const textCalls = (bridge: FakeBridge) =>
      bridge.of('text').map((t) => `${t.arg.containerName}=${t.arg.content}`);

    it('same page again: one rebuild, then the newest content as an upgrade', async () => {
      const { bridge, session } = setup();
      await session.render(infoState());
      bridge.holdRebuilds = true;
      const table = tableTextState();
      void session.render(table);
      await flush();
      expect(bridge.heldCount).toBe(1);
      void session.render(withHdr(table, 'CAPS 1,250'));
      await bridge.release();
      await session.whenIdle();
      expect(bridge.of('rebuild')).toHaveLength(1);
      expect(textCalls(bridge)).toContain('hdr=CAPS 1,250');
      expect(session.activeState?.screen).toBe('table');
      expect(session.activeState?.textContents.hdr).toBe('CAPS 1,250');
      expect(bridge.maxInFlight).toBe(1);
    });

    it('back to the outgoing page (A, B in flight, A): rebuilds A again, never diffs A into B', async () => {
      const { bridge, session } = setup();
      const info = infoState();
      await session.render(info);
      bridge.holdRebuilds = true;
      void session.render(perksState());
      await flush();
      void session.render(withHdr(info, 'INFO HEADER'));
      await flush();
      expect(bridge.of('text')).toHaveLength(0); // nothing sent into the perks page
      await bridge.release();
      await flush();
      expect(bridge.heldCount).toBe(1); // the rebuild back to info is in flight
      await bridge.release();
      await session.whenIdle();
      const rebuilds = bridge.of('rebuild');
      expect(rebuilds).toHaveLength(2);
      expect(rebuilds[1].arg.textObject?.find((t) => t.containerName === 'hdr')?.content).toBe('INFO HEADER');
      expect(session.activeState?.screen).toBe('info');
      expect(bridge.of('text')).toHaveLength(0);
      expect(bridge.of('image')).toHaveLength(0); // the perks frame belonged to a replaced page
      expect(bridge.maxInFlight).toBe(1);
    });

    it('boot, table in flight, boot again: the boot card ends up on the glasses', async () => {
      const { bridge, session, logs } = setup();
      const boot = bootState();
      await session.render(boot);
      bridge.holdRebuilds = true;
      void session.render(tableTextState());
      await flush();
      void session.render(boot);
      await bridge.release();
      await bridge.release();
      await session.whenIdle();
      expect(bridge.of('rebuild')).toHaveLength(2);
      expect(session.activeState?.screen).toBe('boot');
      expect(bridge.of('text')).toHaveLength(0);
      expect(logs.filter((l) => l.startsWith('screen='))).toEqual([
        'screen=boot gen=1',
        'screen=table:text gen=2',
        'screen=boot gen=3',
      ]);
    });

    it('A, B in flight, C queued, B again: the queued C is dropped, no second rebuild of B', async () => {
      const { bridge, session } = setup();
      await session.render(infoState());
      bridge.holdRebuilds = true;
      const table = tableTextState();
      void session.render(table);
      await flush();
      void session.render(perksState());
      void session.render(withHdr(table, 'NEWEST'));
      await bridge.release();
      await session.whenIdle();
      expect(bridge.of('rebuild')).toHaveLength(1);
      expect(session.activeState?.screen).toBe('table');
      expect(textCalls(bridge)).toEqual(['hdr=NEWEST']);
    });

    it('back to the active page before the queued rebuild starts: the rebuild is cancelled', async () => {
      const { bridge, session } = setup();
      const info = infoState();
      await session.render(info);
      bridge.holdRebuilds = true;
      // Keep the queue busy with a text upgrade so the rebuild below stays queued, not in flight.
      void session.render(withHdr(info, 'BUSY'));
      void session.render(perksState());
      void session.render(withHdr(info, 'BACK'));
      await session.whenIdle();
      expect(bridge.heldCount).toBe(0);
      expect(bridge.of('rebuild')).toHaveLength(0);
      expect(textCalls(bridge)).toEqual(['hdr=BUSY', 'hdr=BACK']);
      expect(session.activeState?.screen).toBe('info');
    });

    it('a failed rebuild retries once with the newest state that arrived in flight', async () => {
      const { bridge, session } = setup();
      await session.render(infoState());
      bridge.holdRebuilds = true;
      bridge.rebuildResults = [false, true];
      const table = tableTextState();
      void session.render(table);
      await flush();
      void session.render(withHdr(table, 'RETRY'));
      await bridge.release();
      await bridge.release();
      await session.whenIdle();
      const rebuilds = bridge.of('rebuild');
      expect(rebuilds).toHaveLength(2);
      expect(rebuilds[1].arg.textObject?.find((t) => t.containerName === 'hdr')?.content).toBe('RETRY');
      expect(session.activeState?.textContents.hdr).toBe('RETRY');
    });
  });
});
