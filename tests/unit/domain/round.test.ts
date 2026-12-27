import { it, expect } from 'vitest';
import { newGame, reduce, moves } from '../../../src/domain/game';
import { seededRng } from '../../../src/domain/rng';
import { stackShoe } from '../../../src/domain/shoe';
import { cards } from './helpers';

it('stands on soft 17 and never reveals or settles twice', () => {
  const rng = seededRng(2),
    g = newGame(rng);
  g.shoe = stackShoe(g.shoe, cards('8H AS 6C 6H 5H 4S'));
  const player = reduce(g, 'deal', rng);
  const hit = reduce(player, 'hit', rng);
  expect(player.round?.hands[0].cards).toHaveLength(2);
  expect(moves(hit)).toEqual(['hit', 'stand']);
  const dealer = reduce(hit, 'stand', rng);
  expect(moves(dealer)).toEqual([]);
  const done = reduce(dealer, 'reveal', rng);
  expect(done.balance).toBe(1010);
  expect(done.round?.dealer).toHaveLength(2);
  expect(reduce(done, 'reveal', rng)).toBe(done);
});
it('never offers a second split, even with matching ranks', () => {
  const rng = seededRng(2),
    g = newGame(rng);
  g.shoe = stackShoe(g.shoe, cards('8H 9S 8C 6H 8D 8S'));
  const split = reduce(reduce(g, 'deal', rng), 'split', rng);
  expect(moves(split)).toEqual(['hit', 'stand', 'double']);
  expect(reduce(split, 'split', rng)).toBe(split);
  expect(moves(reduce(split, 'stand', rng))).not.toContain('split');
});
it('draws one dealer card per step and skips the draw on a bust', () => {
  const rng = seededRng(2),
    g = newGame(rng);
  g.shoe = stackShoe(g.shoe, cards('KH 3S 8C 2H 6D 8S'));
  const player = reduce(g, 'deal', rng);
  const dealer = reduce(player, 'stand', rng);
  expect(reduce(dealer, 'reveal', rng).round?.dealer).toHaveLength(3);
  const bust = reduce(reduce(player, 'hit', rng), 'reveal', rng);
  expect(bust.round?.dealer).toHaveLength(2);
  expect(bust.balance).toBe(990);
});
