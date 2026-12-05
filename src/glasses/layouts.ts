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
import { SPLIT_CELL_W } from './raster/card-sprites';
import { innerWidth, LINE_HEIGHT, linesFor } from './utils';

export { SPLIT_CELL_W };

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

/**
 * Width of the dealer / player card rows on TABLE. Up to 6 cards fan at full size (more overlap
 * further), so the DEALER / YOU column sits right next to the cards instead of across a gap.
 */
export const TABLE_ROW_W = 164;
/** Where the DEALER / YOU text column starts (both rows, same x): 8 px after the card rows. */
export const HAND_COL_X = 8 + TABLE_ROW_W + 8;

const HDR_30 = row('hdr', 0, 30, 1, 3);
const IMG_D = image('imgD', 8, 34, TABLE_ROW_W, 56);
const IMG_BOT = image('imgBot', 496, 34, 72, 56);
const DLR = text({ name: 'dlr', x: HAND_COL_X - 4, y: 30, w: 496 - 4 - (HAND_COL_X - 4), h: 62, pad: 4, color: 3 });
const MSG = row('msg', 94, 34, 3, 4);
const PLR = text({ name: 'plr', x: HAND_COL_X - 3, y: 128, w: 568 - (HAND_COL_X - 3), h: 60, pad: 3, color: 4 });
const ACT = text({ name: 'act', x: 8, y: 190, w: 560, h: 66, pad: 4, border: PANEL, color: 4 });
const HINT = overlay(ACT, 1, 'hint', 2);
const BAR = row('bar', 258, 30, 1, 2);
const ACT_SPLIT = text({ name: 'act', x: 8, y: 210, w: 560, h: 76, pad: 4, border: PANEL, color: 4 });
const HINT_SPLIT = overlay(ACT_SPLIT, 1, 'hint', 2);

/** One hand, from the bet to the result without a rebuild (8 text + 3 image). */
export const LAYOUT_TABLE = zPage('table', [
  T(EVT),
  T(HDR_30),
  I(IMG_D),
  T(DLR),
  I(IMG_BOT),
  T(MSG),
  I(image('imgA', 8, 130, TABLE_ROW_W, 56)),
  T(PLR),
  T(ACT),
  T(HINT),
  T(BAR),
]);

/**
 * Split hand cells: two columns 8 px apart inside the panels' 8…568 frame, so each cell's marker
 * starts on the shared text column (x = 13 and 297) and hand 2 mirrors hand 1.
 */
export const SPLIT_A_X = 8;
export const SPLIT_B_X = SPLIT_A_X + SPLIT_CELL_W + 8;

/** Two hands: TABLE's structure, the player row split in two 276×56 hands (7 text + 4 image). */
export const LAYOUT_SPLIT2 = zPage('split2', [
  T(EVT),
  T(HDR_30),
  I(IMG_D),
  T(DLR),
  I(IMG_BOT),
  T(MSG),
  I(image('imgA', SPLIT_A_X, 130, SPLIT_CELL_W, 56)),
  I(image('imgB', SPLIT_B_X, 130, SPLIT_CELL_W, 56)),
  T(ACT),
  T(HINT),
  T(BAR),
]);

/** 3–4 hands: two 276×112 images with 2 cells of 56 px each (5 text + 4 image). */
export const LAYOUT_SPLIT = zPage('split', [
  T(EVT),
  T(HDR_30),
  I(IMG_D),
  T(DLR),
  I(IMG_BOT),
  I(image('imgA', SPLIT_A_X, 94, SPLIT_CELL_W, 112)),
  I(image('imgB', SPLIT_B_X, 94, SPLIT_CELL_W, 112)),
  T(ACT_SPLIT),
  T(HINT_SPLIT),
]);

// ─────────────────────────── TABLE_T / SPLIT_T (text cards) ───────────────────────────

const CARDS_D = text({ name: 'cardsD', x: 9, y: 30, w: HAND_COL_X - 4 - 9 - 2, h: 62, pad: 4, color: 4 });

/** Text-only table (image channel unhealthy). `bar` and `hint` are dropped: 8 text containers max. */
export const LAYOUT_TABLE_TEXT = zPage('table.text', [
  T(EVT),
  T(HDR_30),
  T(CARDS_D),
  T(DLR),
  T(MSG),
  T(text({ name: 'cardsA', x: 10, y: 128, w: HAND_COL_X - 3 - 10 - 2, h: 60, pad: 3, color: 4 })),
  T(PLR),
  T(ACT),
]);

/** Text-only split. */
export const LAYOUT_SPLIT_TEXT = zPage('split.text', [
  T(EVT),
  T(HDR_30),
  T(CARDS_D),
  T(DLR),
  T(text({ name: 'cardsA', x: 9, y: 94, w: 279, h: 112, pad: 4, color: 4 })),
  T(text({ name: 'cardsB', x: 292, y: 94, w: 275, h: 112, pad: 4, color: 4 })),
  T(ACT_SPLIT),
  T(HINT_SPLIT),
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
  LAYOUT_SPLIT2,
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
