// View inputs: everything a compose function needs (game snapshot, settings, UI state owned by the
// runtime controller). Views are pure: same input, same HudRenderState.
import type { GameState, LastQuip } from '../../domain/game';
import type { PerkId } from '../../domain/progression';
import type { Lang } from '../../store/settings';
import type { Expression } from '../raster/dealtron';
import type { TextColor } from '../types';

export type Screen = 'boot' | 'menu' | 'table' | 'info' | 'perks';
export type InfoKind = 'stats' | 'help' | 'rules';
export type MenuOption = 'play' | 'stats' | 'perks' | 'help' | 'rules';

export const MENU_OPTIONS: readonly MenuOption[] = ['play', 'stats', 'perks', 'help', 'rules'];

/** What the last settled round (or refill) produced: shown until the next deal. */
export interface Banner {
  quip?: LastQuip;
  levelUp?: number;
  perk?: PerkId;
  xp?: number;
}

/** Message micro-animation: typed in chunks, blinking cursor or brightness flash. */
export interface MsgFx {
  /** Chunks shown so far (1…chunks). */
  chunk: number;
  chunks: number;
  /** Trailing '_' visible (prompts). */
  cursor: boolean;
  /** Brightness override for the message (results flash 4/2). */
  flash?: TextColor;
}

export interface ViewUi {
  screen: Screen;
  /** Boot text chunks revealed (1…3). */
  bootChunk: number;
  /** Boot cursor visible. */
  bootCursor: boolean;
  menuIndex: number;
  /** Selected legal action (player turn). */
  actionIndex: number;
  /** Insurance selector: false = [ NO ] (default). */
  insuranceYes: boolean;
  /** Long press: act line 2 shows the rules summary instead of hints. */
  showRules: boolean;
  /** Dealer pacing: dealer cards visible (hole revealed from 2); null = not pacing. */
  pacingShown: number | null;
  banner: Banner | null;
  /** Result just settled: perk / quip lines take the action bar until the next swipe. */
  resultFocus: boolean;
  infoKind: InfoKind;
  infoPage: number;
  perkIndex: number;
  expression: Expression;
  /** null = steady message (full text, cursor on for prompts, no flash). */
  msgFx: MsgFx | null;
  /** A bet swipe hit the table limit: act line 2 says so for a moment. */
  limitNote: 'min' | 'max' | null;
  /** Gesture feedback: this text container blinks (brightness 4 ↔ 2) for a moment. */
  flashBox: string | null;
  /** A repeated flash on the same box uses a second brightness (so it still changes). */
  flashAlt: boolean;
}

export interface ViewInput {
  game: GameState;
  lang: Lang;
  scanlines: boolean;
  /** Image channel unhealthy: text-only table layouts. */
  textOnly: boolean;
  ui: ViewUi;
  /**
   * Dealer pacing: the game as it was before the settling action. The reducer has already paid
   * the round, so the header caps and the status bar (streak, XP) come from here until the
   * pacing ends; otherwise they would give the result away before the dealer draws.
   */
  pacingBase?: GameState | null;
}

export function defaultViewUi(): ViewUi {
  return {
    screen: 'menu',
    bootChunk: 1,
    bootCursor: true,
    menuIndex: 0,
    actionIndex: 0,
    insuranceYes: false,
    showRules: false,
    pacingShown: null,
    banner: null,
    resultFocus: false,
    infoKind: 'stats',
    infoPage: 0,
    perkIndex: 0,
    expression: 'neutral',
    msgFx: null,
    limitNote: null,
    flashBox: null,
    flashAlt: false,
  };
}
