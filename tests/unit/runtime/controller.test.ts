// GameController against a recording session, a fake bridge, a manual clock and a real GameStore
// (memory storage, seeded RNG, stacked shoes): screens, gestures per phase, image traffic per action,
// dealer pacing, lifecycle and store changes made elsewhere.
import { describe, expect, it } from 'vitest';
import type { HudCommand } from '../../../src/glasses/input';
import { MENU_ITEM } from '../../../src/glasses/menu';
import { botPng } from '../../../src/glasses/sprites';
import type { HudRenderState } from '../../../src/glasses/types';
import { CURSOR_BLINK_MS, CURSOR_TOGGLES, FLASH_MS, IDLE_SLEEP_MS, MSG_CHUNK_MS } from '../../../src/runtime/controller';
import { cards, line, rig, type Rig } from './fakes';

const CLICK: HudCommand = { type: 'click' };
const DOUBLE: HudCommand = { type: 'doubleClick' };
const UP: HudCommand = { type: 'up' };
const DOWN: HudCommand = { type: 'down' };
const LONG: HudCommand = { type: 'longPress' };

/** Opens the table from the menu (PLAY is the first option). */
function toTable(r: Rig): void {
  expect(r.ctl.state.screen).toBe('menu');
  r.ctl.handle(CLICK);
  expect(r.ctl.state.screen).toBe('table');
}

function images(state: HudRenderState) {
  return state.images;
}

/** Moves the action selector to `name` (by its label on act line 1) and taps it. */
function act(r: Rig, label: string): void {
  for (let i = 0; i < 6; i++) {
    if (line(r.session.last, 'act').includes(`[ ${label} ]`)) {
      r.ctl.handle(CLICK);
      return;
    }
    r.ctl.handle(DOWN);
  }
  throw new Error(`action ${label} not offered: ${r.session.last.textContents.act}`);
}

describe('boot and menu', () => {
  it('boots in three typed chunks, then opens the menu (text first, never a black screen)', async () => {
    const r = rig({ boot: true });
    const first = r.session.states[0];
    expect(first.screen).toBe('boot');
    expect(first.images).toEqual({});
    expect(first.textContents.body).toMatch(/W21 TERMINAL OS/);
    expect(first.textContents.body.endsWith('_')).toBe(true);
    expect(r.session.last.variant).toBe('chunk1');
    await r.timers.advance(400);
    expect(r.session.last.variant).toBe('chunk2');
    await r.timers.advance(400);
    expect(r.session.last.variant).toBe('chunk3');
    expect(r.session.last.textContents.body).toMatch(/WELCOME, DRIFTER_$/);
    await r.timers.advance(1_000);
    expect(r.session.last.screen).toBe('menu');
    expect(r.session.last.images.logo?.length).toBeGreaterThan(0);
  });

  it('a tap skips the boot sequence', async () => {
    const r = rig({ boot: true });
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('menu');
    await r.timers.advance(5_000);
    expect(r.session.last.screen).toBe('menu');
  });

  it('2×tap on the root menu (and during boot) opens the system exit dialog', () => {
    const r = rig();
    r.ctl.handle(DOUBLE);
    expect(r.bridge.exits).toEqual([1]);
    const b = rig({ boot: true });
    b.ctl.handle(DOUBLE);
    expect(b.bridge.exits).toEqual([1]);
  });

  it('swipes move the menu selection (wrapping) and tap opens the option', () => {
    const r = rig();
    expect(line(r.session.last, 'body')).toMatch(/^\[ PLAY \]/);
    r.ctl.handle(DOWN);
    expect(line(r.session.last, 'body')).toMatch(/\[ STATS \]/);
    r.ctl.handle(UP);
    r.ctl.handle(UP);
    expect(line(r.session.last, 'body')).toMatch(/\[ RULES \]/);
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('info');
    expect(r.session.last.variant).toBe('rules1');
    r.ctl.handle(DOWN);
    expect(r.session.last.variant).toBe('rules2');
    r.ctl.handle(DOWN);
    expect(r.session.last.variant).toBe('rules2');
    r.ctl.handle(DOUBLE);
    expect(r.session.last.screen).toBe('menu');
    expect(r.bridge.exits).toEqual([]);
  });

  it('opens PERKS, scrolls the list and goes back', () => {
    const r = rig();
    r.ctl.handle(DOWN);
    r.ctl.handle(DOWN);
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('perks');
    expect(r.session.last.variant).toBe('lucky_streak');
    r.ctl.handle(UP);
    expect(r.session.last.variant).toBe('nemesis');
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('menu');
  });
});

describe('table', () => {
  it('a bet swipe changes only text: same layout, same images', () => {
    const r = rig();
    toTable(r);
    const before = r.session.last;
    expect(before.variant).toBe('betting');
    r.ctl.handle(UP);
    const after = r.session.last;
    expect(r.store.getSnapshot().bet).toBe(20);
    expect(after.layout).toBe(before.layout);
    expect(images(after)).toEqual(images(before));
    expect(after.textContents.plr).not.toBe(before.textContents.plr);
    expect(after.textContents.plr).toMatch(/20/);
    r.ctl.handle(DOWN);
    expect(r.store.getSnapshot().bet).toBe(10);
    expect(images(r.session.last)).toEqual(images(before));
  });

  it('deal sends the dealer and player rows; a hit changes only the player row', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 5D 10C 2S 3S'));
    const betting = r.session.last;
    r.ctl.handle(CLICK);
    const dealt = r.session.last;
    expect(dealt.variant).toBe('player');
    expect(dealt.layout).toBe(betting.layout);
    expect(dealt.images.imgD).not.toEqual(betting.images.imgD);
    expect(dealt.images.imgA).not.toEqual(betting.images.imgA);
    expect(dealt.images.imgBot?.length).toBeGreaterThan(0);
    expect(dealt.textContents.dlr).toBe('DEALER\nSHOWS 6');
    expect(line(dealt, 'plr')).toBe('YOU · 15');
    expect(line(dealt, 'act')).toMatch(/^\[ HIT \]/);

    act(r, 'HIT');
    const hit = r.session.last;
    expect(hit.layout).toBe(dealt.layout);
    expect(hit.images.imgA).not.toEqual(dealt.images.imgA);
    expect(hit.images.imgD).toEqual(dealt.images.imgD);
    expect(hit.images.imgBot).toEqual(dealt.images.imgBot);
    expect(line(hit, 'plr')).toBe('YOU · 17');
    // The selection resets to the first legal action after every action.
    expect(r.ctl.state.actionIndex).toBe(0);
  });

  it('player swipes cycle only the legal actions, wrapping both ways', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('8S 9H 8D 7C'));
    r.ctl.handle(CLICK);
    expect(line(r.session.last, 'act')).toBe('[ HIT ]   STAND   DOUBLE   SPLIT   SURRENDER');
    r.ctl.handle(UP);
    expect(line(r.session.last, 'act')).toMatch(/\[ SURRENDER \]$/);
    r.ctl.handle(DOWN);
    r.ctl.handle(DOWN);
    expect(line(r.session.last, 'act')).toMatch(/^HIT {3}\[ STAND \]/);
  });

  it('a split rebuilds into the SPLIT layout once for the whole round, announcing each hand', async () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('8S 9H 8D 7C 3S 2H 5C'));
    r.ctl.handle(CLICK);
    const from = r.session.states.length;
    act(r, 'SPLIT');
    expect(r.session.last.layout.key).toBe('split');
    expect(line(r.session.last, 'hint')).toMatch(/^▶ HAND 1: 11 │ HAND 2: 8 .*TAP OK/);
    expect(line(r.session.last, 'act')).toMatch(/^\[ HIT \]/);
    await r.timers.advance(MSG_CHUNK_MS * 3);
    expect(line(r.session.last, 'msg')).toMatch(/^> HAND 1: YOUR MOVE/);
    expect(r.session.last.images.imgA?.length).toBeGreaterThan(0);
    expect(r.session.last.images.imgB?.length).toBeGreaterThan(0);
    act(r, 'STAND');
    expect(line(r.session.last, 'hint')).toMatch(/^HAND 1: 11 │ ▶ HAND 2: 10 .*TAP OK/);
    await r.timers.advance(MSG_CHUNK_MS * 3);
    expect(line(r.session.last, 'msg')).toMatch(/^> HAND 2: YOUR MOVE/);
    act(r, 'STAND');
    await r.timers.advance(10_000);
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('result');
    expect(line(r.session.last, 'hint')).toMatch(/^HAND 1: [-+]\d+ │ HAND 2: [-+]\d+/);
    const keys = r.session.since(from).map((s) => s.layout.key);
    const firstSplit = keys.indexOf('split');
    expect(keys.slice(0, firstSplit).every((k) => k === 'table')).toBe(true);
    expect(new Set(keys.slice(firstSplit))).toEqual(new Set(['split']));
    // Next deal: back to the one-hand table.
    r.store.stackNextDeal(cards('10S 9H 7D 8C'));
    r.ctl.handle(CLICK);
    expect(r.session.last.layout.key).toBe('table');
  });

  it('a re-split to 3 and 4 hands stays on the SPLIT layout (no more rebuilds) and keeps the hint line', () => {
    const r = rig({ caps: 10_000 });
    toTable(r);
    r.store.stackNextDeal(cards('8S 9H 8D 7C 8H 8C 3S 2S'));
    r.ctl.handle(CLICK);
    act(r, 'SPLIT');
    const split = r.session.last.layout;
    expect(split.key).toBe('split');
    const from = r.session.states.length;
    act(r, 'SPLIT');
    expect(r.store.getSnapshot().round?.hands).toHaveLength(3);
    expect(line(r.session.last, 'act')).toMatch(/^\[ HIT \]/);
    expect(line(r.session.last, 'hint')).toMatch(/^▶ HAND 1: \d+ │ HAND 2: \d+ │ HAND 3: \d+ .*TAP OK/);
    // Hand 3 lands in the second split image.
    expect(r.session.last.images.imgB).not.toEqual(r.session.states[from - 1].images.imgB);
    act(r, 'SPLIT');
    expect(r.store.getSnapshot().round?.hands).toHaveLength(4);
    expect(line(r.session.last, 'hint')).toMatch(/4: \d+.*TAP OK/);
    // Same layout object on every render since the first split: the session never rebuilds.
    expect(r.session.since(from).every((s) => s.layout === split)).toBe(true);
  });

  it('2×tap at the table goes to MENU (no exit dialog) and CONTINUE resumes the hand', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 5D 10C'));
    r.ctl.handle(CLICK);
    r.ctl.handle(DOUBLE);
    expect(r.session.last.screen).toBe('menu');
    expect(r.bridge.exits).toEqual([]);
    expect(line(r.session.last, 'body')).toMatch(/^\[ CONTINUE \]/);
    expect(line(r.session.last, 'desc')).toBe('HAND IN PROGRESS · BET 10');
    r.ctl.handle(CLICK);
    expect(r.session.last.variant).toBe('player');
  });

  it('FOREGROUND_ENTER only re-renders (no layout change, no state reset); EXIT flushes the save', () => {
    const r = rig();
    toTable(r);
    r.ctl.handle(UP);
    expect(r.store.hasUnsavedChanges()).toBe(true);
    const before = r.session.last;
    const snapshot = r.store.getSnapshot();
    r.ctl.handle({ type: 'foregroundEnter' });
    expect(r.session.last.layout).toBe(before.layout);
    expect(r.session.last.textContents).toEqual(before.textContents);
    expect(r.store.getSnapshot()).toBe(snapshot);
    r.ctl.handle({ type: 'foregroundExit' });
    expect(r.store.hasUnsavedChanges()).toBe(false);
    r.ctl.handle(UP);
    r.ctl.handle({ type: 'systemExit' });
    expect(r.store.hasUnsavedChanges()).toBe(false);
  });

  it('switches to the text-only layouts when the image channel is unhealthy', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('KS 6H 5D 10C'));
    r.ctl.handle(CLICK);
    r.ctl.setImageHealthy(false);
    expect(r.session.last.layout.key).toBe('table.text');
    expect(r.session.last.images).toEqual({});
    // One card per line, like the cascades.
    expect(r.session.last.textContents.cardsD).toBe('6♥\n▒▒');
    expect(r.session.last.textContents.cardsA).toBe('K♠\n5◆');
    r.ctl.setImageHealthy(true);
    expect(r.session.last.layout.key).toBe('table');
  });

  it('long press toggles the action bar between hints and the rules summary', () => {
    const r = rig();
    toTable(r);
    expect(line(r.session.last, 'hint')).toBe('TAP DEAL · 2×TAP MENU · HOLD: RULES');
    r.ctl.handle(LONG);
    r.ctl.handle({ type: 'longPressRelease' });
    expect(line(r.session.last, 'hint')).toMatch(/^6 DECKS · S17 · BJ 3:2/);
    expect(line(r.session.last, 'act')).toMatch(/^\[ DEAL 10 \]/);
    r.ctl.handle(LONG);
    expect(line(r.session.last, 'hint')).toBe('TAP DEAL · 2×TAP MENU · HOLD: RULES');
  });

  it('contextual menu opens stats / help / rules and back returns to the table', () => {
    const r = rig();
    toTable(r);
    r.ctl.handle({ type: 'menu', itemID: MENU_ITEM.help });
    expect(r.session.last.variant).toBe('help1');
    r.ctl.handle(CLICK);
    expect(r.session.last.screen).toBe('table');
    r.ctl.handle({ type: 'menu', itemID: MENU_ITEM.stats });
    expect(r.session.last.variant).toBe('stats1');
    r.ctl.handle(DOUBLE);
    expect(r.session.last.screen).toBe('table');
    r.ctl.handle({ type: 'menu', itemID: MENU_ITEM.menu });
    expect(r.session.last.screen).toBe('menu');
    // The contextual menu is identical on every page (changing it would force a rebuild).
    const menus = new Set(r.session.states.map((s) => JSON.stringify(s.menu)));
    expect(menus.size).toBe(1);
  });
});

describe('dealer pacing', () => {
  it('reveals the hole card and each draw as separate imgD frames, then shows the result', async () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    const from = r.session.states.length;
    act(r, 'STAND');
    expect(r.ctl.pacing).toBe(true);
    expect(r.session.last.variant).toBe('dealer');
    expect(line(r.session.last, 'msg')).toMatch(/^> DEALER FLIPS… 16/);
    expect(line(r.session.last, 'plr', 1)).toBe('BET 10');
    expect(line(r.session.last, 'act')).toBe('[ SKIP ]   DEALER DRAWING…');
    expect(line(r.session.last, 'hint')).toBe('TAP SKIP · 2×TAP MENU');
    await r.timers.advance(10_000);
    expect(r.ctl.pacing).toBe(false);
    const states = r.session.since(from);
    const dealerFrames = new Set(states.filter((s) => s.variant === 'dealer').map((s) => JSON.stringify(s.images.imgD)));
    expect(dealerFrames.size).toBeGreaterThanOrEqual(2);
    expect(states.some((s) => s.variant === 'dealer' && line(s, 'msg').startsWith('> DEALER DRAWS… 16 ▶ 21'))).toBe(true);
    const last = r.session.last;
    expect(last.variant).toBe('result');
    expect(last.textContents.dlr).toBe('DEALER\n21');
    expect(line(last, 'plr', 1)).toBe('LOSE -10');
    // The final frame is the last pacing frame: the result costs no extra dealer image.
    expect(JSON.stringify(last.images.imgD)).toBe(JSON.stringify(states.filter((s) => s.variant === 'dealer').pop()!.images.imgD));
    expect(r.session.idleCalls).toBeGreaterThanOrEqual(2);
  });

  it('withholds the result and DEALTRON face until the end; a tap skips to it', async () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    act(r, 'STAND');
    expect(r.session.last.variant).toBe('dealer');
    expect(r.session.last.images.imgBot).toEqual(botPng('neutral', true));
    r.ctl.handle(CLICK);
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('result');
    expect(r.session.last.images.imgBot).toEqual(botPng('smug', true));
    const count = r.session.states.length;
    await r.timers.advance(5_000);
    // No late pacing frame after the skip.
    expect(r.session.since(count).every((s) => s.variant === 'result')).toBe(true);
  });

  it('jumps straight to the final frame when the image budget is short', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    r.session.sendsLeft = 2;
    act(r, 'STAND');
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('result');
  });

  it('a natural blackjack settles at once with the hole revealed (no pacing) and dizzies DEALTRON', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('AS 9H KD 7C'));
    r.ctl.handle(CLICK);
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('result');
    expect(r.session.last.textContents.dlr).toBe('DEALER\n16');
    expect(r.session.last.textContents.plr).toBe('YOU · 21\nBLACKJACK 3:2 +15');
    expect(r.session.last.images.imgBot).toEqual(botPng('dizzy', true));
  });
});

describe('insurance, broke and refill', () => {
  it('insurance: swipes toggle NO / YES, tap confirms (default NO)', async () => {
    const r = rig();
    toTable(r);
    r.ctl.handle(UP);
    r.ctl.handle(UP);
    r.ctl.handle(UP);
    r.ctl.handle(UP);
    expect(r.store.getSnapshot().bet).toBe(50);
    r.store.stackNextDeal(cards('KS AH QD 9C'));
    r.ctl.handle(CLICK);
    expect(r.session.last.variant).toBe('insurance');
    await r.timers.advance(MSG_CHUNK_MS * 3);
    expect(line(r.session.last, 'msg')).toBe('> DEALER SHOWS AN ACE. INSURE 25? PAYS 2:1');
    expect(line(r.session.last, 'act')).toMatch(/^\[ NO \]/);
    r.ctl.handle(DOWN);
    expect(line(r.session.last, 'act')).toBe('NO   [ INSURE 25 ]');
    r.ctl.handle(CLICK);
    expect(r.store.getSnapshot().caps).toBe(1000 - 50 - 25);
    expect(r.session.last.variant).toBe('player');
    expect(r.ctl.state.insuranceYes).toBe(false);
  });

  it('insurance pays against a dealer blackjack (result at once)', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('KS AH QD KC'));
    r.ctl.handle(CLICK);
    r.ctl.handle(DOWN);
    r.ctl.handle(CLICK);
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('result');
    expect(r.session.last.textContents.dlr).toBe('DEALER\nBLACKJACK');
    expect(r.store.getSnapshot().caps).toBe(1000);
  });

  it('broke: no bet stepper, one quip, smug DEALTRON; tap scavenges and the SCAVENGER perk is announced', async () => {
    const r = rig({ caps: 0 });
    toTable(r);
    expect(r.session.last.variant).toBe('broke');
    expect(line(r.session.last, 'act')).toBe('[ SCAVENGE +1,000 CAPS ]');
    expect(line(r.session.last, 'hint')).toBe('TAP SCAVENGE · 2×TAP MENU');
    expect(r.session.last.textContents.plr).toBe('BET\n──');
    expect(r.session.last.images.imgBot).toEqual(botPng('smug', true));
    r.ctl.handle(UP);
    expect(r.store.getSnapshot().caps).toBe(0);
    r.ctl.handle(CLICK);
    expect(r.store.getSnapshot().caps).toBe(1000);
    expect(r.session.last.variant).toBe('betting');
    // The tap target stays on act line 1; the perk takes the message line, its punchline the hint.
    expect(line(r.session.last, 'act')).toMatch(/^\[ DEAL 10 \]/);
    expect(line(r.session.last, 'hint')).toBe('DIG. RISE. REPEAT · TAP DEAL');
    await r.timers.advance(MSG_CHUNK_MS * 3);
    expect(line(r.session.last, 'msg')).toBe('> ★ PERK UNLOCKED · SCAVENGER ★');
    expect(r.session.last.textContents.plr).toBe('BET\n▼  10  ▲\nMIN 10 · MAX 500');
    // A swipe brings the gesture hints back.
    r.ctl.handle(UP);
    expect(line(r.session.last, 'act')).toMatch(/^\[ DEAL 20 \]/);
    expect(line(r.session.last, 'hint')).toBe('TAP DEAL · 2×TAP MENU · HOLD: RULES');
  });

  it('losing the last caps lands on the broke screen with a broke quip', async () => {
    const r = rig({ caps: 10 });
    toTable(r);
    r.store.stackNextDeal(cards('10S 10H 7D 8C'));
    r.ctl.handle(CLICK);
    act(r, 'STAND');
    await r.timers.advance(10_000);
    expect(r.session.last.variant).toBe('broke');
    expect(line(r.session.last, 'act')).toBe('[ SCAVENGE +1,000 CAPS ]');
    expect(r.store.getSnapshot().lastQuip?.category).toBe('broke');
  });
});

describe('micro-animations and DEALTRON', () => {
  it('types a new message in chunks, then blinks the cursor and leaves it on', async () => {
    const r = rig();
    toTable(r);
    const full = '> PLACE YOUR BET, DRIFTER_';
    const first = line(r.session.last, 'msg');
    expect(first.length).toBeLessThan(full.length);
    expect(full.startsWith(first.replace(/_$/, ''))).toBe(true);
    await r.timers.advance(MSG_CHUNK_MS * 2);
    expect(line(r.session.last, 'msg')).toBe(full);
    await r.timers.advance(CURSOR_BLINK_MS);
    expect(line(r.session.last, 'msg')).toBe(full.slice(0, -1));
    await r.timers.advance(CURSOR_BLINK_MS * CURSOR_TOGGLES);
    expect(line(r.session.last, 'msg')).toBe(full);
    expect(r.ctl.state.msgFx).toBeNull();
    // A bet swipe keeps the same message: no new animation, no text traffic for msg.
    const n = r.session.states.length;
    r.ctl.handle(UP);
    expect(r.session.since(n).every((s) => line(s, 'msg') === full)).toBe(true);
  });

  it('result messages flash brightness 4/2 three times, then the quip settles at 3 (the outcome leads)', async () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('AS 9H KD 7C'));
    r.ctl.handle(CLICK);
    await r.timers.advance(MSG_CHUNK_MS * 2);
    const colors: number[] = [];
    for (let i = 0; i < 6; i++) {
      await r.timers.advance(FLASH_MS);
      colors.push(r.session.last.textColors?.msg ?? -1);
    }
    expect(colors).toEqual([2, 4, 2, 4, 2, 3]);
    expect(r.session.last.textColors?.plr).toBe(4);
    expect(r.ctl.state.msgFx).toBeNull();
  });

  it('DEALTRON falls asleep after 60 s idle at the table and wakes on input', async () => {
    const r = rig();
    toTable(r);
    await r.timers.advance(IDLE_SLEEP_MS + 10);
    expect(r.session.last.images.imgBot).toEqual(botPng('sleep', true));
    r.ctl.handle(UP);
    expect(r.session.last.images.imgBot).toEqual(botPng('neutral', true));
  });
});

describe('store changes from the phone', () => {
  it('re-renders on language, scanlines and reset', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 5D 10C'));
    r.ctl.handle(CLICK);
    r.store.updateSettings({ lang: 'es' });
    expect(r.session.last.textContents.dlr).toBe('CRUPIER\nMUESTRA 6');
    expect(r.session.last.menu?.map((m) => m.itemName)).toContain('MENÚ PRINCIPAL');
    const scan = r.session.last.images.imgA;
    r.store.updateSettings({ scanlines: false });
    expect(r.session.last.images.imgA).not.toEqual(scan);
    r.store.resetAll();
    expect(r.session.last.variant).toBe('betting');
    expect(r.ctl.state.banner).toBeNull();
  });

  it('a reset during dealer pacing cancels the animation', () => {
    const r = rig();
    toTable(r);
    r.store.stackNextDeal(cards('10S 6H 8D 10C 5S'));
    r.ctl.handle(CLICK);
    act(r, 'STAND');
    expect(r.ctl.pacing).toBe(true);
    r.store.resetAll();
    expect(r.ctl.pacing).toBe(false);
    expect(r.session.last.variant).toBe('betting');
  });
});
