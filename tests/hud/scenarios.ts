// Simulator scenarios: each one launches the app with dev params (fixed deck via ?stack=, see
// src/app-store.ts), drives it with automation input and captures named screenshots.
// Stack order = deal order: player, dealer up, player, dealer hole, then hits / dealer draws.
// Player actions appear in the order HIT, STAND, DOUBLE, SPLIT, SURRENDER (legal ones only);
// the selection resets to the first one after every action.
import type { InputAction } from './lib/automation';

export type Step =
  | InputAction
  | { wait: number }
  | 'quiet'
  | { shot: string }
  /** Fails the scenario unless a console line matching the pattern appears. */
  | { expectLog: string };

export interface Scenario {
  name: string;
  /** Extra dev query (reset=1&seed=… are always added). */
  query: string;
  /** Pause after the first frame before the steps (default 1,500 ms: input is dropped earlier). */
  startDelay?: number;
  steps: Step[];
}

const PLAY: Step[] = ['click', 'quiet'];

export const SCENARIOS: Scenario[] = [
  {
    name: 'boot',
    query: 'boot=1',
    startDelay: 0,
    steps: [{ wait: 950 }, { shot: 'boot' }, 'quiet', { wait: 600 }, { shot: 'menu' }, 'double_click', { wait: 800 }, { expectLog: 'exit' }],
  },
  {
    name: 'betting',
    query: 'boot=0',
    steps: ['quiet', ...PLAY, 'up', 'up', { wait: 700 }, { shot: 'betting' }],
  },
  {
    // A♥ 7♦ (soft 18) against a 10 up.
    name: 'player-turn',
    query: 'boot=0&stack=AH,10S,7D,KC',
    steps: ['quiet', ...PLAY, 'click', 'quiet', { wait: 900 }, { shot: 'player-turn' }],
  },
  {
    // 20 against an ace up: insurance offered.
    name: 'insurance',
    query: 'boot=0&stack=10H,AC,KD,9S',
    steps: ['quiet', ...PLAY, 'click', 'quiet', { wait: 900 }, { shot: 'insurance' }],
  },
  {
    // 8♠ 8♦ against a 10: split, each hand gets its second card.
    name: 'split',
    query: 'boot=0&stack=8S,10C,8D,KH,JH,3H,9C',
    steps: ['quiet', ...PLAY, 'click', 'quiet', 'down', 'down', 'down', { wait: 400 }, 'click', 'quiet', { wait: 900 }, { shot: 'split' }],
  },
  {
    // Re-split to 3 hands (LAYOUT_SPLIT): 8 8 → split, hand 1 draws 8 → split again, hand 1 draws
    // J (18) and stands, hand 2 draws 3 (11) and is to play.
    name: 'split-3',
    query: 'boot=0&stack=8S,10C,8D,KH,8H,JD,3C',
    steps: [
      'quiet', ...PLAY, 'click', 'quiet',
      'down', 'down', 'down', { wait: 400 }, 'click', 'quiet',
      'down', 'down', 'down', { wait: 400 }, 'click', 'quiet',
      'down', { wait: 400 }, 'click', 'quiet', { wait: 900 }, { shot: 'split-3' },
    ],
  },
  {
    // 4 hands: three splits, hand 1 (8 3) doubles to 21, hand 2 (8 9 = 17) is to play.
    name: 'split-4',
    query: 'boot=0&stack=8S,10C,8D,KH,8H,8C,3D,JS,9H',
    steps: [
      'quiet', ...PLAY, 'click', 'quiet',
      'down', 'down', 'down', { wait: 400 }, 'click', 'quiet',
      'down', 'down', 'down', { wait: 400 }, 'click', 'quiet',
      'down', 'down', 'down', { wait: 400 }, 'click', 'quiet',
      'down', 'down', { wait: 400 }, 'click', 'quiet', { wait: 900 }, { shot: 'split-4' },
    ],
  },
  {
    // 19 against 6 + 10 (16): the dealer draws a 2 (18) and the player wins.
    name: 'dealer',
    query: 'boot=0&stack=10H,6D,9C,10S,2H',
    steps: ['quiet', ...PLAY, 'click', 'quiet', 'down', { wait: 400 }, 'click', { wait: 650 }, { shot: 'dealer-turn' }, 'quiet', { wait: 1_500 }, { shot: 'result-win' }],
  },
  {
    // Natural blackjack against a 7 up.
    name: 'blackjack',
    query: 'boot=0&stack=AS,7C,KH,10D',
    steps: ['quiet', ...PLAY, 'click', 'quiet', { wait: 1_200 }, { shot: 'blackjack' }],
  },
  {
    // Five-card 16 (2,3,4,2,5) stands; the dealer (6+10) draws a K and busts: PACK MULE perk,
    // and 95 XP before the round makes it a level up.
    name: 'perk',
    query: 'boot=0&xp=95&stack=2C,6D,3H,10S,4S,2D,5H,KD',
    steps: [
      'quiet', ...PLAY, 'click', 'quiet',
      'click', 'quiet', 'click', 'quiet', 'click', 'quiet',
      'down', { wait: 400 }, 'click', 'quiet', { wait: 2_000 }, { shot: 'level-up' },
      'double_click', 'quiet', 'down', 'down', 'click', 'quiet', { wait: 600 }, { shot: 'perks' },
    ],
  },
  {
    name: 'info',
    query: 'boot=0',
    steps: [
      'quiet', 'down', 'click', 'quiet', { wait: 500 }, { shot: 'stats' }, 'double_click', 'quiet',
      'down', 'down', 'click', 'quiet', { wait: 500 }, { shot: 'help' }, 'double_click', 'quiet',
      'down', 'click', 'quiet', { wait: 500 }, { shot: 'rules' },
    ],
  },
  {
    name: 'broke',
    query: 'boot=0&caps=0',
    steps: ['quiet', ...PLAY, { wait: 900 }, { shot: 'broke' }],
  },
];

/** README gallery: screenshot slug → title per language, in table order. */
export const README_SCREENS: Array<{ slug: string; en: string; es: string }> = [
  { slug: 'boot', en: 'Boot sequence', es: 'Arranque' },
  { slug: 'menu', en: 'Main menu', es: 'Menú principal' },
  { slug: 'betting', en: 'Place your bet', es: 'Apuesta' },
  { slug: 'player-turn', en: 'Your move', es: 'Turno del jugador' },
  { slug: 'insurance', en: 'Insurance', es: 'Seguro' },
  { slug: 'split', en: 'Split hands', es: 'Manos separadas (split)' },
  { slug: 'dealer-turn', en: "Dealer's turn", es: 'Turno del crupier' },
  { slug: 'result-win', en: 'Round won', es: 'Mano ganada' },
  { slug: 'blackjack', en: 'Blackjack!', es: '¡Blackjack!' },
  { slug: 'level-up', en: 'Level up + perk unlocked', es: 'Subida de nivel + perk' },
  { slug: 'perks', en: 'Perks', es: 'Perks' },
  { slug: 'stats', en: 'Stats', es: 'Cifras (estadísticas)' },
  { slug: 'help', en: 'Help', es: 'Ayuda' },
  { slug: 'rules', en: 'Rules', es: 'Reglas' },
  { slug: 'broke', en: 'Out of caps', es: 'Sin chapas' },
];

/** Review contact sheets: the README screens plus the 3- and 4-hand split states. */
export const REVIEW_SCREENS: Array<{ slug: string }> = [...README_SCREENS, { slug: 'split-3' }, { slug: 'split-4' }];
