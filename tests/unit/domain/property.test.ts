import { expect, it } from 'vitest';
import { newGame, reduce, moves } from '../../../src/domain/game';
import { profit } from '../../../src/domain/round';
import { seededRng } from '../../../src/domain/rng';

it('conserves chips and hand counts across 2000 random rounds', () => {
  const rng = seededRng(42);
  let g = newGame(rng);
  for (let i = 0; i < 2000; i++) {
    if (g.balance < 10) g = reduce(g, 'refill', rng);
    const before = g;
    g = reduce(g, 'deal', rng);
    let steps = 0;
    while (g.round?.phase !== 'settled') {
      const allowed = moves(g);
      g = reduce(g, allowed.length ? allowed[rng.int(allowed.length)] : 'reveal', rng);
      if (++steps > 50 || g.balance < 0) throw Error('Round invariant failed');
    }
    expect(g.balance).toBe(before.balance + profit(g.round));
    expect(g.round.hands.length).toBeLessThanOrEqual(2);
    expect(g.stats.hands).toBe(g.stats.losses + g.stats.pushes + g.stats.wins);
  }
});
