export const BETS = [10, 20, 50, 100, 200, 500] as const;
export const START = 1000;
export const DECKS = 6;
export const CUT = 0.75;

export function affordable(balance: number) {
  return BETS.filter((bet) => bet <= balance);
}
