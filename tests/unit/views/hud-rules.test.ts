// HUD design rules (art-direction review): the action bar's brightness hierarchy (line 1 = the tap
// target in [ ], dim hint overlay), the shared tab strip, the bet stepper and broke screen, the
// dealer turn, the status bar, level / perk banners, signed results, the boot column, the perks
// panel and the split hand labels.
import { describe, expect, it } from 'vitest';
import { PERK_IDS } from '../../../src/domain/progression';
import type { GameState } from '../../../src/domain/game';
import { perkText, t, type Lang } from '../../../src/i18n';
import { COL_X, LAYOUT_BOOT, textBox } from '../../../src/glasses/layouts';
import { GAUGE_CELLS } from '../../../src/i18n/format';
import { LABEL_ACTIVE, renderSplitCell, SPLIT_LABEL_BOX, SPLIT_MARK_X, type SpriteCard } from '../../../src/glasses/raster/card-sprites';
import { botPng } from '../../../src/glasses/sprites';
import { getTextWidth } from '../../../src/glasses/utils';
import { compose, defaultViewUi, TAB_IDS, tabStrip, type TabId, type ViewInput, type ViewUi } from '../../../src/glasses/views';
import { bootChunks, LEADER_PX } from '../../../src/glasses/views/boot';
import { SPLIT_DIM_IDLE } from '../../../src/glasses/views/table';
import type { HudRenderState } from '../../../src/glasses/types';
import { DEAL, SPLIT, STAND } from '../domain/helpers';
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
  it('the stepper uses the swipe arrows ▼ bet ▲; the limits sit on its title, act line 1 is only the tap target + swipe', () => {
    const s = compose(view(gameAfter('10S 9H 10D 8C', [], { bet: 30 }), {}));
    expect(s.textContents.plr).toBe('BET · MIN 10 · MAX 500\n▼  30  ▲');
    expect(s.textContents.act).toBe('[ DEAL 30 ]   ▲▼ BET');
    const es = compose(view(gameAfter('10S 9H 10D 8C', [], { bet: 30 }), {}, 'es'));
    expect(es.textContents.plr).toBe('APUESTA · MÍN 10 · MÁX 500\n▼  30  ▲');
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
  it("'CAPS n · STREAK ▃▅ ×3 · LVL n gauge', no caps gauge, never ▁", () => {
    const base = gameAfter('10S 9H 10D 8C', []);
    const bar = (streak: number, lang: Lang = 'en') =>
      compose(view({ ...base, stats: { ...base.stats, currentStreak: streak } }, {}, lang)).textContents.bar;
    expect(bar(3)).toBe('CAPS 1,000 · STREAK ▃▅ ×3 · LVL 1 ▒▒▒▒▒▒');
    expect(bar(0)).toBe('CAPS 1,000 · STREAK ×0 · LVL 1 ▒▒▒▒▒▒');
    expect(bar(3, 'es')).toBe('CHAPAS 1.000 · RACHA ▃▅ ×3 · NV 1 ▒▒▒▒▒▒');
    for (const c of tables) if (c.state.textContents.bar) expect(c.state.textContents.bar, c.name).not.toContain('▁');
  });
});

describe('status bar gauge and XP', () => {
  it('the level gauge has a fixed length (never shrinks to fit) and the XP gain ends the row', () => {
    let checked = 0;
    for (const c of tables) {
      const bar = c.state.textContents.bar;
      if (!bar) continue;
      const m = /(█|▒)+/.exec(bar);
      expect(m, c.name).not.toBeNull();
      expect(Array.from(m![0]), c.name).toHaveLength(GAUGE_CELLS);
      if (/XP$/.test(bar)) {
        // Right-aligned: within a space of the box's inner width.
        const px = textBox(c.state.layout, 'bar').px;
        expect(px - getTextWidth(bar), c.name).toBeLessThanOrEqual(7);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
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

  it('results are signed; a blackjack names its payout', () => {
    const plr = (g: GameState, lang: Lang = 'en') => line(compose(view(g, {}, lang)), 'plr', 1);
    expect(plr(gameAfter('10S 10H 7D 8C', [DEAL, STAND], { bet: 10 }))).toBe('LOSE -10');
    expect(plr(gameAfter('10S 9H 10D 8C', [DEAL, STAND], { bet: 10 }))).toBe('WIN +10');
    expect(plr(gameAfter('AS 9H KD 7C', [DEAL], { bet: 10 }))).toBe('BLACKJACK 3:2 +15');
    expect(plr(gameAfter('AS 9H KD 7C', [DEAL], { bet: 10 }), 'es')).toBe('BLACKJACK 3:2 +15');
    expect(plr(gameAfter('10S 10H 8D 8C', [DEAL, STAND]), 'es')).toBe('EMPATE · RECUPERAS LA APUESTA');
  });
});

describe('split', () => {
  it('two hands: SPLIT2 keeps the message, the hint and the bar; the next hand is announced', () => {
    const one = compose(view(gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT]), {}));
    expect(one.layout.key).toBe('split2');
    expect(line(one, 'msg')).toBe('> HAND 1: YOUR MOVE_');
    expect(line(one, 'hint')).toMatch(/^▶ HAND 1: 11 │ HAND 2: 8 /);
    expect(one.textContents.bar).toMatch(/^CAPS /);
    const two = compose(view(gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT, STAND]), {}, 'es'));
    expect(line(two, 'msg')).toBe('> MANO 2: TU JUGADA_');
    expect(line(two, 'hint')).toMatch(/^MANO 1: 11 │ ▶ MANO 2: 10 /);
  });

  it('the hand number is drawn at scale 2; the active hand gets ▶ and a bright inverted box', () => {
    const cards: SpriteCard[] = [{ rank: '8', suit: 'S' }, { rank: '3', suit: 'H' }];
    const box = SPLIT_LABEL_BOX;
    const scan = (active: boolean) => {
      const r = renderSplitCell({ cards, label: '2', active, dim: active ? 1 : 0.3 }, { scanlines: false });
      let max = 0;
      let lit = 0;
      const rows = new Set<number>();
      for (let y = box.y; y < box.y + box.h; y++) {
        for (let x = box.x; x < box.x + box.w; x++) {
          const v = r.get(x, y);
          max = Math.max(max, v);
          if (v > 0) {
            lit++;
            rows.add(y);
          }
        }
      }
      let marker = 0;
      for (let y = 0; y < r.height; y++) for (let x = 0; x < box.x; x++) marker = Math.max(marker, r.get(x, y));
      return { max, lit, tall: rows.size, marker, first: Array.from({ length: r.width }, (_, x) => x).find((x) => r.get(x, 28) > 0) };
    };
    const active = scan(true);
    const idle = scan(false);
    expect(active.max).toBe(LABEL_ACTIVE);
    expect(active.max).toBeGreaterThanOrEqual(12);
    // Inverted box: most of it lit, the digit cut out.
    expect(active.lit).toBeGreaterThan((box.w * box.h) / 2);
    expect(active.lit).toBeLessThan(box.w * box.h);
    expect(active.marker).toBe(LABEL_ACTIVE);
    // Nothing left of the marker: the cell starts at screen x 8 / 292, the marker on COL_X (13).
    expect(active.first).toBe(SPLIT_MARK_X);
    expect(8 + SPLIT_MARK_X).toBe(COL_X);
    expect(idle.marker).toBe(0);
    expect(idle.max).toBeLessThan(active.max);
    expect(idle.max).toBeGreaterThan(0);
    // Scale 2: the digit is 14 px tall (the 5×7 font doubled).
    expect(idle.tall).toBeGreaterThanOrEqual(14);
  });

  it('each split cell shows its total (net once settled) and its stake; inactive hands are dimmed to ≤ 0.3', () => {
    const cards: SpriteCard[] = [{ rank: '8', suit: 'S' }, { rank: '3', suit: 'H' }];
    const plain = renderSplitCell({ cards, label: '1', active: true, dim: 1 }, { scanlines: false });
    const info = renderSplitCell({ cards, label: '1', active: true, dim: 1, value: '11', bet: 10 }, { scanlines: false });
    const doubled = renderSplitCell({ cards, label: '1', active: true, dim: 1, value: '11', bet: 20, doubled: true }, { scanlines: false });
    expect(info.lit()).toBeGreaterThan(plain.lit());
    expect(doubled.lit()).toBeGreaterThan(info.lit());
    const split = gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT]);
    const s = compose(view(split, {}));
    expect(s.images.imgA).toBeDefined();
    expect(s.images.imgB).not.toEqual(s.images.imgA);
    expect(SPLIT_DIM_IDLE).toBeLessThanOrEqual(0.3);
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
