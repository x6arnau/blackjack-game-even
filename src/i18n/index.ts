import type { Lang, Snapshot } from '../store/game-store';
import { profit, type Round } from '../domain/round';

const en = {
  hit: 'Hit',
  stand: 'Stand',
  double: 'Double',
  split: 'Split',
  deal: 'Deal',
  refill: 'Refill +1,000',
  home: 'Home',
  stats: 'Statistics',
  settings: 'Settings',
  balance: 'Balance',
  bet: 'Bet',
  next: 'Next bet',
  choose: 'Place your bet',
  dealer: 'Dealer',
  player: 'Your hand',
  turn: 'Your turn',
  hand: 'Hand',
  connect: 'Connect your G2 to play',
  connected: 'G2 connected',
  paused: 'Game paused',
  won: 'You win',
  loss: 'You lose',
  push: 'Push',
  blackjack: 'Blackjack',
  broke: 'Not enough chips',
  instructions: 'Swipe to choose · Tap to deal',
  again: 'Tap to deal',
  free: 'Free refill',
  unsaved: 'Unable to save progress',
  chips: 'chips',
  win: 'Win',
  lost: 'Loss',
  reset: 'Reset game',
};
const es: typeof en = {
  hit: 'Pedir',
  stand: 'Plantarse',
  double: 'Doblar',
  split: 'Dividir',
  deal: 'Repartir',
  refill: 'Recargar +1.000',
  home: 'Inicio',
  stats: 'Estadísticas',
  settings: 'Ajustes',
  balance: 'Saldo',
  bet: 'Apuesta',
  next: 'Próxima apuesta',
  choose: 'Elige tu apuesta',
  dealer: 'Crupier',
  player: 'Tu mano',
  turn: 'Tu turno',
  hand: 'Mano',
  connect: 'Conecta tus G2 para jugar',
  connected: 'G2 conectadas',
  paused: 'Partida en pausa',
  won: 'Ganas',
  loss: 'Pierdes',
  push: 'Empate',
  blackjack: 'Blackjack',
  broke: 'Faltan fichas',
  instructions: 'Desliza para elegir · Toca para repartir',
  again: 'Toca para repartir',
  free: 'Recarga gratis',
  unsaved: 'No se pudo guardar la partida',
  chips: 'fichas',
  win: 'Victoria',
  lost: 'Derrota',
  reset: 'Reiniciar partida',
};
export const labels = (lang: Lang) => (lang === 'es' ? es : en);
export const number = (n: number, lang: Lang) =>
  n.toLocaleString('en-US').replaceAll(',', lang === 'es' ? '.' : ',');

export function result(r: Round, lang: Lang) {
  const t = labels(lang);
  const net = profit(r);
  const name = r.hands[0].outcome === 'blackjack' ? t.blackjack : net > 0 ? t.won : net < 0 ? t.loss : t.push;
  return name + (net === 0 ? '' : ' ' + (net > 0 ? '+' : '') + number(net, lang));
}

export function status({ game: g, lang, connected }: Snapshot) {
  const t = labels(lang);
  if (!connected) return t.connect;
  if (g.round?.phase === 'player') return t.turn;
  if (g.round?.phase === 'dealer') return t.dealer;
  if (g.round) return result(g.round, lang);
  return g.balance < 10 ? t.broke : t.choose;
}
