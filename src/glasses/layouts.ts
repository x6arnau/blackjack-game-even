// Container registry and page layouts (helpers adapted from routex, MIT). IDs and names are fixed
// app-wide so textContainerUpgrade always matches. Every page puts `evt` (full screen, the only
// capture container) at the back and sets zOrderIndex on every container (declaration order).
// Images never overlap a text container (text drawn over an image is unreadable), except `evt`.
// Text never overlaps text, except an overlay: a borderless line (`hint`, `desc`) placed exactly
// on one line of a bordered panel (`act`, `body`), so one panel shows lines at different
// brightness (line 1 bright, hints dim).
//
// Left edge: every text row starts at x = 13 and ends at x = 563 (COL_X / COL_R), whatever its
// border and padding; panels draw their border at x = 8…568.
import type { ImageDescriptor, LayoutDescriptor, TextColor, TextDescriptor } from './types';
import { CASCADE_H, CASCADE_W, SPLIT_W } from './raster/card-sprites';
import { innerWidth, LINE_HEIGHT, linesFor } from './utils';

export { CASCADE_H, CASCADE_W, SPLIT_W };

export const HUD_W = 576;
export const HUD_H = 288;
/** Border radius used by bordered containers (SDK range 0–10). */
export const BORDER_RADIUS = 6;

export const ID = {
  // Text
  evt: 1,
  hdr: 2,
  dlr: 3,
  msg: 4,
  plr: 5,
  act: 6,
  body: 7,
  foot: 8,
  cardsD: 9,
  cardsA: 10,
  cardsB: 11,
  bar: 12,
  desc: 13,
  hint: 14,
  // Image
  logo: 20,
  imgD: 21,
  imgA: 22,
  imgB: 23,
  imgBot: 24,
  imgPerk: 25,
} as const;

export type ContainerName = keyof typeof ID;
export type ImageName = 'logo' | 'imgD' | 'imgA' | 'imgB' | 'imgBot' | 'imgPerk';
export type TextName = Exclude<ContainerName, ImageName>;

type TextSpec = {
  name: TextName;
  x: number;
  y: number;
  w: number;
  h: number;
  pad?: number;
  border?: [width: number, color: number, radius: number];
  color?: TextColor;
};

export function text(spec: TextSpec): TextDescriptor {
  const [borderWidth, borderColor, borderRadius] = spec.border ?? [0, 0, 0];
  return {
    containerID: ID[spec.name],
    containerName: spec.name,
    xPosition: spec.x,
    yPosition: spec.y,
    width: spec.w,
    height: spec.h,
    borderWidth,
    borderColor,
    borderRadius,
    paddingLength: spec.pad ?? 4,
    isEventCapture: 0,
    ...(spec.color !== undefined ? { textColor: spec.color } : {}),
  };
}

export function image(name: ImageName, x: number, y: number, w: number, h: number): ImageDescriptor {
  return { containerID: ID[name], containerName: name, xPosition: x, yPosition: y, width: w, height: h };
}

/** Full-screen capture container, always first (= back) on every page. */
export const EVT: TextDescriptor = {
  containerID: ID.evt,
  containerName: 'evt',
  xPosition: 0,
  yPosition: 0,
  width: HUD_W,
  height: HUD_H,
  borderWidth: 0,
  borderColor: 0,
  borderRadius: 0,
  paddingLength: 0,
  isEventCapture: 1,
};

type Entry = { kind: 'text'; d: TextDescriptor } | { kind: 'image'; d: ImageDescriptor };

/** Assigns zOrderIndex 1…n in the given order (evt first = back) and splits by container kind. */
export function zPage(key: string, ordered: Entry[]): LayoutDescriptor {
  const textList: TextDescriptor[] = [];
  const imageList: ImageDescriptor[] = [];
  ordered.forEach((entry, i) => {
    if (entry.kind === 'text') textList.push({ ...entry.d, zOrderIndex: i + 1 });
    else imageList.push({ ...entry.d, zOrderIndex: i + 1 });
  });
  return { key, text: textList, list: [], image: imageList };
}

export const T = (d: TextDescriptor): Entry => ({ kind: 'text', d });
export const I = (d: ImageDescriptor): Entry => ({ kind: 'image', d });

const PANEL: [number, number, number] = [1, 8, BORDER_RADIUS];

/** Text column: every row starts at COL_X and ends at COL_R (panels draw their border 5 px out). */
export const COL_X = 13;
export const COL_R = 563;

/** A full-width row whose text starts at COL_X: the box is shifted left by its padding + border. */
function row(name: TextName, y: number, h: number, pad: number, color: TextColor, border?: [number, number, number]): TextDescriptor {
  const inset = pad + (border ? border[0] : 0);
  return text({ name, x: COL_X - inset, y, w: COL_R - COL_X + 2 * inset, h, pad, color, border });
}

/**
 * A borderless overlay exactly on line `line` (0-based) of a bordered `panel`: same x, width and
 * line position as the panel's own text, so the panel shows one line at another brightness.
 */
export function overlay(panel: TextDescriptor, line: number, name: TextName, color: TextColor): TextDescriptor {
  const inset = panel.borderWidth + panel.paddingLength;
  return text({
    name,
    x: panel.xPosition + inset,
    y: panel.yPosition + inset + line * LINE_HEIGHT,
    w: panel.width - 2 * inset,
    h: LINE_HEIGHT,
    pad: 0,
    color,
  });
}

// ─────────────────────────── BOOT ───────────────────────────

/** Typed boot lines (9 lines). */
export const LAYOUT_BOOT = zPage('boot', [T(EVT), T(row('body', 8, 272, 4, 4))]);

// ─────────────────────────── MENU (root) ───────────────────────────

const HDR_32 = row('hdr', 0, 32, 2, 3);
const MENU_BODY = text({ name: 'body', x: 8, y: 152, w: 560, h: 92, pad: 4, border: PANEL, color: 4 });

/**
 * Title / pause screen: hdr, logo image, bordered option panel (3 lines: options bright, the
 * selected option's status at 3, a rules summary at 2), foot.
 */
export const LAYOUT_MENU = zPage('menu', [
  T(EVT),
  T(HDR_32),
  I(image('logo', 144, 36, 288, 112)),
  T(MENU_BODY),
  T(overlay(MENU_BODY, 1, 'desc', 3)),
  T(overlay(MENU_BODY, 2, 'hint', 2)),
  T(row('foot', 250, 34, 3, 2)),
]);

// ─────────────────────────── TABLE / SPLIT (image cards) ───────────────────────────
//
// Two columns, like a real table seen from the player's seat: the dealer's cascade on the left
// with the DEALER text and DEALTRON beside it, the player's cascade on the right with the YOU
// text and the streak / level block. Cards cascade diagonally (src/glasses/raster/card-sprites).
//
//   hdr ──────────────────────────────────────────────── y 0–30
//   imgD 100×144 │ dlr        │ imgA 100×144 │ plr          y 30/34–178
//                │ imgBot     │              │ bar (2 lines)
//   msg ──────────────────────────────────────────────── y 182–214
//   act + hint (bordered panel) ───────────────────────── y 216–282

/** Card cascades: top edge and the two columns' x. */
export const CASCADE_Y = 34;
export const DEALER_X = 8;
export const PLAYER_X = 276;
/** Text column beside each cascade. */
export const DEALER_TEXT_X = DEALER_X + CASCADE_W + 4;
export const PLAYER_TEXT_X = PLAYER_X + CASCADE_W + 4;

const HDR_30 = row('hdr', 0, 30, 1, 3);
const IMG_D = image('imgD', DEALER_X, CASCADE_Y, CASCADE_W, CASCADE_H);
const IMG_A = image('imgA', PLAYER_X, CASCADE_Y, CASCADE_W, CASCADE_H);
const DLR = text({ name: 'dlr', x: DEALER_TEXT_X, y: 30, w: PLAYER_X - 8 - DEALER_TEXT_X, h: 62, pad: 4, color: 3 });
const IMG_BOT = image('imgBot', DEALER_TEXT_X + 4, 102, 72, 56);
const PLR = text({ name: 'plr', x: PLAYER_TEXT_X, y: 30, w: 568 - PLAYER_TEXT_X, h: 92, pad: 4, color: 4 });
/** Streak / level block under the player text: 2 lines, dim. */
const BAR = text({ name: 'bar', x: PLAYER_TEXT_X + 4, y: 124, w: 568 - PLAYER_TEXT_X - 8, h: 54, pad: 0, color: 2 });
const MSG = row('msg', 182, 32, 2, 4);
const ACT = text({ name: 'act', x: 8, y: 216, w: 560, h: 66, pad: 4, border: PANEL, color: 4 });
const HINT = overlay(ACT, 1, 'hint', 2);

/** One hand, from the bet to the result without a rebuild (8 text + 3 image). */
export const LAYOUT_TABLE = zPage('table', [
  T(EVT),
  T(HDR_30),
  I(IMG_D),
  T(DLR),
  I(IMG_BOT),
  I(IMG_A),
  T(PLR),
  T(BAR),
  T(MSG),
  T(ACT),
  T(HINT),
]);

/** Split hands: two 226×144 images of two hand columns each (hands 1–2, 3–4). */
export const SPLIT_A_X = DEALER_X + CASCADE_W + 4;
export const SPLIT_B_X = SPLIT_A_X + SPLIT_W + 4;

/**
 * 2–4 hands (5 text + 3 image): the dealer's cascade carries its own drawn header (total), each
 * hand column a header with its number, total and stake. One rebuild at the first split only.
 */
export const LAYOUT_SPLIT = zPage('split', [
  T(EVT),
  T(HDR_30),
  I(IMG_D),
  I(image('imgA', SPLIT_A_X, CASCADE_Y, SPLIT_W, CASCADE_H)),
  I(image('imgB', SPLIT_B_X, CASCADE_Y, SPLIT_W, CASCADE_H)),
  T(MSG),
  T(ACT),
  T(HINT),
]);

// ─────────────────────────── TABLE_T / SPLIT_T (text cards) ───────────────────────────
// Same columns, cards listed one per line (vertical, like the cascades).

const CARDS_D = text({ name: 'cardsD', x: DEALER_X, y: 30, w: CASCADE_W, h: 152, pad: 4, color: 4 });

/** Text-only table (image channel unhealthy). `bar` and `hint` are dropped: 8 text containers max. */
export const LAYOUT_TABLE_TEXT = zPage('table.text', [
  T(EVT),
  T(HDR_30),
  T(CARDS_D),
  T(DLR),
  T(text({ name: 'cardsA', x: PLAYER_X, y: 30, w: CASCADE_W, h: 152, pad: 4, color: 4 })),
  T(PLR),
  T(MSG),
  T(ACT),
]);

/** Text-only split: one line per hand in two columns (8 text). */
export const LAYOUT_SPLIT_TEXT = zPage('split.text', [
  T(EVT),
  T(HDR_30),
  T(CARDS_D),
  T(text({ name: 'cardsA', x: SPLIT_A_X, y: 30, w: SPLIT_W, h: 152, pad: 4, color: 4 })),
  T(text({ name: 'cardsB', x: SPLIT_B_X, y: 30, w: SPLIT_W, h: 152, pad: 4, color: 4 })),
  T(MSG),
  T(ACT),
  T(HINT),
]);

// ─────────────────────────── INFO / PERKS ───────────────────────────

const FOOT_INFO = row('foot', 252, 34, 3, 2);

/** Stats, help and rules: hdr + body (7 lines) + foot. */
export const LAYOUT_INFO = zPage('info', [
  T(EVT),
  T(HDR_32),
  T(text({ name: 'body', x: 8, y: 36, w: 560, h: 212, pad: 4, border: PANEL, color: 3 })),
  T(FOOT_INFO),
]);

/** Perk list (left), selected perk art + how to unlock it / flavour (right). */
export const LAYOUT_PERKS = zPage('perks', [
  T(EVT),
  T(HDR_32),
  T(text({ name: 'body', x: 8, y: 36, w: 300, h: 212, pad: 4, border: PANEL, color: 3 })),
  I(image('imgPerk', 376, 36, 128, 112)),
  T(text({ name: 'desc', x: 312, y: 152, w: 256, h: 96, pad: 4, color: 2 })),
  T(FOOT_INFO),
]);

export const ALL_LAYOUTS: readonly LayoutDescriptor[] = [
  LAYOUT_BOOT,
  LAYOUT_MENU,
  LAYOUT_TABLE,
  LAYOUT_SPLIT,
  LAYOUT_TABLE_TEXT,
  LAYOUT_SPLIT_TEXT,
  LAYOUT_INFO,
  LAYOUT_PERKS,
];

/** Inner width (px) and line count of a text container in a layout. */
export function textBox(layout: LayoutDescriptor, name: string): { px: number; lines: number } {
  const d = layout.text.find((c) => c.containerName === name);
  if (!d) throw new Error(`layout ${layout.key} has no text container ${name}`);
  return {
    px: innerWidth(d.width, d.paddingLength, d.borderWidth),
    lines: Math.max(1, linesFor(d.height, d.paddingLength, d.borderWidth)),
  };
}
