// HUD design rules (art-direction review): the action bar's brightness hierarchy (line 1 = the tap
// target in [ ], dim hint overlay), the shared tab strip, the bet stepper and broke screen, the
// dealer turn, the streak / level block, level / perk banners, signed results, the boot column, the
// perks panel and the split columns (drawn hand headers).
import { describe, expect, it } from 'vitest';
import { PERK_IDS } from '../../../src/domain/progression';
import type { GameState } from '../../../src/domain/game';
import { perkText, t, type Lang } from '../../../src/i18n';
import { COL_X, LAYOUT_BOOT, textBox } from '../../../src/glasses/layouts';
import { BAR_GAUGE_CELLS as GAUGE_CELLS } from '../../../src/glasses/views/status-bar';
import {
  CASCADE_H,
  HEADER_H,
  LABEL_ACTIVE,
  LABEL_IDLE,
  LABEL_LIVE,
  LABEL_LOST,
  labelLevel,
  renderSplitColumns,
  SPLIT_COL_W,
  SPLIT_LABEL_BOX,
  SPLIT_MARK_X,
  type SplitCellArt,
  type SpriteCard,
} from '../../../src/glasses/raster/card-sprites';
import type { GreyRaster } from '../../../src/glasses/raster/grey-raster';
import { botPng, splitColumnsPng } from '../../../src/glasses/sprites';
import { getTextWidth } from '../../../src/glasses/utils';
import { compose, defaultViewUi, TAB_IDS, tabStrip, type TabId, type ViewInput, type ViewUi } from '../../../src/glasses/views';
import { bootChunks, LEADER_PX } from '../../../src/glasses/views/boot';
import { statusBar } from '../../../src/glasses/views/status-bar';
import { SPLIT_DIM_IDLE, SPLIT_DIM_LOST, splitGroup } from '../../../src/glasses/views/table';
import type { HudRenderState } from '../../../src/glasses/types';
import { DEAL, DOUBLE, SPLIT, STAND } from '../domain/helpers';
import { fixtures, gameAfter } from './fixtures';

const LANGS: Lang[] = ['en', 'es'];
const all = LANGS.flatMap((lang) => fixtures(lang).map((f) => ({ name: f.name, lang, state: compose(f.input) })));
const tables = all.filter((c) => c.state.screen === 'table');

function view(game: GameState, ui: Partial<ViewUi>, lang: Lang = 'en', textOnly = false): ViewInput {
  return { game, lang, scanlines: true, textOnly, ui: { ...defaultViewUi(), screen: 'table', ...ui } };
}

const line = (s: HudRenderState, name: string, i = 0) => s.textContents[name].split('\n')[i];

describe('action bar hierarchy', () => {
  it('act line 1 always shows in [ ] what a tap does, on every table screen and layout', () => {
    const bad = tables.filter((c) => !/\[ .+ \]/.test(line(c.state, 'act'))).map((c) => `${c.name}: ${line(c.state, 'act')}`);
    expect(bad).toEqual([]);
  });

  it('with a hint overlay, act holds only line 1 and the hint is never empty', () => {
    for (const c of all) {
      if (!c.state.layout.text.some((d) => d.containerName === 'hint')) continue;
      if (c.state.screen === 'table') expect(c.state.textContents.act.split('\n'), c.name).toHaveLength(1);
      expect(c.state.textContents.hint.trim(), c.name).not.toBe('');
    }
  });

  it('dealer turn: [ SKIP ] + what happens, tap / 2×tap hints (EN and ES)', () => {
    const dealer = gameAfter('10S 6H 8D 10C 5S', [DEAL, STAND]);
    const en = compose(view(dealer, { pacingShown: 2 }));
    expect(line(en, 'act')).toBe('[ SKIP ]   DEALER DRAWING…');
    expect(line(en, 'hint')).toBe('TAP SKIP · 2×TAP MENU');
    const es = compose(view(dealer, { pacingShown: 2 }, 'es'));
    expect(line(es, 'act')).toBe('[ SALTAR ]   EL CRUPIER ROBA…');
    expect(line(es, 'hint')).toBe('TOCA SALTAR · 2×TOCA MENÚ');
  });
});

describe('tab strip', () => {
  const screens: Record<TabId, (lang: Lang) => HudRenderState> = {
    table: (lang) => compose(view(gameAfter('10S 9H 10D 8C', []), {}, lang)),
    stats: (lang) => compose({ ...view(gameAfter('10S 9H 10D 8C', []), { screen: 'info', infoKind: 'stats' }, lang) }),
    perks: (lang) => compose({ ...view(gameAfter('10S 9H 10D 8C', []), { screen: 'perks' }, lang) }),
    help: (lang) => compose({ ...view(gameAfter('10S 9H 10D 8C', []), { screen: 'info', infoKind: 'help' }, lang) }),
    rules: (lang) => compose({ ...view(gameAfter('10S 9H 10D 8C', []), { screen: 'info', infoKind: 'rules' }, lang) }),
  };

  it('TABLE, STATS, PERKS, HELP and RULES show the same strip with their own tab selected', () => {
    for (const lang of LANGS) {
      for (const id of TAB_IDS) {
        const hdr = screens[id](lang).textContents.hdr;
        expect(hdr.startsWith(tabStrip(lang, id)), `${lang}:${id} "${hdr}"`).toBe(true);
        expect(hdr).toContain(`[${t(lang, `tab.${id}` as never)}]`);
        expect(hdr.startsWith(' '), `${lang}:${id}`).toBe(false);
      }
    }
  });

  it('labels do not move when the selection changes (≤ 4 px: the font has only 5-px spaces; was 14)', () => {
    for (const lang of LANGS) {
      const labels = TAB_IDS.map((id) => t(lang, `tab.${id}` as never));
      const starts = TAB_IDS.map((sel) => {
        const strip = tabStrip(lang, sel);
        let from = 0;
        return labels.map((label) => {
          const at = strip.indexOf(label, from);
          from = at + label.length;
          return getTextWidth(strip.slice(0, at));
        });
      });
      for (let i = 1; i < labels.length; i++) {
        const xs = starts.map((s) => s[i]);
        expect(Math.max(...xs) - Math.min(...xs), `${lang}:${labels[i]} ${xs.join(',')}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('the table header ends with the caps (CHAPAS in Spanish), info pages with the page', () => {
    expect(screens.table('en').textContents.hdr).toMatch(/┃ CAPS 1,000$/);
    expect(screens.table('es').textContents.hdr).toMatch(/┃ CHAPAS 1\.000$/);
    expect(screens.stats('en').textContents.hdr).toMatch(/┃ PAGE 1\/\d$/);
    expect(screens.perks('en').textContents.hdr).toMatch(/┃ UNLOCKED 0\/12$/);
    expect(screens.perks('es').textContents.hdr).toMatch(/┃ LOGRADOS 0\/12$/);
  });
});

describe('bet stepper and broke', () => {
  it('the stepper uses the swipe arrows ▼ bet ▲ between its title and the limits; act line 1 is only the tap target + swipe', () => {
    const s = compose(view(gameAfter('10S 9H 10D 8C', [], { bet: 30 }), {}));
    expect(s.textContents.plr).toBe('BET\n▼  30  ▲\nMIN 10 · MAX 500');
    expect(s.textContents.act).toBe('[ DEAL 30 ]   ▲▼ BET');
    const es = compose(view(gameAfter('10S 9H 10D 8C', [], { bet: 30 }), {}, 'es'));
    expect(es.textContents.plr).toBe('APUESTA\n▼  30  ▲\nMÍN 10 · MÁX 500');
    expect(es.textContents.act).toBe('[ REPARTIR 30 ]   ▲▼ APUESTA');
    for (const c of tables) expect(line(c.state, 'act'), c.name).not.toMatch(/MIN|MÍN/);
  });

  it('broke: no stepper, a single quip (the message), gesture hints and a smug DEALTRON', () => {
    const broke = { ...gameAfter('10S 10H 7D 8C', [DEAL, STAND], { bet: 50, caps: 50 }), round: null };
    for (const lang of LANGS) {
      const s = compose(view(broke, {}, lang));
      expect(s.variant).toBe('broke');
      expect(s.textContents.plr).toBe(`${t(lang, 'plr.betTitle')}\n──`);
      expect(line(s, 'hint')).toBe(t(lang, 'hint.broke'));
      expect(s.images.imgBot).toEqual(botPng('smug', true));
    }
    expect(t('en', 'hint.broke')).toBe('TAP SCAVENGE · 2×TAP MENU');
  });
});

describe('status bar', () => {
  it("two lines under the player text: 'STREAK ▃▅ ×3' / 'LVL n gauge'; no caps (they are in the header), never ▁", () => {
    const base = gameAfter('10S 9H 10D 8C', []);
    const bar = (streak: number, lang: Lang = 'en') =>
      compose(view({ ...base, stats: { ...base.stats, currentStreak: streak } }, {}, lang)).textContents.bar;
    expect(bar(3)).toBe('STREAK ▃▅ ×3\nLVL 1 ▒▒▒▒▒');
    expect(bar(0)).toBe('STREAK ×0\nLVL 1 ▒▒▒▒▒');
    expect(bar(3, 'es')).toBe('RACHA ▃▅ ×3\nNV 1 ▒▒▒▒▒');
    for (const c of tables) {
      const text = c.state.textContents.bar;
      if (!text) continue;
      expect(text, c.name).not.toContain('▁');
      expect(text, c.name).not.toMatch(/CAPS|CHAPAS/);
      const [streak, level] = text.split('\n');
      expect(streak, c.name).toMatch(c.lang === 'en' ? /^STREAK / : /^RACHA /);
      expect(level, c.name).toMatch(c.lang === 'en' ? /^LVL \d+/ : /^NV \d+/);
    }
  });
});

describe('status bar gauge and XP', () => {
  it('the level gauge has a fixed length (never shrinks; dropped only when it does not fit) and the XP gain ends the row', () => {
    let checked = 0;
    let withGauge = 0;
    let withXp = 0;
    for (const c of tables) {
      const text = c.state.textContents.bar;
      if (!text) continue;
      const lines = text.split('\n');
      expect(lines, c.name).toHaveLength(2);
      const level = lines[1];
      const label = /^(LVL|NV) \d+/.exec(level)![0];
      const px = textBox(c.state.layout, 'bar').px;
      const m = /(█|▒)+/.exec(level);
      if (m) {
        expect(Array.from(m[0]), c.name).toHaveLength(GAUGE_CELLS);
        expect(level.startsWith(`${label} ${m[0]}`), c.name).toBe(true);
        withGauge++;
      } else {
        // No room for the full gauge (with the XP gain, if any; █ and ▒ are the same width): it is
        // dropped, never shortened.
        const xp = /  (\+\d+ XP)$/.exec(level)?.[1];
        const wanted = `${label} ${'▒'.repeat(GAUGE_CELLS)}${xp ? `  ${xp}` : ''}`;
        expect(getTextWidth(wanted), c.name).toBeGreaterThan(px);
      }
      // The XP gain rides on the streak line, or replaces the gauge when that line is full.
      if (/XP$/.test(level)) {
        expect(level, c.name).toMatch(/^(LVL|NV) \d+  \+\d+ XP$/);
        withXp++;
      } else if (/XP$/.test(text.split('\n')[0])) {
        expect(text.split('\n')[0], c.name).toMatch(/^(STREAK|RACHA) .*×\d+  \+\d+ XP$/);
        withXp++;
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
    expect(withGauge).toBeGreaterThan(10);
    expect(withXp).toBeGreaterThan(0);
  });

  it("the XP gain follows the streak when it fits, else it replaces the gauge ('LVL n  +45 XP')", () => {
    const game = gameAfter('10S 9H 10D 8C', []);
    expect(statusBar(game, 'en', 180, 45)).toBe('STREAK ×0  +45 XP\nLVL 1 ▒▒▒▒▒');
    expect(statusBar(game, 'es', 180, 45)).toBe('RACHA ×0  +45 XP\nNV 1 ▒▒▒▒▒');
    expect(statusBar(game, 'en', 150, 45)).toBe('STREAK ×0\nLVL 1  +45 XP');
    expect(statusBar(game, 'en', 180)).toBe('STREAK ×0\nLVL 1 ▒▒▒▒▒');
  });

  it('two- and three-digit levels keep the gauge in the 180-px column', () => {
    for (const label of ['LVL 88 █████', 'LVL 188 █████', 'NV 188 █████']) expect(getTextWidth(label)).toBeLessThanOrEqual(180);
  });
});

describe('brightness hierarchy', () => {
  it('player turn: message and tap target bright, the hand box at 3; settled: the outcome bright, the quip at 3', () => {
    const turn = compose(view(gameAfter('10S 9H 7D 8C', [DEAL]), {}));
    expect(turn.textColors?.msg).toBe(4);
    expect(turn.textColors?.plr).toBe(3);
    const win = gameAfter('10S 9H 10D 8C', [DEAL, STAND]);
    const done = compose(view(win, { banner: { quip: win.lastQuip } }));
    expect(done.variant).toBe('result');
    expect(done.textColors?.plr).toBe(4);
    expect(done.textColors?.msg).toBe(3);
    // Banners stay bright.
    const level = compose(view(win, { resultFocus: true, banner: { levelUp: 5 } }));
    expect(level.textColors?.msg).toBe(4);
    // Betting: the stepper is what a swipe changes.
    expect(compose(view(gameAfter('10S 9H 10D 8C', []), {})).textColors?.plr).toBe(4);
  });

  it('a settled blackjack says BLACKJACK once: YOU · 21 over the payout', () => {
    const bj = compose(view(gameAfter('AS 9H KD 7C', [DEAL], { bet: 10 }), {}));
    expect(bj.textContents.plr).toBe('YOU · 21\nBLACKJACK 3:2 +15');
  });

  it('insurance line 1 holds exactly two targets; the payout is on the message line', () => {
    const ins = gameAfter('KS AH QD 9C', [DEAL], { bet: 10 });
    for (const lang of LANGS) {
      const s = compose(view(ins, {}, lang));
      expect(line(s, 'act')).not.toContain('·');
      expect(line(s, 'act')).not.toContain('2:1');
      expect(line(s, 'msg')).toContain('2:1');
    }
    expect(line(compose(view(ins, {})), 'act')).toBe('[ NO ]   INSURE 5');
    expect(line(compose(view(ins, {}, 'es')), 'act')).toBe('[ NO ]   ASEGURAR 5');
  });
});

describe('banners and results', () => {
  it('a perk takes the message line (★ PERK UNLOCKED · NAME ★); act line 1 keeps [ DEAL n ]', () => {
    for (const c of tables.filter((x) => /:levelup:perk:/.test(x.name) && !x.name.endsWith(':text'))) {
      const id = c.name.split(':').pop()!;
      expect(line(c.state, 'msg'), c.name).toBe(`> ${t(c.lang, 'msg.perk', { name: perkText(c.lang, id as never, 'name') })}`);
      expect(line(c.state, 'act'), c.name).toMatch(/^\[ (DEAL|REPARTIR) 500 \]/);
      expect(line(c.state, 'hint'), c.name).toContain(t(c.lang, 'hint.level', { n: '88' }));
    }
    expect(t('en', 'msg.perk', { name: 'PACK MULE' })).toBe('★ PERK UNLOCKED · PACK MULE ★');
    expect(t('es', 'msg.perk', { name: 'MULA DE CARGA' })).toBe('★ PERK DESBLOQUEADO · MULA DE CARGA ★');
  });

  it("a level up alone says '★ LEVEL n REACHED ★' (ES '★ ¡NIVEL n ALCANZADO! ★')", () => {
    const win = gameAfter('10S 9H 10D 8C', [DEAL, STAND]);
    expect(line(compose(view(win, { resultFocus: true, banner: { levelUp: 5 } })), 'msg')).toBe('> ★ LEVEL 5 REACHED ★');
    expect(line(compose(view(win, { resultFocus: true, banner: { levelUp: 5 } }, 'es')), 'msg')).toBe('> ★ ¡NIVEL 5 ALCANZADO! ★');
  });

  it('results are signed; a blackjack names its payout (the outcome may wrap onto plr lines 2–3)', () => {
    const plr = (g: GameState, lang: Lang = 'en') => compose(view(g, {}, lang)).textContents.plr.split('\n').slice(1).join(' ');
    expect(plr(gameAfter('10S 10H 7D 8C', [DEAL, STAND], { bet: 10 }))).toBe('LOSE -10');
    expect(plr(gameAfter('10S 9H 10D 8C', [DEAL, STAND], { bet: 10 }))).toBe('WIN +10');
    expect(plr(gameAfter('AS 9H KD 7C', [DEAL], { bet: 10 }))).toBe('BLACKJACK 3:2 +15');
    expect(plr(gameAfter('AS 9H KD 7C', [DEAL], { bet: 10 }), 'es')).toBe('BLACKJACK 3:2 +15');
    expect(plr(gameAfter('10S 10H 8D 8C', [DEAL, STAND]), 'es')).toBe('EMPATE · APUESTA DEVUELTA');
  });
});

describe('split', () => {
  it('two hands: SPLIT keeps the message and the hint (no plr / dlr / bar); the next hand is announced', () => {
    const one = compose(view(gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT]), {}));
    expect(one.layout.key).toBe('split');
    expect(line(one, 'msg')).toBe('> HAND 1: YOUR MOVE_');
    expect(line(one, 'hint')).toMatch(/^▶ HAND 1: 11 │ HAND 2: 8 /);
    for (const name of ['plr', 'dlr', 'bar']) expect(one.textContents[name], name).toBeUndefined();
    expect(Object.keys(one.images).sort()).toEqual(['imgA', 'imgB', 'imgD']);
    const two = compose(view(gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT, STAND]), {}, 'es'));
    expect(line(two, 'msg')).toBe('> MANO 2: TU JUGADA_');
    expect(line(two, 'hint')).toMatch(/^MANO 1: 11 │ ▶ MANO 2: 10 /);
  });

  it('hands 1–2 share imgA, hands 3–4 imgB; the active hand\'s image is sent first', () => {
    expect([0, 1, 2, 3].map(splitGroup)).toEqual([0, 0, 1, 1]);
    const two = compose(view(gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]), {}));
    // Two hands: imgB carries no hand.
    expect(two.images.imgB).toEqual(splitColumnsPng([null, null], true));
    expect(two.images.imgA).not.toEqual(two.images.imgB);
    expect(two.imagePriority).toEqual(['imgA', 'imgB', 'imgD']);
    // Four hands, hand 1 doubled: hand 2 is active (imgA); then hand 3 (imgB) goes first.
    const four = gameAfter('8S 9H 8D 7C 8H 8C 3S 2S 10S 10H 10D', [DEAL, SPLIT, SPLIT, SPLIT, DOUBLE], { bet: 500, caps: 999_000 });
    expect(four.round!.hands).toHaveLength(4);
    expect(compose(view(four, {})).imagePriority).toEqual(['imgA', 'imgB', 'imgD']);
    const third = gameAfter('8S 9H 8D 7C 8H 8C 3S 2S 10S 10H 10D', [DEAL, SPLIT, SPLIT, SPLIT, DOUBLE, STAND], { bet: 500, caps: 999_000 });
    expect(third.round!.active).toBe(2);
    const s = compose(view(third, {}));
    expect(s.imagePriority).toEqual(['imgB', 'imgA', 'imgD']);
    expect(s.images.imgB).not.toEqual(splitColumnsPng([null, null], true));
  });

  const cards: SpriteCard[] = [{ rank: '8', suit: 'S' }, { rank: '3', suit: 'H' }];
  const box = SPLIT_LABEL_BOX;

  /** Header pixels of column `col` (0 or 1) of a split image. */
  function header(r: GreyRaster, col: 0 | 1) {
    const ox = col * SPLIT_COL_W;
    let max = 0;
    let lit = 0;
    const rows = new Set<number>();
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = ox + box.x; x < ox + box.x + box.w; x++) {
        const v = r.get(x, y);
        max = Math.max(max, v);
        if (v > 0) {
          lit++;
          rows.add(y);
        }
      }
    }
    let marker = 0;
    let first: number | undefined;
    for (let y = 0; y < HEADER_H; y++) {
      for (let x = ox; x < ox + box.x; x++) {
        marker = Math.max(marker, r.get(x, y));
        if (r.get(x, y) > 0 && (first === undefined || x - ox < first)) first = x - ox;
      }
    }
    const border: number[] = [];
    for (let x = box.x; x < box.x + box.w; x++) border.push(r.get(ox + x, box.y), r.get(ox + x, box.y + box.h - 1));
    for (let y = box.y; y < box.y + box.h; y++) border.push(r.get(ox + box.x, y), r.get(ox + box.x + box.w - 1, y));
    return { max, lit, tall: rows.size, marker, first, border };
  }

  it('the hand number is drawn at scale 2; the active hand gets ▶ and a filled box, the others an outlined box', () => {
    const r = renderSplitColumns(
      [
        { cards, label: '1', active: true, dim: 1 },
        { cards, label: '2', active: false, dim: SPLIT_DIM_IDLE },
      ],
      false,
    );
    const active = header(r, 0);
    const idle = header(r, 1);
    const area = box.w * box.h;
    expect(active.max).toBe(LABEL_ACTIVE);
    expect(active.max).toBeGreaterThanOrEqual(12);
    // Filled box: most of it lit, the digit cut out of it.
    expect(active.lit).toBeGreaterThan(area / 2);
    expect(active.lit).toBeLessThan(area);
    expect(active.marker).toBe(LABEL_ACTIVE);
    expect(active.first).toBe(SPLIT_MARK_X);
    // Outlined box: the whole frame at the hand's level, inside only the digit.
    expect(idle.marker).toBe(0);
    expect(new Set(idle.border)).toEqual(new Set([LABEL_IDLE]));
    expect(idle.lit).toBeLessThan(area / 2);
    expect(idle.max).toBe(LABEL_IDLE);
    expect(idle.max).toBeLessThan(active.max);
    // Scale 2: the digit is 14 px tall (the 5×7 font doubled), inside the 17-px box.
    expect(idle.tall).toBe(box.h);
    expect(active.tall).toBe(box.h);
    // Levels: active > live (dealer turn / result) > waiting > lost.
    expect(labelLevel(true, SPLIT_DIM_IDLE)).toBe(LABEL_ACTIVE);
    expect(labelLevel(false, 1)).toBe(LABEL_LIVE);
    expect(labelLevel(false, SPLIT_DIM_IDLE)).toBe(LABEL_IDLE);
    expect(labelLevel(false, SPLIT_DIM_LOST)).toBe(LABEL_LOST);
    expect(LABEL_ACTIVE > LABEL_LIVE && LABEL_LIVE > LABEL_IDLE && LABEL_IDLE > LABEL_LOST).toBe(true);
    // No hand being played (dealer turn): every live hand gets an outlined box at LABEL_LIVE.
    const live = renderSplitColumns([{ cards, label: '1', active: false, dim: 1 }, null], false);
    expect(header(live, 0).marker).toBe(0);
    expect(new Set(header(live, 0).border)).toEqual(new Set([LABEL_LIVE]));
  });

  it('inactive hands are dimmed to ≤ 0.3 (cards and header), the active one stays bright', () => {
    const r = renderSplitColumns(
      [
        { cards, label: '1', active: true, dim: 1, value: '11', bet: 10 },
        { cards, label: '2', active: false, dim: SPLIT_DIM_IDLE, value: '8', bet: 10 },
      ],
      false,
    );
    const maxIn = (ox: number, y0: number, y1: number) => {
      let m = 0;
      for (let y = y0; y < y1; y++) for (let x = ox + box.x + box.w; x < ox + SPLIT_COL_W; x++) m = Math.max(m, r.get(x, y));
      return m;
    };
    expect(SPLIT_DIM_IDLE).toBeLessThanOrEqual(0.3);
    expect(maxIn(0, 0, CASCADE_H)).toBe(15);
    expect(maxIn(SPLIT_COL_W, 0, CASCADE_H)).toBeLessThanOrEqual(Math.ceil(15 * SPLIT_DIM_IDLE));
    expect(maxIn(SPLIT_COL_W, HEADER_H, CASCADE_H)).toBeGreaterThan(0);
  });

  /** Lit rows of a column's header between col-relative x0 and x1. */
  function headerRows(r: GreyRaster, x0: number, x1: number): number[] {
    const rows: number[] = [];
    for (let y = 0; y < HEADER_H; y++) {
      let lit = false;
      for (let x = x0; x < x1; x++) if (r.get(x, y) > 0) lit = true;
      if (lit) rows.push(y);
    }
    return rows;
  }

  it('each split column shows its total (net once settled) and its stake after one cap (two when doubled)', () => {
    const cell = (extra: Partial<SplitCellArt>): SplitCellArt => ({ cards, label: '1', active: true, dim: 1, ...extra });
    const lit = (c: SplitCellArt) => renderSplitColumns([c, null], false).lit();
    const plain = lit(cell({}));
    const info = lit(cell({ value: '11', bet: 10 }));
    const doubled = lit(cell({ value: '11', bet: 20, doubled: true }));
    expect(info).toBeGreaterThan(plain);
    expect(doubled).toBeGreaterThan(info);
    // The value starts after the number box; the stake is right-aligned in the column.
    const valueX = box.x + box.w + 5;
    const r = renderSplitColumns([cell({ value: '11', bet: 10 }), null], false);
    expect(headerRows(r, valueX, valueX + 18)).toHaveLength(14);
    expect(headerRows(r, SPLIT_COL_W - 18, SPLIT_COL_W)).toHaveLength(14);
    // The view feeds each hand's total and stake into its column (hand 1 active, hand 2 waiting).
    const game = gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]);
    const [h1, h2] = game.round!.hands;
    expect(compose(view(game, {})).images.imgA).toEqual(
      splitColumnsPng(
        [
          { cards: h1.cards, label: '1', active: true, dim: 1, value: '11', bet: h1.bet, doubled: h1.doubled },
          { cards: h2.cards, label: '2', active: false, dim: SPLIT_DIM_IDLE, value: '8', bet: h2.bet, doubled: h2.doubled },
        ],
        true,
      ),
    );
  });

  it('a full header drops the stake to scale 1 first, then the value', () => {
    const cell = (value: string, bet: number, doubled: boolean): SplitCellArt => ({ cards, label: '1', active: true, dim: 1, value, bet, doubled });
    const valueX = box.x + box.w + 5;
    const right = (r: GreyRaster) => headerRows(r, SPLIT_COL_W - 16, SPLIT_COL_W);
    // Room for both at scale 2.
    const roomy = renderSplitColumns([cell('18', 10, false), null], false);
    expect(right(roomy)).toHaveLength(14);
    // A doubled 500 bet: the stake (1000 + two caps) drops to scale 1 (7 px tall), the value stays at 2.
    const full = renderSplitColumns([cell('18', 1000, true), null], false);
    expect(right(full)).toHaveLength(7);
    expect(headerRows(full, valueX, valueX + 18)).toHaveLength(14);
    // A long signed net as well: both at scale 1.
    const both = renderSplitColumns([cell('-1000', 1000, true), null], false);
    expect(right(both)).toHaveLength(7);
    expect(headerRows(both, valueX, valueX + 20)).toHaveLength(7);
  });
});

describe('boot', () => {
  it('names DEALTRON, stashes the caps, and ends the status column at the same x (± the 5 px space)', () => {
    for (const lang of LANGS) {
      const game = gameAfter('10S 9H 10D 8C', []);
      const lines = bootChunks({ game, lang, scanlines: true, textOnly: false, ui: defaultViewUi() }).flat();
      expect(lines).toHaveLength(textBox(LAYOUT_BOOT, 'body').lines);
      expect(lines.some((l) => l.startsWith(t(lang, 'boot.unit')) && l.endsWith(t(lang, 'boot.online')))).toBe(true);
      expect(lines.some((l) => l.startsWith(t(lang, 'boot.caps')))).toBe(true);
      const ends = lines.filter((l) => / \.{3,} /.test(l)).map((l) => getTextWidth(l));
      expect(ends.length).toBe(5);
      expect(Math.max(...ends), lang).toBeLessThanOrEqual(LEADER_PX);
      expect(Math.max(...ends) - Math.min(...ends), `${lang} ${ends.join(',')}`).toBeLessThanOrEqual(4);
    }
    expect(t('en', 'boot.caps')).toBe('> CAPS IN THE STASH');
    expect(t('es', 'boot.caps')).toBe('> CHAPAS EN EL ALIJO');
  });
});

describe('perks panel', () => {
  it('locked: how to unlock it; unlocked: the condition, then a flavour line', () => {
    const fresh = gameAfter('10S 9H 10D 8C', []);
    const owned = { ...fresh, progression: { ...fresh.progression, perks: [...PERK_IDS] } };
    for (const lang of LANGS) {
      PERK_IDS.forEach((id, perkIndex) => {
        const locked = compose({ ...view(fresh, { screen: 'perks', perkIndex }, lang) }).textContents.desc;
        const open = compose({ ...view(owned, { screen: 'perks', perkIndex }, lang) }).textContents.desc;
        const flat = (s: string) => s.split('\n').join(' ');
        expect(flat(locked), `${lang}:${id}`).toBe(perkText(lang, id, 'cond'));
        expect(flat(open), `${lang}:${id}`).toBe(`${perkText(lang, id, 'cond')} ${perkText(lang, id, 'desc')}`);
      });
    }
  });
});

describe('menu', () => {
  it('options bright on line 1, status (3) and a rules summary (2) fill the panel', () => {
    const s = compose({ ...view(gameAfter('10S 9H 10D 8C', []), { screen: 'menu' }) });
    expect(s.textContents.body).toMatch(/^\[ PLAY \]/);
    expect(s.textContents.body.split('\n')).toHaveLength(1);
    expect(s.textContents.desc).toBe('PLAY MONEY ONLY. DEALTRON NEVER LOSES SLEEP.');
    expect(s.textContents.hint).toMatch(/^6 DECKS · S17 · BJ 3:2/);
    expect(s.textContents.hdr.startsWith('W21 TERMINAL')).toBe(true);
    expect(COL_X).toBe(13);
  });
});
