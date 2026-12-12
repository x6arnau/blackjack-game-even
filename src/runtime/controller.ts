// GameController: owns the HUD UI state and maps HudCommand → store dispatch / UI changes → one
// render via session.render(compose(...)), never awaited (a gesture must not wait for an image).
//
// Input per screen (plan "Entrada por fase"):
//   BOOT   tap / swipe / hold skip · 2×tap exit dialog
//   MENU   ▲▼ move · tap open · 2×tap shutDownPageContainer(1) (root page)
//   TABLE  betting: ▲▼ bet · tap deal (refill when broke) · insurance: ▲▼ NO/YES · tap confirm
//          player: ▲▼ legal actions (wrap) · tap apply · dealer pacing: tap skip
//          2×tap → MENU (state already saved) · long press: hints ↔ rules summary
//   INFO / PERKS  ▲▼ page / scroll · tap or 2×tap back
//   Contextual menu: stats / help / rules / main menu (same menu on every page).
//   FOREGROUND_EXIT / SYSTEM_EXIT → store.flush(); FOREGROUND_ENTER → re-render only.
// Store changes made elsewhere (phone: reset, language, scanlines, rules) re-render.
// A gesture that would change nothing on screen blinks the screen's feedback box instead (bet
// limits also say MIN / MAX). After shutDownPageContainer(1) nothing renders until the next
// gesture, which means the dialog was cancelled: the image channel is then suspect.
import type { DispatchResult } from '../store/game-store';
import type { GameEffect, GameEvent, GameState } from '../domain/game';
import { evaluate } from '../domain/hand';
import type { PerkId } from '../domain/progression';
import type { QuipCategory } from '../domain/quips';
import { isNatural, type RoundState } from '../domain/round';
import type { RoundSummary } from '../domain/summary';
import type { Settings } from '../store/settings';
import { resolveLang, type Lang } from '../i18n';
import type { HudCommand } from '../glasses/input';
import { MENU_ITEM } from '../glasses/menu';
import type { Expression } from '../glasses/raster/dealtron';
import type { HudRenderState } from '../glasses/types';
import {
  applyFlash,
  BOOT_CHUNKS,
  compose,
  defaultViewUi,
  flashBoxFor,
  hasMessageLine,
  infoPageCount,
  isSplitRound,
  MENU_OPTIONS,
  menuIndexOf,
  perkIndexOf,
  sameRender,
  selectedAction,
  tableLayout,
  tableMessage,
  tablePhase,
  type Banner,
  type InfoKind,
  type MessageKind,
  type Screen,
  type ViewInput,
  type ViewUi,
} from '../glasses/views';
import { DealerPacer } from './dealer-pacer';
import { realTimers, type Timers } from './timers';

export interface StoreLike {
  getSnapshot(): GameState;
  getSettings(): Settings;
  subscribe(fn: () => void): () => void;
  dispatch(event: GameEvent): DispatchResult;
  flush(): void;
}

export interface SessionLike {
  render(state: HudRenderState): Promise<void>;
  whenIdle(): Promise<void>;
  imageSendsLeft(): number;
}

export interface ExitBridge {
  shutDownPageContainer(exitMode?: number): Promise<boolean> | unknown;
}

/** The shared ImageHealth (text-only decision + recovery probes); optional in tests. */
export interface HealthLike {
  textOnly(): boolean;
  maybeProbe(allowed: boolean): boolean;
  /** The exit dialog was cancelled: the host's image channel is suspect until a probe succeeds. */
  suspect?(): void;
}

export interface ControllerOptions {
  store: StoreLike;
  session: SessionLike;
  bridge: ExitBridge;
  timers?: Timers;
  /** Show the typed boot sequence (once per launch). Default true. */
  boot?: boolean;
  navigatorLanguage?: string;
  health?: HealthLike;
  log?: (line: string) => void;
}

export const BOOT_STEP_MS = 400;
export const BOOT_BLINK_MS = 200;
export const MSG_CHUNK_MS = 120;
export const CURSOR_BLINK_MS = 500;
/** Cursor toggles after a prompt (3 s at 500 ms). Ends visible. */
export const CURSOR_TOGGLES = 6;
export const FLASH_MS = 300;
/** Brightness toggles after a result (three 4/2 blinks). Ends at 4. */
export const FLASH_TOGGLES = 6;
export const IDLE_SLEEP_MS = 60_000;
/** Gesture feedback (a box blinks) when a gesture changed nothing else on screen. */
export const NUDGE_MS = 400;
/** A bet swipe at the table limit shows 'MINIMUM / MAXIMUM BET' this long. */
export const LIMIT_NOTE_MS = 1_200;

export function expressionFor(summary: RoundSummary, leveledUp: boolean): Expression {
  if (leveledUp) return 'happy';
  if (summary.playerBlackjack) return 'dizzy';
  if (summary.dealerBust) return 'sweat';
  if (summary.net < 0) return 'smug';
  return 'neutral';
}

/** The dealer actually played (some hand still alive, no dealer blackjack). */
export function dealerPlayed(round: RoundState): boolean {
  if (round.dealerBlackjack) return false;
  return round.hands.some((h) => !h.surrendered && !evaluate(h.cards).bust && !isNatural(h));
}

export class GameController {
  private readonly store: StoreLike;
  private readonly session: SessionLike;
  private readonly bridge: ExitBridge;
  private readonly timers: Timers;
  private readonly health?: HealthLike;
  private readonly log: (line: string) => void;
  private readonly navigatorLanguage?: string;
  private readonly bootEnabled: boolean;

  private ui: ViewUi = defaultViewUi();
  private returnTo: Screen = 'menu';
  private imagesHealthy = true;
  private readonly pacer: DealerPacer;
  private pacingRound: RoundState | null = null;
  private settledExpression: Expression = 'neutral';
  private wakeExpression: Expression = 'neutral';
  private lastRound: RoundState | null = null;

  private msgText: string | null = null;
  private msgTimers: unknown[] = [];
  private bootTimers: unknown[] = [];
  private idleTimer: unknown = null;

  /** Game before the settling action: header / bar values while the dealer is paced. */
  private pacingBase: GameState | null = null;
  private nudgeTimer: unknown = null;
  /** Last composed state without gesture feedback (to detect gestures that changed nothing). */
  private lastBase: HudRenderState | null = null;
  /** The flash on screen after the last render (a repeated one alternates brightness). */
  private shownFlash: { box: string; alt: boolean } | null = null;

  /** >0 while a gesture is handled: renders are batched into one at the end. */
  private batching = 0;
  /** shutDownPageContainer(1) was called; the next gesture means the dialog was cancelled. */
  private exitDialogOpen = false;

  private dispatching = false;
  private started = false;
  private unsubscribe: (() => void) | null = null;

  constructor(opts: ControllerOptions) {
    this.store = opts.store;
    this.session = opts.session;
    this.bridge = opts.bridge;
    this.timers = opts.timers ?? realTimers;
    this.health = opts.health;
    this.log = opts.log ?? (() => undefined);
    this.navigatorLanguage = opts.navigatorLanguage;
    this.bootEnabled = opts.boot ?? true;
    this.pacer = new DealerPacer({
      timers: this.timers,
      whenIdle: () => this.session.whenIdle(),
      imageSendsLeft: () => this.session.imageSendsLeft(),
      textOnly: () => this.isTextOnly(),
    });
  }

  /** Read-only view of the UI state (tests, logs). */
  get state(): Readonly<ViewUi> {
    return this.ui;
  }

  get pacing(): boolean {
    return this.pacer.active;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.unsubscribe = this.store.subscribe(() => this.onStoreChange());
    this.lastRound = this.store.getSnapshot().round;
    if (this.bootEnabled) {
      this.ui = { ...this.ui, screen: 'boot', bootChunk: 1, bootCursor: true };
      this.scheduleBoot();
    } else {
      this.ui = { ...this.ui, screen: 'menu' };
    }
    this.render();
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.pacer.cancel();
    this.clearMsgTimers();
    this.clearBootTimers();
    this.clearNudge();
    if (this.idleTimer !== null) this.timers.clearTimer(this.idleTimer);
    this.idleTimer = null;
  }

  /** Image channel health changed (HudSession → ImageHealth onChange). */
  setImageHealthy(healthy: boolean): void {
    this.imagesHealthy = healthy;
    this.render();
  }

  /** Re-renders the current screen (health change, settings). */
  refresh(): void {
    this.render();
  }

  handle(cmd: HudCommand): void {
    switch (cmd.type) {
      case 'none':
      case 'longPressRelease':
        return;
      case 'foregroundExit':
      case 'systemExit':
        this.store.flush();
        return;
      case 'foregroundEnter':
        this.render();
        return;
    }
    // One render per gesture: renders asked for while handling (pacer frame / skip, health change)
    // fold into the one at the end (a second render in the same tick would queue the in-flight
    // text upgrade again).
    this.batching += 1;
    try {
      this.onGesture(cmd);
    } finally {
      this.batching -= 1;
    }
    this.renderNow(true);
  }

  private onGesture(cmd: HudCommand): void {
    if (this.exitDialogOpen) {
      // Input after shutDownPageContainer(1): the user cancelled the exit dialog. The host's image
      // channel can be broken after that, so it is suspect (text-only until a probe succeeds).
      this.exitDialogOpen = false;
      this.log('exit-dialog cancelled');
      this.health?.suspect?.();
    }
    this.clearNudge();
    this.touch();
    if (cmd.type === 'menu') {
      this.onMenuItem(cmd.itemID);
      return;
    }
    switch (this.ui.screen) {
      case 'boot':
        // Any gesture skips the boot text, except 2×tap (exit dialog on the root page).
        if (cmd.type === 'doubleClick') this.exit();
        else this.finishBoot();
        break;
      case 'menu':
        this.onMenu(cmd);
        break;
      case 'table':
        this.onTable(cmd);
        break;
      case 'info':
        this.onInfo(cmd);
        break;
      case 'perks':
        this.onPerks(cmd);
        break;
    }
  }

  // ─────────────────────────── screens ───────────────────────────

  private set(patch: Partial<ViewUi>): void {
    this.ui = { ...this.ui, ...patch };
  }

  private onMenu(cmd: HudCommand): void {
    switch (cmd.type) {
      case 'up':
        this.set({ menuIndex: menuIndexOf(this.ui.menuIndex - 1) });
        break;
      case 'down':
        this.set({ menuIndex: menuIndexOf(this.ui.menuIndex + 1) });
        break;
      case 'click': {
        const option = MENU_OPTIONS[menuIndexOf(this.ui.menuIndex)];
        if (option === 'play') this.goTable();
        else if (option === 'perks') this.openPerks();
        else this.openInfo(option);
        break;
      }
      case 'doubleClick':
        this.exit();
        break;
      default:
        break;
    }
  }

  private onInfo(cmd: HudCommand): void {
    const pages = infoPageCount(this.viewInput(), this.ui.infoKind);
    switch (cmd.type) {
      case 'up':
        this.set({ infoPage: Math.max(0, this.ui.infoPage - 1) });
        break;
      case 'down':
        this.set({ infoPage: Math.min(pages - 1, this.ui.infoPage + 1) });
        break;
      case 'click':
      case 'doubleClick':
        this.back();
        break;
      default:
        break;
    }
  }

  private onPerks(cmd: HudCommand): void {
    switch (cmd.type) {
      case 'up':
        this.set({ perkIndex: perkIndexOf(this.ui.perkIndex - 1) });
        break;
      case 'down':
        this.set({ perkIndex: perkIndexOf(this.ui.perkIndex + 1) });
        break;
      case 'click':
      case 'doubleClick':
        this.back();
        break;
      default:
        break;
    }
  }

  private onMenuItem(itemID: number): void {
    if (this.ui.screen === 'boot') this.finishBoot();
    if (this.pacer.active) this.pacer.skip();
    switch (itemID) {
      case MENU_ITEM.stats:
        this.openInfo('stats');
        break;
      case MENU_ITEM.help:
        this.openInfo('help');
        break;
      case MENU_ITEM.rules:
        this.openInfo('rules');
        break;
      case MENU_ITEM.menu:
        this.goMenu();
        break;
      default:
        break;
    }
  }

  private onTable(cmd: HudCommand): void {
    if (this.pacer.active) {
      if (cmd.type === 'click') this.pacer.skip();
      else if (cmd.type === 'doubleClick') {
        this.pacer.skip();
        this.goMenu();
      }
      return;
    }
    if (cmd.type === 'doubleClick') {
      this.goMenu();
      return;
    }
    if (cmd.type === 'longPress') {
      this.set({ showRules: !this.ui.showRules, resultFocus: false });
      return;
    }
    const game = this.store.getSnapshot();
    switch (tablePhase(game, this.ui)) {
      case 'betting':
      case 'result':
        if (cmd.type === 'up' || cmd.type === 'down') {
          const before = game.bet;
          this.dispatch({ type: 'stepBet', dir: cmd.type === 'up' ? 1 : -1 });
          this.set({ resultFocus: false });
          // At the table limit the bet does not move: say so (and blink the bet).
          if (this.store.getSnapshot().bet === before) this.nudge(isSplitRound(game) ? 'act' : 'plr', cmd.type === 'up' ? 'max' : 'min');
        } else if (cmd.type === 'click') {
          this.deal();
        }
        break;
      case 'broke':
        if (cmd.type === 'click') this.refill();
        break;
      case 'insurance':
        if (cmd.type === 'up' || cmd.type === 'down') this.set({ insuranceYes: !this.ui.insuranceYes });
        else if (cmd.type === 'click') {
          const take = this.ui.insuranceYes;
          const res = this.dispatch({ type: 'insurance', take });
          this.set({ insuranceYes: false, actionIndex: 0 });
          this.afterRoundStep(res, 'insurance');
        }
        break;
      case 'player': {
        if (cmd.type === 'up' || cmd.type === 'down') {
          const sel = selectedAction(game, this.ui.actionIndex);
          if (sel) {
            const n = sel.legal.length;
            this.set({ actionIndex: (sel.index + (cmd.type === 'down' ? 1 : -1) + n) % n });
          }
        } else if (cmd.type === 'click') {
          const sel = selectedAction(game, this.ui.actionIndex);
          if (!sel) break;
          const res = this.dispatch({ type: 'action', action: sel.action });
          this.set({ actionIndex: 0 });
          this.afterRoundStep(res, 'action', game);
        }
        break;
      }
      case 'dealer':
        break;
    }
  }

  private deal(): void {
    const res = this.dispatch({ type: 'deal' });
    if (res.error) {
      this.log(`deal refused error=${res.error}`);
      return;
    }
    this.settledExpression = 'neutral';
    this.set({ actionIndex: 0, insuranceYes: false, banner: null, resultFocus: false, expression: 'neutral', pacingShown: null });
    this.afterRoundStep(res, 'deal');
  }

  private refill(): void {
    const res = this.dispatch({ type: 'refill' });
    if (res.error) return;
    const perk = res.effects.find((e): e is Extract<GameEffect, { type: 'perkUnlocked' }> => e.type === 'perkUnlocked');
    this.set({ banner: { ...(this.ui.banner ?? {}), perk: perk?.perk }, resultFocus: !!perk });
  }

  /** After deal / insurance / action: settle the banner, DEALTRON and dealer pacing. */
  private afterRoundStep(res: DispatchResult, source: 'deal' | 'insurance' | 'action', before?: GameState): void {
    const settled = res.effects.find((e): e is Extract<GameEffect, { type: 'roundSettled' }> => e.type === 'roundSettled');
    if (!settled) return;
    let levelUp: number | undefined;
    let perk: PerkId | undefined;
    let xp: number | undefined;
    let quip: { category: QuipCategory; index: number } | undefined;
    for (const e of res.effects) {
      if (e.type === 'levelUp') levelUp = Math.max(levelUp ?? 0, e.level);
      else if (e.type === 'perkUnlocked' && perk === undefined) perk = e.perk;
      else if (e.type === 'xp') xp = e.amount;
      else if (e.type === 'quip') quip = { category: e.category, index: e.index };
    }
    const banner: Banner = {};
    if (quip) banner.quip = quip;
    if (levelUp !== undefined) banner.levelUp = levelUp;
    if (perk) banner.perk = perk;
    if (xp !== undefined) banner.xp = xp;
    this.settledExpression = expressionFor(settled.summary, levelUp !== undefined);
    this.set({ banner, resultFocus: true });

    const round = this.store.getSnapshot().round;
    if (source === 'action' && round && dealerPlayed(round) && round.dealer.length >= 2) {
      const frames: number[] = [];
      for (let shown = 2; shown <= round.dealer.length; shown++) frames.push(shown);
      this.pacingRound = round;
      this.pacingBase = before ?? null;
      this.set({ pacingShown: 1 });
      this.pacer.start(
        frames,
        (shown) => {
          this.set({ pacingShown: shown });
          this.render();
        },
        () => {
          this.pacingRound = null;
          this.pacingBase = null;
          this.set({ pacingShown: null, expression: this.settledExpression });
          this.render();
        },
      );
    } else {
      this.set({ expression: this.settledExpression });
    }
  }

  private goTable(): void {
    this.set({ screen: 'table', msgFx: null });
    this.msgText = null;
  }

  private goMenu(): void {
    this.set({ screen: 'menu', menuIndex: 0 });
  }

  private openInfo(kind: InfoKind): void {
    if (this.ui.screen === 'table' || this.ui.screen === 'menu') this.returnTo = this.ui.screen;
    this.set({ screen: 'info', infoKind: kind, infoPage: 0 });
  }

  private openPerks(): void {
    if (this.ui.screen === 'table' || this.ui.screen === 'menu') this.returnTo = this.ui.screen;
    this.set({ screen: 'perks', perkIndex: 0 });
  }

  private back(): void {
    if (this.returnTo === 'table') this.goTable();
    else this.set({ screen: 'menu' });
  }

  private exit(): void {
    // The page under the dialog must stay still: no more boot steps (their final rebuild to MENU
    // would land under the dialog). A cancelled dialog's next gesture finishes the boot instead.
    this.clearBootTimers();
    this.exitDialogOpen = true;
    this.log('exit-dialog shutDownPageContainer(1)');
    this.store.flush();
    try {
      const r = this.bridge.shutDownPageContainer(1);
      if (r instanceof Promise) r.catch(() => undefined);
    } catch {
      // the host shows (or not) its exit dialog; nothing to recover here
    }
  }

  // ─────────────────────────── boot ───────────────────────────

  private scheduleBoot(): void {
    const at = (ms: number, fn: () => void) => this.bootTimers.push(this.timers.setTimer(fn, ms));
    for (let chunk = 2; chunk <= BOOT_CHUNKS; chunk++) {
      at(BOOT_STEP_MS * (chunk - 1), () => {
        this.set({ bootChunk: chunk });
        this.render();
      });
    }
    const end = BOOT_STEP_MS * (BOOT_CHUNKS - 1);
    at(end + BOOT_BLINK_MS, () => {
      this.set({ bootCursor: false });
      this.render();
    });
    at(end + 2 * BOOT_BLINK_MS, () => {
      this.set({ bootCursor: true });
      this.render();
    });
    at(end + 3 * BOOT_BLINK_MS, () => {
      this.finishBoot();
      this.render();
    });
  }

  private clearBootTimers(): void {
    for (const h of this.bootTimers) this.timers.clearTimer(h);
    this.bootTimers = [];
  }

  private finishBoot(): void {
    this.clearBootTimers();
    if (this.ui.screen === 'boot') this.set({ screen: 'menu', menuIndex: 0 });
  }

  // ─────────────────────────── store ───────────────────────────

  private dispatch(event: GameEvent): DispatchResult {
    this.dispatching = true;
    try {
      const res = this.store.dispatch(event);
      this.lastRound = this.store.getSnapshot().round;
      return res;
    } finally {
      this.dispatching = false;
    }
  }

  /** A change made elsewhere (phone): keep the UI consistent, then re-render. */
  private onStoreChange(): void {
    if (this.dispatching) return;
    const game = this.store.getSnapshot();
    if (game.round !== this.lastRound) {
      this.lastRound = game.round;
      if (this.pacer.active && game.round !== this.pacingRound) {
        this.pacer.cancel();
        this.pacingRound = null;
        this.pacingBase = null;
        this.set({ pacingShown: null, expression: this.settledExpression });
      }
      if (!game.round) {
        this.settledExpression = 'neutral';
        this.set({ banner: null, resultFocus: false, expression: 'neutral', actionIndex: 0, insuranceYes: false });
      }
    }
    if (this.started) this.render();
  }

  // ─────────────────────────── idle DEALTRON ───────────────────────────

  private touch(): void {
    if (this.ui.expression === 'sleep') this.set({ expression: this.wakeExpression });
    if (this.idleTimer !== null) this.timers.clearTimer(this.idleTimer);
    this.idleTimer = this.timers.setTimer(() => this.onIdle(), IDLE_SLEEP_MS);
  }

  private onIdle(): void {
    this.idleTimer = null;
    if (this.ui.screen !== 'table' || this.pacer.active || this.ui.expression === 'sleep') return;
    this.wakeExpression = this.ui.expression;
    this.set({ expression: 'sleep' });
    this.render();
  }

  // ─────────────────────────── message micro-animation ───────────────────────────

  private clearMsgTimers(): void {
    for (const h of this.msgTimers) this.timers.clearTimer(h);
    this.msgTimers = [];
  }

  /** Typed reveal (2–3 chunks, 120 ms), then cursor blink (prompts) or brightness flash (results). */
  private startMsgFx(kind: MessageKind, text: string): void {
    this.clearMsgTimers();
    if (kind === 'status') {
      this.ui = { ...this.ui, msgFx: null };
      return;
    }
    const chunks = Array.from(text).length > 24 ? 3 : 2;
    this.ui = { ...this.ui, msgFx: { chunk: 1, chunks, cursor: true } };
    const at = (ms: number, fn: () => void) =>
      this.msgTimers.push(
        this.timers.setTimer(() => {
          fn();
          this.render();
        }, ms),
      );
    for (let c = 2; c <= chunks; c++) {
      at(MSG_CHUNK_MS * (c - 1), () => this.set({ msgFx: { chunk: c, chunks, cursor: true } }));
    }
    const typed = MSG_CHUNK_MS * (chunks - 1);
    if (kind === 'prompt') {
      for (let k = 1; k <= CURSOR_TOGGLES; k++) {
        const cursor = k % 2 === 0;
        at(typed + CURSOR_BLINK_MS * k, () => this.set({ msgFx: k === CURSOR_TOGGLES ? null : { chunk: chunks, chunks, cursor } }));
      }
    } else if (kind === 'result') {
      for (let k = 1; k <= FLASH_TOGGLES; k++) {
        const flash = k % 2 === 1 ? 2 : 4;
        at(typed + FLASH_MS * k, () => this.set({ msgFx: k === FLASH_TOGGLES ? null : { chunk: chunks, chunks, cursor: false, flash } }));
      }
    } else {
      at(typed + MSG_CHUNK_MS, () => this.set({ msgFx: null }));
    }
  }

  // ─────────────────────────── render ───────────────────────────

  private isTextOnly(): boolean {
    return this.health ? this.health.textOnly() : !this.imagesHealthy;
  }

  private lang(): Lang {
    return resolveLang(this.store.getSettings().lang, this.navigatorLanguage);
  }

  private viewInput(textOnly = this.isTextOnly()): ViewInput {
    const settings = this.store.getSettings();
    return {
      game: this.store.getSnapshot(),
      lang: this.lang(),
      scanlines: settings.scanlines,
      textOnly,
      ui: this.ui,
      pacingBase: this.pacingBase,
    };
  }

  // ─────────────────────────── gesture feedback ───────────────────────────

  /** Blinks `box` briefly (and shows the bet-limit note) after a gesture. */
  private nudge(box: string, note: 'min' | 'max' | null = null): void {
    if (this.nudgeTimer !== null) this.timers.clearTimer(this.nudgeTimer);
    // The same box is still blinking (repeated gesture): switch to the second brightness.
    const alt = this.shownFlash?.box === box ? !this.shownFlash.alt : false;
    this.set({ flashBox: box, flashAlt: alt, limitNote: note });
    this.nudgeTimer = this.timers.setTimer(
      () => {
        this.nudgeTimer = null;
        this.set({ flashBox: null, flashAlt: false, limitNote: null });
        this.render();
      },
      note ? LIMIT_NOTE_MS : NUDGE_MS,
    );
  }

  private clearNudge(): void {
    if (this.nudgeTimer !== null) this.timers.clearTimer(this.nudgeTimer);
    this.nudgeTimer = null;
    if (this.ui.flashBox !== null || this.ui.limitNote !== null) this.set({ flashBox: null, flashAlt: false, limitNote: null });
  }

  // ─────────────────────────── render ───────────────────────────

  /** Renders now, or once at the end of the gesture being handled. */
  private render(): void {
    if (this.batching > 0) return;
    this.renderNow(false);
  }

  /**
   * `gesture`: the render that ends a gesture. When it would show exactly what is already on
   * screen, the screen's feedback box blinks instead (every gesture gets visible feedback).
   */
  private renderNow(gesture: boolean): void {
    if (!this.started) return;
    // Under the system exit dialog the page stays still until the next gesture (dialog cancelled).
    if (this.exitDialogOpen) return;
    let textOnly = this.isTextOnly();
    if (textOnly && this.ui.screen === 'table' && !this.pacer.active && this.health?.maybeProbe(true)) textOnly = false;
    const game = this.store.getSnapshot();
    // Animated message line: every table layout that has one (TABLE, SPLIT, both text-only).
    if (this.ui.screen === 'table' && hasMessageLine(tableLayout(game, textOnly))) {
      const msg = tableMessage({ ...this.viewInput(textOnly), ui: { ...this.ui, msgFx: null } });
      if (msg.text !== this.msgText) {
        this.msgText = msg.text;
        this.startMsgFx(msg.kind, msg.text);
      }
    } else if (this.msgText !== null || this.ui.msgFx) {
      this.msgText = null;
      this.clearMsgTimers();
      this.ui = { ...this.ui, msgFx: null };
    }
    let state: HudRenderState;
    try {
      const base = compose({ ...this.viewInput(textOnly), ui: { ...this.ui, flashBox: null } });
      if (gesture && !this.ui.flashBox && this.lastBase && sameRender(base, this.lastBase)) this.nudge(flashBoxFor(this.ui.screen));
      state = applyFlash(base, this.ui.flashBox, this.ui.flashAlt);
      this.lastBase = base;
      this.shownFlash = this.ui.flashBox ? { box: this.ui.flashBox, alt: this.ui.flashAlt } : null;
    } catch (error) {
      this.log(`compose failed screen=${this.ui.screen}${error instanceof Error ? ` (${error.message})` : ''}`);
      return;
    }
    void this.session.render(state).catch((error: unknown) => {
      this.log(`render failed${error instanceof Error ? ` (${error.message})` : ''}`);
    });
  }
}
