// Every screen / phase, both languages, image and text-only layouts: each text container's lines
// fit its measured inner width (pretext) and line count, nothing had to be cut ('...'), every
// glyph exists in the glasses font, menu items fit 32 bytes and the page budget holds.
import { getAdvW } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import { textBox } from '../../../src/glasses/layouts';
import { MENU_ITEM_BYTES, getTextWidth, utf8Bytes } from '../../../src/glasses/utils';
import { compose } from '../../../src/glasses/views';
import type { HudRenderState } from '../../../src/glasses/types';
import { fixtures, type Fixture } from './fixtures';

const all: Fixture[] = [...fixtures('en'), ...fixtures('es')];
const composed: { name: string; state: HudRenderState }[] = all.map((f) => ({ name: f.name, state: compose(f.input) }));

describe('views fit their containers', () => {
  it('builds a fixture for every screen in both languages', () => {
    const screens = new Set(composed.map((c) => c.state.screen));
    expect([...screens].sort()).toEqual(['boot', 'info', 'menu', 'perks', 'table']);
    const layouts = new Set(composed.map((c) => c.state.layout.key));
    expect([...layouts].sort()).toEqual(['boot', 'info', 'menu', 'perks', 'split', 'split.text', 'split2', 'table', 'table.text']);
    const variants = new Set(composed.filter((c) => c.state.screen === 'table').map((c) => c.state.variant));
    expect([...variants].sort()).toEqual(['betting', 'broke', 'dealer', 'insurance', 'player', 'result']);
  });

  it('every line fits the measured width and line count', () => {
    const problems: string[] = [];
    for (const { name, state } of composed) {
      for (const d of state.layout.text) {
        const content = state.textContents[d.containerName];
        expect(content, `${name} ${d.containerName}`).toBeDefined();
        const box = textBox(state.layout, d.containerName);
        const lines = content.split('\n');
        if (lines.length > box.lines) problems.push(`${name} ${d.containerName}: ${lines.length} lines > ${box.lines}`);
        for (const line of lines) {
          const w = getTextWidth(line);
          if (w > box.px) problems.push(`${name} ${d.containerName}: ${w}px > ${box.px}px "${line}"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('nothing had to be truncated (pxTruncate / byte cuts end a line with ...)', () => {
    const cut = composed.flatMap(({ name, state }) =>
      Object.entries(state.textContents)
        .filter(([, v]) => v.split('\n').some((line) => line.endsWith('...')))
        .map(([k, v]) => `${name} ${k}: ${v}`),
    );
    expect(cut).toEqual([]);
  });

  it('every composed glyph exists in the glasses font', () => {
    const bad = new Set<string>();
    for (const { name, state } of composed) {
      for (const [k, v] of Object.entries(state.textContents)) {
        for (const ch of v) {
          if (ch === '\n') continue;
          if (!(getAdvW(ch.codePointAt(0)!) > 0)) bad.add(`${name} ${k} U+${ch.codePointAt(0)!.toString(16)}`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  });

  it('contextual menu items fit 32 bytes and every page carries the same menu per language', () => {
    for (const { name, state } of composed) {
      expect(state.menu?.length, name).toBe(4);
      for (const item of state.menu ?? []) expect(utf8Bytes(item.itemName), `${name} ${item.itemName}`).toBeLessThanOrEqual(MENU_ITEM_BYTES);
    }
    for (const lang of ['en', 'es']) {
      const menus = new Set(composed.filter((c) => c.name.startsWith(`${lang}:`)).map((c) => JSON.stringify(c.state.menu)));
      expect(menus.size).toBe(1);
    }
  });

  it('images only target containers of the layout and text-only layouts send none', () => {
    for (const { name, state } of composed) {
      const names = new Set(state.layout.image.map((d) => d.containerName));
      for (const key of Object.keys(state.images)) expect(names.has(key), `${name} ${key}`).toBe(true);
      if (state.layout.image.length === 0) expect(Object.keys(state.images), name).toEqual([]);
      for (const key of Object.keys(state.textContents)) {
        expect(state.layout.text.some((d) => d.containerName === key), `${name} ${key}`).toBe(true);
      }
    }
  });
});
