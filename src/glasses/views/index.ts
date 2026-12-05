// compose(input) → HudRenderState for the current screen. Pure: the runtime controller owns the UI
// state and calls this on every change, then hands the result to HudSession.render (not awaited).
import type { HudRenderState, TextColor } from '../types';
import { composeBoot } from './boot';
import { composeInfo } from './info';
import { composeMenu } from './menu';
import { composePerks } from './perks';
import { composeTable } from './table';
import type { Screen, ViewInput } from './types';

export function compose(input: ViewInput): HudRenderState {
  return applyFlash(composeScreen(input), input.ui.flashBox, input.ui.flashAlt);
}

function composeScreen(input: ViewInput): HudRenderState {
  switch (input.ui.screen) {
    case 'boot':
      return composeBoot(input);
    case 'menu':
      return composeMenu(input);
    case 'table':
      return composeTable(input);
    case 'info':
      return composeInfo(input);
    case 'perks':
      return composePerks(input);
  }
}

/**
 * Gesture feedback: `box` blinks (bright boxes dim to 2, dim ones light up to 4). `alt` is the
 * second brightness for a repeated flash (1 or 3, never the box's own). Text-only.
 */
export function applyFlash(state: HudRenderState, box: string | null, alt = false): HudRenderState {
  if (!box) return state;
  const d = state.layout.text.find((x) => x.containerName === box);
  if (!d) return state;
  const base = state.textColors?.[box] ?? d.textColor ?? 4;
  const primary: TextColor = base >= 4 ? 2 : 4;
  const second: TextColor = primary === 2 ? 1 : base === 3 ? 2 : 3;
  const flash = alt ? second : primary;
  return { ...state, textColors: { ...state.textColors, [box]: flash } };
}

/** Default box to blink when a gesture changed nothing on screen. */
export function flashBoxFor(screen: Screen): string {
  switch (screen) {
    case 'table':
      return 'act';
    case 'info':
      return 'hdr';
    case 'boot':
      return 'body';
    default:
      return 'foot';
  }
}

/** Same page, texts, brightness and images: a render of `b` after `a` would show nothing new. */
export function sameRender(a: HudRenderState, b: HudRenderState): boolean {
  if (a.layout !== b.layout) return false;
  const sameRecord = <T>(x: Record<string, T>, y: Record<string, T>, eq: (p: T, q: T) => boolean) => {
    const kx = Object.keys(x);
    if (kx.length !== Object.keys(y).length) return false;
    return kx.every((k) => k in y && eq(x[k], y[k]));
  };
  const sameBytes = (p: number[] | null, q: number[] | null) =>
    p === q || (!!p && !!q && p.length === q.length && p.every((v, i) => v === q[i]));
  return (
    sameRecord(a.textContents, b.textContents, (p, q) => p === q) &&
    sameRecord(a.textColors ?? {}, b.textColors ?? {}, (p, q) => p === q) &&
    sameRecord(a.images, b.images, sameBytes)
  );
}

export * from './types';
export { BOOT_CHUNKS } from './boot';
export { infoPageCount } from './info';
export { menuIndexOf } from './menu';
export { perkIndexOf } from './perks';
export {
  hasMessageLine,
  isSplitRound,
  selectedAction,
  tableLayout,
  tableMessage,
  tablePhase,
  type MessageKind,
  type TableMessage,
  type TablePhase,
} from './table';
export { TAB_IDS, tabStrip, type TabId } from './common';
