import { it, expect } from 'vitest';
import { newGame, reduce, moves, type Move } from '../../../src/domain/game';
import { stackShoe } from '../../../src/domain/shoe';
import { seededRng } from '../../../src/domain/rng';
import { cards } from './helpers';

function play(stack: string, sequence: Move[], balance = 1000) {
  const rng = seededRng(12);
  let game = newGame(rng, balance);
  game.shoe = stackShoe(game.shoe, cards(stack));
  for (const move of sequence) {
    expect(moves(game)).toContain(move);
    game = reduce(game, move, rng);
  }
  while (game.round?.phase === 'dealer') game = reduce(game, 'reveal', rng);
  return game;
}
it.each([
  ['AS 6D KH 8C', 1015],
  ['AS AC TH JD', 1000],
  ['9C AD KH JS', 990],
])('settles naturals without insurance %s', (stack, balance) => {
  const g = play(stack, ['deal']);
  expect(g.balance).toBe(balance);
  expect(g.stats.hands).toBe(1);
  expect(g.round?.dealer).toHaveLength(2);
});
it('counts two split hands once each and preserves the base bet', () => {
  const g = play('8S TH 8H 8C AD 9H', ['deal', 'split', 'stand', 'stand']);
  expect(g.balance).toBe(1000);
  expect(g.stats).toMatchObject({ hands: 2, wins: 1, losses: 1 });
  expect(g.bet).toBe(10);
});
it('returns only the tied stake on a push and a loss', () => {
  const g = play('8S TH 8H 8C KD 9H', ['deal', 'split', 'stand', 'stand']);
  expect(g.balance).toBe(990);
  expect(g.stats).toMatchObject({ hands: 2, pushes: 1, losses: 1 });
});
it('pays split aces as regular hands and stops after one extra card', () => {
  const g = play('AS TH AD 7S KC JD', ['deal', 'split']);
  expect(g.balance).toBe(1020);
  expect(g.stats.blackjacks).toBe(0);
});
it('doubles after a split and never repeats double or split stakes', () => {
  const g = play('5S TH 5D 7S 6D KC 5H 9S', [20, 'deal', 'split', 'double', 'double']);
  expect(g.balance).toBe(1080);
  expect(g.bet).toBe(20);
});
it('omits double and split below the required balance', () => {
  expect(moves(play('5S TH 5D 7S', ['deal'], 10))).toEqual(['hit', 'stand']);
});
it('repeats only affordable bets, refuses illegal inputs and refills exactly once', () => {
  const g = play('5S TH 5D 7S', [100, 'deal', 'stand'], 139);
  expect(g.bet).toBe(20);
  expect(moves(g)).toEqual([10, 20, 'deal']);
  const low = play('5S TH 5D 7S', ['deal', 'stand'], 15);
  expect(moves(low)).toEqual(['refill']);
  const rng = seededRng(1);
  const added = reduce(low, 'refill', rng);
  expect(added.balance).toBe(1005);
  expect(added.stats).toMatchObject({ hands: 1, losses: 1, refills: 1 });
  expect(reduce(added, 'refill', rng)).toBe(added);
  expect(reduce(added, 'reveal', rng)).toBe(added);
});
