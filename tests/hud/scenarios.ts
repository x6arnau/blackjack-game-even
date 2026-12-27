import type { InputAction } from './lib/automation';

export type Step = InputAction | { wait: number } | 'quiet' | { shot: string } | { expectLog: string };
export interface Scenario {
  name: string;
  query: string;
  startDelay?: number;
  steps: Step[];
}

const shot = (name: string): Step => ({ shot: name });
const wait = { wait: 900 };
export const SCENARIOS: Scenario[] = [
  {
    name: 'table',
    query: 'stack=8S,10H,6D,8H,5C',
    steps: [
      'quiet',
      shot('betting'),
      'up',
      wait,
      'down',
      wait,
      'click',
      wait,
      shot('player-turn'),
      // Cycle three actions twelve times within a minute, returning to Hit.
      ...Array<Step>(36).fill('down'),
      wait,
      'click',
      wait,
      shot('nineteen'),
      'down',
      wait,
      'click',
      { wait: 1500 },
      shot('result-win'),
      'click',
      wait,
      { expectLog: 'screen=table:(player|dealer)' },
      'double_click',
      { expectLog: 'exit dialog' },
    ],
  },
  {
    name: 'split',
    query: 'stack=JH,KD,JS,8H,4C,9C,6D',
    steps: [
      'quiet',
      'click',
      wait,
      shot('pair'),
      'up',
      wait,
      'click',
      { wait: 1800 },
      shot('split'),
      'down',
      wait,
      'click',
      wait,
      shot('second'),
    ],
  },
  {
    name: 'natural',
    query: 'stack=AS,10H,KH,9D',
    steps: ['quiet', 'click', { wait: 1700 }, shot('blackjack')],
  },
  {
    name: 'refill',
    query: 'balance=5',
    steps: ['quiet', shot('refill'), 'click', wait, shot('refilled'), { expectLog: 'screen=table:betting' }],
  },
];
export const README_SCREENS = [
  { slug: 'betting', en: 'Choose a stake', es: 'Elegir apuesta' },
  { slug: 'player-turn', en: 'Your turn', es: 'Tu turno' },
  { slug: 'nineteen', en: 'After a hit', es: 'Tras pedir' },
  { slug: 'pair', en: 'Pair', es: 'Pareja' },
  { slug: 'split', en: 'Split hands', es: 'Dividir' },
  { slug: 'second', en: 'Second hand', es: 'Segunda mano' },
  { slug: 'result-win', en: 'Result and replay', es: 'Resultado y nueva mano' },
  { slug: 'blackjack', en: 'Blackjack', es: 'Blackjack' },
  { slug: 'refill', en: 'Free refill', es: 'Recarga gratis' },
];
export const REVIEW_SCREENS = README_SCREENS;
