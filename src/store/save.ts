import { isCard } from '../domain/cards';
import { initialStats, type Game } from '../domain/game';
import { BETS, DECKS } from '../domain/rules';
import { readKey, writeKey, type StorageBackend } from './storage';

const count = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;
const cards = (a: unknown, min: number) => Array.isArray(a) && a.length >= min && a.every(isCard);

function valid(g: Game) {
  if (!count(g.balance) || !BETS.some((b) => b === g.bet)) return false;
  const { shoe, stats, round } = g;
  if (!stats || !Object.keys(initialStats).every((k) => count(stats[k as keyof typeof stats]))) return false;
  if (
    !shoe ||
    !cards(shoe.cards, 1) ||
    shoe.cards.length > DECKS * 52 ||
    !count(shoe.pos) ||
    shoe.pos > shoe.cards.length ||
    !count(shoe.cut) ||
    shoe.cut > shoe.cards.length
  )
    return false;
  if (!round || round.phase === 'settled') {
    if (g.balance >= BETS[0] && g.bet > g.balance) return false;
  }
  if (round === null) return true;
  if (
    !['player', 'dealer', 'settled'].includes(round.phase) ||
    !cards(round.dealer, 2) ||
    !Array.isArray(round.hands) ||
    ![1, 2].includes(round.hands.length) ||
    !count(round.active) ||
    !round.hands[round.active]
  )
    return false;
  return round.hands.every(
    (h, i) =>
      h &&
      cards(h.cards, i <= round.active ? 2 : 1) &&
      BETS.some((b) => b === h.stake || b * 2 === h.stake) &&
      (round.phase === 'settled'
        ? ['win', 'loss', 'push', 'blackjack'].includes(h.outcome ?? '')
        : !h.outcome),
  );
}

export function loadGame(storage: StorageBackend): Game | null {
  const raw = readKey(storage, 'game');
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw);
    if (data.version === 1 && valid(data.game)) return data.game;
  } catch {
    /* preserve malformed saves below */
  }
  writeKey(storage, 'corrupt', raw);
  return null;
}
