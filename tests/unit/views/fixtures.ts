// View fixtures: one ViewInput per screen / phase, built by playing real rounds with stacked shoes.
// Used by the fit and glyph tests (both languages, image and text-only layouts).
import type { GameState } from '../../../src/domain/game';
import { PERK_IDS, type PerkId } from '../../../src/domain/progression';
import { QUIP_CATEGORIES, QUIP_COUNT } from '../../../src/domain/quips';
import type { RulesConfig } from '../../../src/domain/rules';
import type { Lang } from '../../../src/i18n';
import { EXPRESSIONS } from '../../../src/glasses/raster/dealtron';
import { defaultViewUi, type InfoKind, type ViewInput, type ViewUi } from '../../../src/glasses/views';
import { DEAL, DOUBLE, HIT, INS_NO, play, setup, SPLIT, STAND, SURRENDER, type SetupOptions } from '../domain/helpers';

export interface Fixture {
  name: string;
  input: ViewInput;
}

type GameEventList = Parameters<typeof play>[1][];

export function gameAfter(stack: string, events: GameEventList, opts: SetupOptions = {}): GameState {
  return play(setup(stack, opts), ...events).state;
}

function input(lang: Lang, game: GameState, ui: Partial<ViewUi>, textOnly = false): ViewInput {
  return { game, lang, scanlines: true, textOnly, ui: { ...defaultViewUi(), ...ui } };
}

/** A rich game for stats / perks / bars: big numbers, some perks. */
function veteran(base: GameState): GameState {
  return {
    ...base,
    caps: 999_990,
    stats: {
      ...base.stats,
      roundsPlayed: 12_345,
      handsPlayed: 13_000,
      wins: 6_100,
      losses: 6_000,
      pushes: 900,
      blackjacks: 600,
      busts: 2_000,
      dealerBusts: 1_800,
      doublesWon: 700,
      biggestWin: 1_500,
      bestStreak: 14,
      currentStreak: 7,
      peakCaps: 1_234_560,
      refills: 42,
    },
    progression: { xp: 987_654, level: 88, perks: ['lucky_streak', 'card_shark', 'scavenger', 'pack_mule', 'nemesis'] },
  };
}

const RULE_VARIANTS: Partial<RulesConfig>[] = [
  {},
  { hitSoft17: true, insurance: false, lateSurrender: false, das: false, decks: 8, blackjackPayout: 1.2 },
  { maxHands: 1, hitSplitAces: true, minBet: 100, maxBet: 500, refillCaps: 100_000 },
];

/** A split whose first hand holds 7 small cards (too wide for one SPLIT_TEXT line). */
export function SPLIT_LONG(): GameState {
  return gameAfter('8S 9H 8D 7C 2H 2D AC AS 2S 2C 3H 9C', [DEAL, SPLIT, HIT, HIT, HIT, HIT, HIT]);
}

export function fixtures(lang: Lang): Fixture[] {
  const out: Fixture[] = [];
  const add = (name: string, i: ViewInput) => out.push({ name: `${lang}:${name}`, input: i });
  const tableAdd = (name: string, game: GameState, ui: Partial<ViewUi> = {}) => {
    add(`${name}`, input(lang, game, { screen: 'table', ...ui }));
    add(`${name}:text`, input(lang, game, { screen: 'table', ...ui }, true));
  };

  const fresh = setup('10S 9H 10D 8C', { bet: 50 }).state;
  const vet = veteran(fresh);

  // BOOT
  for (const bootChunk of [1, 2, 3]) add(`boot${bootChunk}`, input(lang, fresh, { screen: 'boot', bootChunk }));
  add('boot-big-caps', input(lang, vet, { screen: 'boot', bootChunk: 3 }));

  // MENU
  for (let menuIndex = 0; menuIndex < 5; menuIndex++) {
    add(`menu${menuIndex}`, input(lang, fresh, { screen: 'menu', menuIndex }));
    add(`menu${menuIndex}:vet`, input(lang, vet, { screen: 'menu', menuIndex }));
  }
  const inProgress = gameAfter('8S 9H 8D 7C', [DEAL], { bet: 500, caps: 999_000 });
  add('menu:continue', input(lang, inProgress, { screen: 'menu', menuIndex: 0 }));
  const brokeGame = gameAfter('10S 10H 7D 8C', [DEAL, STAND], { bet: 50, caps: 50 });
  add('menu:broke', input(lang, brokeGame, { screen: 'menu', menuIndex: 0 }));

  // TABLE: betting
  tableAdd('betting', fresh);
  tableAdd('betting:vet', { ...vet, bet: 500 });
  tableAdd('betting:rules', fresh, { showRules: true });
  for (const fx of [{ chunk: 1, chunks: 3, cursor: true }, { chunk: 2, chunks: 3, cursor: false }]) {
    tableAdd(`betting:fx${fx.chunk}`, fresh, { msgFx: fx });
  }

  // Player turn: all five actions legal, each selected.
  const pairs = gameAfter('8S 9H 8D 7C', [DEAL], { bet: 500, caps: 999_000 });
  for (let actionIndex = 0; actionIndex < 5; actionIndex++) tableAdd(`player:all${actionIndex}`, pairs, { actionIndex });
  tableAdd('player:rules', pairs, { showRules: true });
  for (let q = 0; q < QUIP_COUNT; q++) {
    tableAdd(`player:quip${q}`, { ...pairs, lastQuip: { category: 'deal', index: q } });
  }
  tableAdd('player:soft', gameAfter('AS 10H 7D 7C', [DEAL]));
  tableAdd('player:doubled-split', gameAfter('8S 9H 8D 7C 3S 2H 9D', [DEAL, SPLIT, DOUBLE], { bet: 500, caps: 999_000 }));

  // Insurance and even money.
  const ins = gameAfter('KS AH QD 9C', [DEAL], { bet: 500, caps: 999_000 });
  tableAdd('insurance:no', ins);
  tableAdd('insurance:yes', ins, { insuranceYes: true });
  const even = gameAfter('AS AH KD 9C', [DEAL], { bet: 500, caps: 999_000 });
  tableAdd('even-money:no', even);
  tableAdd('even-money:yes', even, { insuranceYes: true });

  // Split with 4 hands: player turn on each hand, dealer pacing, result.
  const split4 = gameAfter('8S 9H 8D 7C 8H 8C 3S 2S', [DEAL, SPLIT, SPLIT, SPLIT], { bet: 500, caps: 999_000 });
  tableAdd('split4:h1', split4);
  tableAdd('split4:h1-act2', split4, { actionIndex: 2 });
  const split4b = play(setup('8S 9H 8D 7C 8H 8C 3S 2S 10S 10H 10D', { bet: 500, caps: 999_000 }), DEAL, SPLIT, SPLIT, SPLIT, DOUBLE).state;
  tableAdd('split4:h2', split4b);
  const split4done = play(setup('8S 9H 8D 7C 8H 8C 3S 2S 10S 10H 10D 2C 5C', { bet: 500, caps: 999_000 }), DEAL, SPLIT, SPLIT, SPLIT, DOUBLE, STAND, STAND, STAND).state;
  tableAdd('split4:dealer2', split4done, { pacingShown: 2 });
  tableAdd('split4:dealer3', split4done, { pacingShown: 3 });
  tableAdd('split4:result', split4done, { resultFocus: true, banner: { quip: split4done.lastQuip, xp: 45 } });
  tableAdd('split4:result-deal', split4done, { resultFocus: false });
  tableAdd('split4:result-level', split4done, { resultFocus: true, banner: { levelUp: 88 } });
  tableAdd('split4:result-perk', split4done, { resultFocus: true, banner: { perk: 'double_trouble', levelUp: 88 } });
  const split2 = gameAfter('8S 9H 8D 7C 3S 2H', [DEAL, SPLIT]);
  tableAdd('split2', split2);
  tableAdd('split2:rules', split2, { showRules: true });
  // Two hands (SPLIT, imgB still empty): the second hand's turn, dealer pacing, result with quip /
  // perk + level.
  tableAdd('split2:h2', gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT, STAND]));
  const split2done = gameAfter('8S 9H 8D 7C 3S 2H 10C', [DEAL, SPLIT, STAND, STAND], { bet: 500, caps: 999_000 });
  tableAdd('split2:dealer', split2done, { pacingShown: 3 });
  tableAdd('split2:result', split2done, { resultFocus: true, banner: { quip: split2done.lastQuip, xp: 45 } });
  tableAdd('split2:result-perk', split2done, { resultFocus: true, banner: { perk: 'double_trouble', levelUp: 88, xp: 75 } });
  tableAdd('split2:result-limit', split2done, { limitNote: 'min' });
  tableAdd('split4:result-limit', split4done, { limitNote: 'max' });
  tableAdd('split:long', SPLIT_LONG());
  // Three hands: hand 3 opens the second split column (imgB / cardsB) on the same layout.
  tableAdd('split3', gameAfter('8S 9H 8D 7C 8H 2C 3S 2S', [DEAL, SPLIT, SPLIT]));

  // Gesture feedback: bet-limit notes and a blinking box.
  tableAdd('betting:limit-min', fresh, { limitNote: 'min', flashBox: 'plr' });
  tableAdd('betting:limit-max', { ...vet, bet: 500 }, { limitNote: 'max', flashBox: 'plr' });

  // Dealer pacing on a single hand.
  const dealer = gameAfter('10S 6H 8D 10C 5S', [DEAL, STAND]);
  tableAdd('dealer:reveal', dealer, { pacingShown: 2 });
  const beforeStand = gameAfter('10S 6H 8D 10C 5S', [DEAL]);
  add('dealer:reveal:base', { ...input(lang, dealer, { screen: 'table', pacingShown: 2 }), pacingBase: beforeStand });
  tableAdd('dealer:draw', dealer, { pacingShown: 3 });

  // Results.
  const results: Record<string, GameState> = {
    win: gameAfter('10S 9H 10D 8C', [DEAL, STAND]),
    lose: gameAfter('10S 10H 7D 8C', [DEAL, STAND]),
    blackjack: gameAfter('AS 9H KD 7C', [DEAL], { bet: 500, caps: 999_000 }),
    push: gameAfter('10S 10H 8D 8C', [DEAL, STAND]),
    surrender: gameAfter('10S 10H 6D 8C', [DEAL, SURRENDER]),
    bust: gameAfter('10S 7H 6D 10C 9S', [DEAL, HIT]),
    fiveCards: gameAfter('2S 10H 3D 8C 2H 2D 10C', [DEAL, HIT, HIT, HIT, STAND], { bet: 500, caps: 999_000 }),
    // Seven cards: deeper than the text-only card column (5 lines) and a tight cascade.
    sevenCards: gameAfter('AS 10H 2D 8C AH 2H AC 3C 2C', [DEAL, HIT, HIT, HIT, HIT, HIT, STAND]),
    dealerBj: gameAfter('10S AH 9D KC', [DEAL, INS_NO]),
    doubled: gameAfter('6S 9H 5D 7C 10D', [DEAL, DOUBLE], { bet: 500, caps: 999_000 }),
  };
  for (const [name, game] of Object.entries(results)) {
    tableAdd(`result:${name}`, game, { resultFocus: true, banner: { quip: game.lastQuip, xp: 45 } });
    tableAdd(`result:${name}:later`, game);
    for (const expression of EXPRESSIONS) add(`result:${name}:${expression}`, input(lang, game, { screen: 'table', expression }));
  }

  // Every quip of every category in the message line (and level-up quips on the action bar).
  const win = results.win;
  for (const category of QUIP_CATEGORIES) {
    if (category === 'deal') continue;
    for (let index = 0; index < QUIP_COUNT; index++) {
      const banner = { quip: { category, index } };
      tableAdd(`quip:${category}${index}`, { ...win, lastQuip: banner.quip }, { resultFocus: true, banner });
    }
  }
  for (let index = 0; index < QUIP_COUNT; index++) {
    tableAdd(`levelup:quip${index}`, win, { resultFocus: true, banner: { levelUp: 88, quip: { category: 'levelUp', index }, xp: 75 } });
  }

  // Level up + every perk unlocked banner.
  for (const perk of PERK_IDS) {
    tableAdd(`levelup:perk:${perk}`, results.fiveCards, { resultFocus: true, banner: { levelUp: 88, perk: perk as PerkId, xp: 75 } });
  }

  // Broke (round settled and between rounds), then after the refill.
  tableAdd('broke', brokeGame, { resultFocus: true, banner: { quip: brokeGame.lastQuip } });
  for (let index = 0; index < QUIP_COUNT; index++) tableAdd(`broke:quip${index}`, { ...brokeGame, lastQuip: { category: 'broke', index } });
  tableAdd('broke:no-round', { ...brokeGame, round: null });
  const refilled = play({ state: brokeGame, rng: setup('2S 3S 4S 5S').rng, effects: [] }, { type: 'refill' }).state;
  tableAdd('refilled', refilled, { resultFocus: true, banner: { perk: 'scavenger' } });

  // INFO
  for (const kind of ['stats', 'help', 'rules'] as InfoKind[]) {
    for (let infoPage = 0; infoPage < 3; infoPage++) {
      add(`info:${kind}${infoPage}`, input(lang, fresh, { screen: 'info', infoKind: kind, infoPage }));
      add(`info:${kind}${infoPage}:vet`, input(lang, vet, { screen: 'info', infoKind: kind, infoPage }));
    }
  }
  RULE_VARIANTS.forEach((rules, v) => {
    const g = setup('2S 3S 4S 5S', { rules }).state;
    for (let infoPage = 0; infoPage < 2; infoPage++) add(`info:rules-v${v}-${infoPage}`, input(lang, g, { screen: 'info', infoKind: 'rules', infoPage }));
    tableAdd(`betting:rules-v${v}`, g, { showRules: true });
  });

  // PERKS
  for (const perkIndex of [0, 1, 5, 6, 7, 10, 11]) {
    add(`perks${perkIndex}`, input(lang, fresh, { screen: 'perks', perkIndex }));
    add(`perks${perkIndex}:vet`, input(lang, vet, { screen: 'perks', perkIndex }));
  }
  for (const perkIndex of PERK_IDS.keys()) add(`perks:all${perkIndex}`, input(lang, vet, { screen: 'perks', perkIndex }));

  return out;
}
