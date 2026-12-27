import type { Suit } from '../../domain/cards';

// Normalized coordinates, -1 to 1. Reflect around the vertical axis so both
// lobes stay symmetrical when a long hand leaves just a few pixels per suit.
export function insideSuit(suit: Suit, x: number, y: number): boolean {
  const u = Math.abs(x);
  const circle = (cx: number, cy: number, r: number) => (u - cx) ** 2 + (y - cy) ** 2 <= r * r;
  const stem = y >= 0 && y <= 1 && u < 0.1 + 0.28 * y ** 3;
  switch (suit) {
    case 'D':
      return u / 0.8 + Math.abs(y) <= 1;
    case 'C':
      return stem || circle(0, -0.5, 0.49) || circle(0.52, 0.13, 0.47);
    case 'H':
      return circle(0.46, -0.41, 0.53) || (y >= -0.14 && u <= 0.8 * (1 - y));
    case 'S':
      return stem || circle(0.45, 0.08, 0.47) || (y <= 0 && u <= 0.94 * (1 + y));
  }
}
