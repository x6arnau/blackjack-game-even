// Page budget for every layout (SDK page rules): container counts, one capture container,
// z-order, canvas bounds, image sizes, border/padding ranges, no image over text, text over text
// only as a panel overlay, the shared left text edge, the two-column table and split geometry, name
// lengths, line capacity of each text box, and the SDK's own validator on a filled page.
import {
  ImageContainerProperty,
  MenuContainerProperty,
  TextContainerProperty,
  validateEvenHubPageContainer,
} from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import {
  ALL_LAYOUTS,
  BORDER_RADIUS,
  CASCADE_H,
  CASCADE_W,
  CASCADE_Y,
  COL_R,
  COL_X,
  DEALER_TEXT_X,
  DEALER_X,
  HUD_H,
  HUD_W,
  ID,
  LAYOUT_BOOT,
  LAYOUT_INFO,
  LAYOUT_MENU,
  LAYOUT_PERKS,
  LAYOUT_SPLIT,
  LAYOUT_SPLIT_TEXT,
  LAYOUT_TABLE,
  LAYOUT_TABLE_TEXT,
  PLAYER_TEXT_X,
  PLAYER_X,
  SPLIT_A_X,
  SPLIT_B_X,
  SPLIT_W,
  textBox,
} from '../../../src/glasses/layouts';
import { CASCADE_H as SPRITE_CASCADE_H, CASCADE_W as SPRITE_CASCADE_W, SPLIT_W as SPRITE_SPLIT_W } from '../../../src/glasses/raster/card-sprites';
import { menuItems } from '../../../src/glasses/menu';
import { toSdkPage } from '../../../src/glasses/page';
import type { HudRenderState, ImageDescriptor, LayoutDescriptor, TextDescriptor } from '../../../src/glasses/types';
import { fitLines, linesFor } from '../../../src/glasses/utils';

type Box = { xPosition: number; yPosition: number; width: number; height: number };

function overlaps(a: Box, b: Box): boolean {
  return (
    a.xPosition < b.xPosition + b.width &&
    b.xPosition < a.xPosition + a.width &&
    a.yPosition < b.yPosition + b.height &&
    b.yPosition < a.yPosition + a.height
  );
}

/** Minimum lines each named text container must hold (27 px lines). */
const MIN_LINES: Record<string, number> = {
  dlr: 2,
  plr: 3,
  act: 2,
  cardsD: 2,
  cardsA: 2,
  cardsB: 2,
  hdr: 1,
  msg: 1,
  bar: 2,
  foot: 1,
  desc: 1,
  hint: 1,
  body: 2,
};

/** Inner text box of a container (inside border + padding). */
function inner(t: TextDescriptor): Box {
  const inset = t.borderWidth + t.paddingLength;
  return { xPosition: t.xPosition + inset, yPosition: t.yPosition + inset, width: t.width - 2 * inset, height: t.height - 2 * inset };
}

function inside(a: Box, b: Box): boolean {
  return a.xPosition >= b.xPosition && a.yPosition >= b.yPosition && a.xPosition + a.width <= b.xPosition + b.width && a.yPosition + a.height <= b.yPosition + b.height;
}

/**
 * Unclamped line capacity of a text container. textBox() clamps to ≥ 1 (renderers always get a
 * usable line budget), so it can't catch a box under 27 px; the budget checks use this instead.
 */
function exactLines(layout: LayoutDescriptor, name: string): number {
  const d = layout.text.find((c) => c.containerName === name);
  if (!d) throw new Error(`layout ${layout.key} has no text container ${name}`);
  return linesFor(d.height, d.paddingLength, d.borderWidth);
}

function filledState(layout: LayoutDescriptor): HudRenderState {
  const textContents: Record<string, string> = {};
  for (const d of layout.text) {
    if (d.containerName === 'evt') {
      textContents.evt = ' ';
      continue;
    }
    const box = textBox(layout, d.containerName);
    const lines = Array.from({ length: box.lines }, (_, i) => `LINE ${i + 1} ♠♥♣◆ ${'X'.repeat(80)}`);
    textContents[d.containerName] = fitLines(lines, box.px, box.lines);
  }
  const images: Record<string, number[]> = {};
  for (const d of layout.image) images[d.containerName] = [137, 80, 78, 71];
  return { screen: layout.key, layout, textContents, images, menu: menuItems(['Stats', 'Help', 'Rules', 'Menu']) };
}

describe('layout registry', () => {
  it('exports every layout once, with unique keys', () => {
    expect(ALL_LAYOUTS).toEqual([
      LAYOUT_BOOT, LAYOUT_MENU, LAYOUT_TABLE, LAYOUT_SPLIT, LAYOUT_TABLE_TEXT, LAYOUT_SPLIT_TEXT, LAYOUT_INFO, LAYOUT_PERKS,
    ]);
    const keys = ALL_LAYOUTS.map((l) => l.key);
    expect(keys).toEqual(['boot', 'menu', 'table', 'split', 'table.text', 'split.text', 'info', 'perks']);
  });

  it('container ids are fixed app-wide and unique', () => {
    const ids = Object.values(ID);
    expect(new Set(ids).size).toBe(ids.length);
    for (const layout of ALL_LAYOUTS) {
      for (const c of [...layout.text, ...layout.image]) {
        expect(c.containerID, `${layout.key}.${c.containerName}`).toBe(ID[c.containerName as keyof typeof ID]);
      }
    }
  });

  it('TABLE has 8 text + 3 image; SPLIT (2–4 hands) 5 + 3; text variants have no images', () => {
    const names = (l: LayoutDescriptor) => l.text.map((t) => t.containerName);
    const images = (l: LayoutDescriptor) => l.image.map((i) => i.containerName);
    expect([LAYOUT_TABLE.text.length, LAYOUT_TABLE.image.length]).toEqual([8, 3]);
    expect([LAYOUT_SPLIT.text.length, LAYOUT_SPLIT.image.length]).toEqual([5, 3]);
    expect(names(LAYOUT_SPLIT)).toEqual(['evt', 'hdr', 'msg', 'act', 'hint']);
    expect(images(LAYOUT_SPLIT)).toEqual(['imgD', 'imgA', 'imgB']);
    expect(images(LAYOUT_TABLE)).toEqual(['imgD', 'imgBot', 'imgA']);
    expect(LAYOUT_TABLE_TEXT.image).toHaveLength(0);
    expect(LAYOUT_SPLIT_TEXT.image).toHaveLength(0);
    expect(names(LAYOUT_TABLE_TEXT)).not.toContain('bar');
    expect(names(LAYOUT_SPLIT_TEXT)).toEqual(['evt', 'hdr', 'cardsD', 'cardsA', 'cardsB', 'msg', 'act', 'hint']);
  });

  it('TABLE: two columns, dealer cascade + DEALER text + DEALTRON | player cascade + YOU text + streak / level', () => {
    const img = (name: string) => LAYOUT_TABLE.image.find((i) => i.containerName === name)!;
    const txt = (name: string) => LAYOUT_TABLE.text.find((t) => t.containerName === name)!;
    // The layout's cascade size is the sprite's: an image container must match its PNG.
    expect([CASCADE_W, CASCADE_H, SPLIT_W]).toEqual([SPRITE_CASCADE_W, SPRITE_CASCADE_H, SPRITE_SPLIT_W]);
    expect(img('imgD')).toMatchObject({ xPosition: DEALER_X, yPosition: CASCADE_Y, width: CASCADE_W, height: CASCADE_H });
    expect(img('imgA')).toMatchObject({ xPosition: PLAYER_X, yPosition: CASCADE_Y, width: CASCADE_W, height: CASCADE_H });
    expect([DEALER_X, CASCADE_Y, PLAYER_X]).toEqual([8, 34, 276]);
    // Each column's text sits right of its cascade; the dealer column ends before the player cascade.
    expect(txt('dlr').xPosition).toBe(DEALER_TEXT_X);
    expect(DEALER_TEXT_X).toBeGreaterThanOrEqual(DEALER_X + CASCADE_W);
    expect(txt('dlr').xPosition + txt('dlr').width).toBeLessThanOrEqual(PLAYER_X);
    expect(txt('plr').xPosition).toBe(PLAYER_TEXT_X);
    expect(PLAYER_TEXT_X).toBeGreaterThanOrEqual(PLAYER_X + CASCADE_W);
    // DEALTRON under the dealer text, the streak / level block under the player text.
    expect(img('imgBot').xPosition).toBeGreaterThanOrEqual(DEALER_TEXT_X);
    expect(img('imgBot').yPosition).toBeGreaterThanOrEqual(txt('dlr').yPosition + txt('dlr').height);
    expect(img('imgBot').xPosition + img('imgBot').width).toBeLessThanOrEqual(PLAYER_X);
    expect(inner(txt('bar')).xPosition).toBe(inner(txt('plr')).xPosition);
    expect(txt('bar').yPosition).toBeGreaterThanOrEqual(txt('plr').yPosition + txt('plr').height);
    // Message and action panel run full width under both cascades.
    for (const name of ['msg', 'act']) expect(txt(name).yPosition, name).toBeGreaterThanOrEqual(CASCADE_Y + CASCADE_H);
    expect(txt('msg').yPosition).toBe(182);
    expect(txt('act').yPosition).toBe(216);
    // The text-only table keeps the same columns (cards listed where the cascades were).
    const t = (name: string) => LAYOUT_TABLE_TEXT.text.find((d) => d.containerName === name)!;
    expect(t('cardsD').xPosition).toBe(DEALER_X);
    expect(t('cardsA').xPosition).toBe(PLAYER_X);
    expect([t('dlr').xPosition, t('plr').xPosition]).toEqual([DEALER_TEXT_X, PLAYER_TEXT_X]);
  });

  it('SPLIT: the dealer cascade, then hands 1–2 (imgA) and 3–4 (imgB) side by side, inside the 8…568 frame', () => {
    const img = (name: string) => LAYOUT_SPLIT.image.find((i) => i.containerName === name)!;
    expect(img('imgD')).toMatchObject({ xPosition: DEALER_X, yPosition: CASCADE_Y, width: CASCADE_W, height: CASCADE_H });
    expect(img('imgA')).toMatchObject({ xPosition: SPLIT_A_X, yPosition: CASCADE_Y, width: SPLIT_W, height: CASCADE_H });
    expect(img('imgB')).toMatchObject({ xPosition: SPLIT_B_X, yPosition: CASCADE_Y, width: SPLIT_W, height: CASCADE_H });
    expect([SPLIT_A_X, SPLIT_B_X, SPLIT_W]).toEqual([112, 342, 226]);
    for (const layout of [LAYOUT_TABLE, LAYOUT_SPLIT]) {
      for (const i of layout.image) {
        expect(i.xPosition, `${layout.key}.${i.containerName}`).toBeGreaterThanOrEqual(8);
        expect(i.xPosition + i.width, `${layout.key}.${i.containerName}`).toBeLessThanOrEqual(568);
      }
    }
    // The text-only split puts its columns where the images were.
    const t = (name: string) => LAYOUT_SPLIT_TEXT.text.find((d) => d.containerName === name)!;
    expect([t('cardsD').xPosition, t('cardsA').xPosition, t('cardsB').xPosition]).toEqual([DEALER_X, SPLIT_A_X, SPLIT_B_X]);
    expect([t('cardsA').width, t('cardsB').width]).toEqual([SPLIT_W, SPLIT_W]);
    // Every split page keeps the message line and the dim hint line.
    for (const layout of [LAYOUT_SPLIT, LAYOUT_SPLIT_TEXT]) {
      expect(layout.text.map((d) => d.containerName), layout.key).toEqual(expect.arrayContaining(['msg', 'hint']));
    }
  });

  it('every table, split and menu page puts a dim hint overlay on its bordered panel', () => {
    for (const layout of [LAYOUT_TABLE, LAYOUT_SPLIT, LAYOUT_SPLIT_TEXT, LAYOUT_MENU]) {
      const hint = layout.text.find((t) => t.containerName === 'hint')!;
      expect(hint, layout.key).toBeDefined();
      expect(hint.textColor, layout.key).toBe(2);
      const panel = layout.text.find((t) => t.containerName === (layout === LAYOUT_MENU ? 'body' : 'act'))!;
      expect(panel.textColor, layout.key).toBe(4);
      expect(inside(hint, inner(panel)), layout.key).toBe(true);
      // The overlay sits exactly on a panel line, below line 1.
      expect((hint.yPosition - inner(panel).yPosition) % 27, layout.key).toBe(0);
      expect(hint.yPosition, layout.key).toBeGreaterThan(inner(panel).yPosition);
    }
    // MENU: the status overlay (3) on line 2, the rules (2) on line 3.
    const desc = LAYOUT_MENU.text.find((t) => t.containerName === 'desc')!;
    expect(desc.textColor).toBe(3);
  });

  it('textBox reports inner width and lines; throws on an unknown container', () => {
    expect(textBox(LAYOUT_TABLE, 'act')).toEqual({ px: 550, lines: 2 });
    expect(textBox(LAYOUT_INFO, 'body').lines).toBe(7);
    expect(() => textBox(LAYOUT_TABLE, 'body')).toThrow(/no text container body/);
  });
});

describe('page budget', () => {
  for (const layout of ALL_LAYOUTS) {
    describe(layout.key, () => {
      const texts: TextDescriptor[] = layout.text;
      const images: ImageDescriptor[] = layout.image;
      const all = [...texts, ...layout.list, ...images];

      it('≤ 4 image and ≤ 8 text/list containers', () => {
        expect(images.length).toBeLessThanOrEqual(4);
        expect(texts.length + layout.list.length).toBeLessThanOrEqual(8);
      });

      it('exactly one capture container: evt, full screen, at the back', () => {
        const capture = [...texts, ...layout.list].filter((c) => c.isEventCapture === 1);
        expect(capture).toHaveLength(1);
        expect(capture[0].containerName).toBe('evt');
        expect(capture[0]).toMatchObject({ xPosition: 0, yPosition: 0, width: HUD_W, height: HUD_H, zOrderIndex: 1 });
      });

      it('zOrderIndex on every container, unique', () => {
        const z = all.map((c) => c.zOrderIndex);
        expect(z.every((v) => v !== undefined)).toBe(true);
        expect(new Set(z).size).toBe(all.length);
      });

      it('unique names (≤ 16 chars) and everything inside 576×288', () => {
        expect(new Set(all.map((c) => c.containerName)).size).toBe(all.length);
        for (const c of all) {
          expect(c.containerName.length, c.containerName).toBeLessThanOrEqual(16);
          expect(c.xPosition).toBeGreaterThanOrEqual(0);
          expect(c.yPosition).toBeGreaterThanOrEqual(0);
          expect(c.xPosition + c.width, c.containerName).toBeLessThanOrEqual(HUD_W);
          expect(c.yPosition + c.height, c.containerName).toBeLessThanOrEqual(HUD_H);
        }
      });

      it('image sizes within 20–288 × 20–144', () => {
        for (const i of images) {
          expect(i.width, i.containerName).toBeGreaterThanOrEqual(20);
          expect(i.width, i.containerName).toBeLessThanOrEqual(288);
          expect(i.height, i.containerName).toBeGreaterThanOrEqual(20);
          expect(i.height, i.containerName).toBeLessThanOrEqual(144);
        }
      });

      it('border radius ≤ 10, padding ≤ 32, border width ≤ 5, border colour ≤ 15, text colour 0–4', () => {
        for (const t of texts) {
          expect(t.borderRadius, t.containerName).toBeLessThanOrEqual(10);
          expect(t.paddingLength, t.containerName).toBeLessThanOrEqual(32);
          expect(t.paddingLength).toBeGreaterThanOrEqual(0);
          expect(t.borderWidth, t.containerName).toBeLessThanOrEqual(5);
          expect(t.borderWidth).toBeGreaterThanOrEqual(0);
          expect(t.borderColor).toBeLessThanOrEqual(15);
          if (t.borderWidth > 0) expect(t.borderRadius).toBe(BORDER_RADIUS);
          if (t.textColor !== undefined) expect([0, 1, 2, 3, 4]).toContain(t.textColor);
        }
      });

      it('no image overlaps a text container (except evt)', () => {
        for (const i of images) {
          for (const t of texts) {
            if (t.containerName === 'evt') continue;
            expect(overlaps(i, t), `${i.containerName} overlaps ${t.containerName}`).toBe(false);
          }
        }
        // Images never overlap each other either.
        for (const a of images) {
          for (const b of images) {
            if (a !== b) expect(overlaps(a, b), `${a.containerName} overlaps ${b.containerName}`).toBe(false);
          }
        }
      });

      it('text overlaps text only as a borderless overlay inside a bordered panel (overlays never overlap)', () => {
        const boxes = texts.filter((t) => t.containerName !== 'evt');
        for (const a of boxes) {
          for (const b of boxes) {
            if (a === b || !overlaps(a, b)) continue;
            const [overlay, panel] = a.borderWidth === 0 ? [a, b] : [b, a];
            const ok = overlay.borderWidth === 0 && panel.borderWidth > 0 && inside(overlay, inner(panel));
            expect(ok, `${a.containerName} overlaps ${b.containerName}`).toBe(true);
            expect(panel.zOrderIndex!, `${overlay.containerName} above ${panel.containerName}`).toBeLessThan(overlay.zOrderIndex!);
          }
        }
      });

      it('full-width rows start their text at COL_X and end it at COL_R (same left edge everywhere)', () => {
        // (The streak / level `bar` is a column block under the player text now, not a full-width row.)
        for (const t of texts) {
          if (!['hdr', 'msg', 'act', 'hint', 'foot', 'body'].includes(t.containerName)) continue;
          const box = inner(t);
          expect(box.xPosition, `${layout.key}.${t.containerName}`).toBe(COL_X);
          if (layout === LAYOUT_PERKS && t.containerName === 'body') continue; // the list column
          expect(box.xPosition + box.width, `${layout.key}.${t.containerName}`).toBe(COL_R);
        }
      });

      it('line capacity: 3 lines for plr, 2 for dlr/act/bar/cards*, 1 for hdr/msg/foot', () => {
        for (const t of texts) {
          if (t.containerName === 'evt') continue;
          const min = MIN_LINES[t.containerName];
          expect(min, `no line rule for ${t.containerName}`).toBeDefined();
          expect(exactLines(layout, t.containerName), t.containerName).toBeGreaterThanOrEqual(min);
        }
      });

      it('a filled page is SDK class instances and passes the SDK validator', () => {
        const page = toSdkPage(filledState(layout));
        (page.textObject ?? []).forEach((t) => expect(t).toBeInstanceOf(TextContainerProperty));
        (page.imageObject ?? []).forEach((i) => expect(i).toBeInstanceOf(ImageContainerProperty));
        expect(page.menuObject).toBeInstanceOf(MenuContainerProperty);
        expect(page.containerTotalNum).toBe(all.length);
        expect(validateEvenHubPageContainer(page)).toEqual({ valid: true });
      });
    });
  }

  it('exact line counts of the key boxes', () => {
    expect(textBox(LAYOUT_BOOT, 'body').lines).toBe(9);
    expect(textBox(LAYOUT_MENU, 'body').lines).toBe(3);
    expect(textBox(LAYOUT_TABLE, 'dlr').lines).toBe(2);
    expect(textBox(LAYOUT_TABLE, 'plr').lines).toBe(3);
    expect(textBox(LAYOUT_TABLE, 'bar')).toEqual({ px: 180, lines: 2 });
    expect(textBox(LAYOUT_TABLE_TEXT, 'plr').lines).toBe(3);
    expect(textBox(LAYOUT_SPLIT, 'act').lines).toBe(2);
    // Text-only columns: one card per line, five lines (a 5-card hand without wrapping).
    expect(textBox(LAYOUT_TABLE_TEXT, 'cardsD').lines).toBe(5);
    expect(textBox(LAYOUT_TABLE_TEXT, 'cardsA').lines).toBe(5);
    expect(textBox(LAYOUT_SPLIT_TEXT, 'cardsD').lines).toBe(5);
    expect(textBox(LAYOUT_SPLIT_TEXT, 'cardsA').lines).toBe(5);
    expect(textBox(LAYOUT_SPLIT_TEXT, 'cardsB').lines).toBe(5);
    expect(textBox(LAYOUT_PERKS, 'desc').lines).toBe(3);
  });

  it('exact (unclamped) line counts of the 1-line boxes', () => {
    for (const layout of ALL_LAYOUTS) {
      for (const name of ['hdr', 'msg', 'foot', 'hint']) {
        if (!layout.text.some((t) => t.containerName === name)) continue;
        expect(exactLines(layout, name), `${layout.key}.${name}`).toBe(1);
      }
    }
    // The streak / level block holds exactly its 2 lines.
    expect(exactLines(LAYOUT_TABLE, 'bar')).toBe(2);
  });

  it('the capacity check sees boxes under 27 px that textBox() clamps to 1 line', () => {
    // Regression: a bar shrunk to h 28 / pad 1 has 26 px inside — not even one full line.
    const shrunk: LayoutDescriptor = {
      ...LAYOUT_TABLE,
      text: LAYOUT_TABLE.text.map((t) => (t.containerName === 'bar' ? { ...t, height: 28, paddingLength: 1 } : t)),
    };
    expect(textBox(shrunk, 'bar').lines).toBe(1);
    expect(exactLines(shrunk, 'bar')).toBe(0);
    expect(exactLines(shrunk, 'bar')).toBeLessThan(MIN_LINES.bar);
  });
});
