// Round rules driven through the reducer with stacked shoes.
// Stack order: player, dealer up, player, dealer hole, then hits / split cards / dealer draws.
import { describe, expect, it } from 'vitest';
import { evaluate } from '../../../src/domain/hand';
import { legalActions } from '../../../src/domain/round';
import { reduce } from '../../../src/domain/game';
import { DEAL, DOUBLE, HIT, INS_NO, INS_YES, play, setup, SPLIT, STAND, summaryOf, SURRENDER, type Table } from './helpers';

function round(t: Table) {
  const r = t.state.round;
  if (!r) throw new Error('no round');
  return r;
}

function legal(t: Table) {
  return legalActions(round(t), t.state.caps);
}

describe('dealer play', () => {
  it('S17: dealer stands on soft 17', () => {
    const t = play(setup('10S 6H 9D AC 4S'), DEAL, STAND);
    expect(round(t).dealer).toHaveLength(2);
    expect(evaluate(round(t).dealer)).toMatchObject({ total: 17, soft: true });
    expect(round(t).hands[0].outcome).toBe('win');
    expect(t.state.caps).toBe(1100);
  });

  it('H17: dealer hits soft 17', () => {
    const t = play(setup('10S 6H 9D AC 4S', { rules: { hitSoft17: true } }), DEAL, STAND);
    expect(round(t).dealer).toHaveLength(3);
    expect(summaryOf(t).dealerTotal).toBe(21);
    expect(summaryOf(t).dealerDrawCount).toBe(1);
    expect(round(t).hands[0].outcome).toBe('lose');
    expect(t.state.caps).toBe(900);
  });

  it('dealer draws to 17 and can bust', () => {
    const t = play(setup('10S 6H 8D 5C 3S KD'), DEAL, STAND);
    // 6 + 5 = 11, +3 = 14, +K = 24 bust
    expect(round(t).dealer).toHaveLength(4);
    expect(summaryOf(t).dealerBust).toBe(true);
    expect(summaryOf(t).dealerDrawCount).toBe(2);
    expect(round(t).hands[0].outcome).toBe('win');
  });

  it('all hands bust: dealer reveals but does not draw', () => {
    const t = play(setup('10S 6H 6D 5C 10D 9S'), DEAL, HIT);
    expect(round(t).phase).toBe('settled');
    expect(round(t).dealer).toHaveLength(2);
    expect(summaryOf(t).dealerDrawCount).toBe(0);
    expect(round(t).hands[0].outcome).toBe('bust');
    expect(t.state.caps).toBe(900);
  });

  it('all split hands bust: dealer does not draw', () => {
    const t = play(setup('8S 6H 8D 5C 10S 10D 10H 10C 9S'), DEAL, SPLIT, HIT, HIT);
    // h1 8S+10S=18, hit 10D bust; h2 8D+10H=18, hit 10C bust
    expect(round(t).hands.map((h) => h.outcome)).toEqual(['bust', 'bust']);
    expect(round(t).dealer).toHaveLength(2);
    expect(t.state.caps).toBe(800);
  });

  it('surrendered hand: dealer does not draw', () => {
    const t = play(setup('10S 9H 6D 4C 9S'), DEAL, SURRENDER);
    expect(round(t).dealer).toHaveLength(2);
  });
});

describe('peek and insurance', () => {
  it('10 up + ace hole settles immediately without insurance', () => {
    const t = play(setup('9S KH 7D AC'), DEAL);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.insurance.offered).toBe(false);
    expect(r.dealerBlackjack).toBe(true);
    expect(r.hands[0].outcome).toBe('lose');
    expect(t.state.caps).toBe(900);
  });

  it('10 up without blackjack continues to the player turn', () => {
    const t = play(setup('9S KH 7D 8C'), DEAL);
    expect(round(t).phase).toBe('player');
    expect(round(t).dealerBlackjack).toBe(false);
    expect(round(t).insurance.offered).toBe(false);
  });

  it('ace up offers insurance; it pays 2:1 against a dealer blackjack', () => {
    let t = play(setup('10S AH 9D KC'), DEAL);
    expect(round(t).phase).toBe('insurance');
    expect(round(t).insurance.offered).toBe(true);
    expect(legal(t)).toEqual([]);
    expect(t.state.caps).toBe(900);
    t = play(t, INS_YES);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.insurance).toMatchObject({ decided: true, taken: true, bet: 50, returned: 150 });
    expect(r.hands[0].outcome).toBe('lose');
    expect(t.state.caps).toBe(1000);
    const s = summaryOf(t);
    expect(s.insurancePaid).toBe(true);
    expect(s.net).toBe(0);
    expect(s.totalBet).toBe(150);
  });

  it('declined insurance against a dealer blackjack loses the bet', () => {
    const t = play(setup('10S AH 9D KC'), DEAL, INS_NO);
    expect(round(t).insurance).toMatchObject({ taken: false, bet: 0, returned: 0 });
    expect(t.state.caps).toBe(900);
  });

  it('insurance is lost when the dealer has no blackjack, then play continues', () => {
    let t = play(setup('10S AH 9D 7C'), DEAL, INS_YES);
    expect(round(t).phase).toBe('player');
    expect(t.state.caps).toBe(850);
    t = play(t, STAND);
    expect(round(t).insurance.returned).toBe(0);
    expect(round(t).hands[0].outcome).toBe('win'); // 19 vs soft 18
    expect(t.state.caps).toBe(1050);
    expect(summaryOf(t).net).toBe(50);
  });

  it('even money with a player blackjack vs dealer blackjack', () => {
    const t = play(setup('AS AH KD KC'), DEAL);
    expect(round(t).phase).toBe('insurance');
    const t2 = play(t, INS_YES);
    expect(round(t2).hands[0].outcome).toBe('push');
    expect(t2.state.caps).toBe(1100); // 1:1 on the bet
  });

  it('even money with a player blackjack and no dealer blackjack also pays 1:1', () => {
    const t = play(setup('AS AH KD 7C'), DEAL, INS_YES);
    expect(round(t).hands[0].outcome).toBe('blackjack');
    expect(round(t).dealer).toHaveLength(2);
    expect(t.state.caps).toBe(1100);
    const declined = play(setup('AS AH KD 7C'), DEAL, INS_NO);
    expect(declined.state.caps).toBe(1150);
  });

  it('insurance is not offered when unaffordable', () => {
    const t = play(setup('10S AH 9D 7C', { caps: 100, bet: 100 }), DEAL);
    expect(round(t).insurance.offered).toBe(false);
    expect(round(t).phase).toBe('player');
    expect(t.state.caps).toBe(0);
  });

  it('insurance is not offered when disabled, but the dealer still peeks', () => {
    const t = play(setup('10S AH 9D KC', { rules: { insurance: false } }), DEAL);
    expect(round(t).insurance.offered).toBe(false);
    expect(round(t).phase).toBe('settled');
    expect(round(t).dealerBlackjack).toBe(true);
  });

  it('insurance with the exact remaining caps', () => {
    const t = play(setup('10S AH 9D KC', { caps: 150, bet: 100 }), DEAL, INS_YES);
    expect(t.state.caps).toBe(150);
  });
});

describe('blackjack payouts', () => {
  it('natural pays 3:2 without a dealer draw', () => {
    const t = play(setup('AS 5H KD 6C 10S'), DEAL);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.dealer).toHaveLength(2);
    expect(r.hands[0]).toMatchObject({ outcome: 'blackjack', returned: 250 });
    expect(t.state.caps).toBe(1150);
    expect(summaryOf(t).playerBlackjack).toBe(true);
    expect(summaryOf(t).dealerDrawCount).toBe(0);
  });

  it('natural vs 10-up without dealer blackjack pays 3:2 immediately', () => {
    const t = play(setup('AS KH KD 7C'), DEAL);
    expect(round(t).hands[0].outcome).toBe('blackjack');
    expect(t.state.caps).toBe(1150);
  });

  it('blackjack vs dealer blackjack is a push', () => {
    const t = play(setup('AS KH KD AC'), DEAL);
    expect(round(t).hands[0].outcome).toBe('push');
    expect(t.state.caps).toBe(1000);
  });

  it('6:5 payout floors to whole caps', () => {
    const t = play(setup('AS 5H KD 6C', { rules: { blackjackPayout: 1.2 }, bet: 50 }), DEAL);
    expect(round(t).hands[0].returned).toBe(110);
  });
});

describe('surrender', () => {
  it('only on the first decision of an unsplit two-card hand, returning half', () => {
    let t = play(setup('10S 9H 6D 8C 9S'), DEAL);
    expect(legal(t)).toContain('surrender');
    t = play(t, SURRENDER);
    expect(round(t).hands[0]).toMatchObject({ outcome: 'surrender', returned: 50 });
    expect(t.state.caps).toBe(950);
    expect(summaryOf(t).net).toBe(-50);
  });

  it('is not offered after a hit', () => {
    const t = play(setup('10S 9H 2D 8C 3S 9S'), DEAL, HIT);
    expect(round(t).phase).toBe('player');
    expect(legal(t)).not.toContain('surrender');
    const res = reduce(t.state, { type: 'action', action: 'surrender' }, t.rng);
    expect(res.error).toBe('illegal-action');
    expect(res.state).toBe(t.state);
  });

  it('is not offered after a split', () => {
    const t = play(setup('8S 9H 8D 8C 3S'), DEAL, SPLIT);
    expect(legal(t)).not.toContain('surrender');
  });

  it('is not offered when lateSurrender is off', () => {
    const t = play(setup('10S 9H 6D 8C', { rules: { lateSurrender: false } }), DEAL);
    expect(legal(t)).not.toContain('surrender');
  });
});

describe('double', () => {
  it('takes exactly one card, doubles the bet and stands', () => {
    const t = play(setup('5S 9H 6D 8C 3S 10D'), DEAL, DOUBLE);
    const h = round(t).hands[0];
    expect(h.cards).toHaveLength(3);
    expect(h).toMatchObject({ doubled: true, bet: 200, stood: true });
    // 14 vs dealer 17 -> lose
    expect(h.outcome).toBe('lose');
    expect(t.state.caps).toBe(800);
  });

  it('a winning double pays on the doubled stake', () => {
    const t = play(setup('5S 9H 6D 8C 10S'), DEAL, DOUBLE);
    expect(round(t).hands[0]).toMatchObject({ outcome: 'win', returned: 400 });
    expect(t.state.caps).toBe(1200);
  });

  it('requires affordability', () => {
    const t = play(setup('5S 9H 6D 8C 10S', { caps: 150, bet: 100 }), DEAL);
    expect(legal(t)).not.toContain('double');
    const res = reduce(t.state, { type: 'action', action: 'double' }, t.rng);
    expect(res.error).toBe('illegal-action');
    expect(res.state).toBe(t.state);
  });

  it('only on two cards', () => {
    const t = play(setup('2S 9H 3D 8C 2H 10S'), DEAL, HIT);
    expect(legal(t)).not.toContain('double');
  });

  it('DAS on: double allowed after split', () => {
    const t = play(setup('8S 9H 8D 7C 3S 3H'), DEAL, SPLIT);
    expect(round(t).hands[0].cards).toHaveLength(2);
    expect(legal(t)).toContain('double');
  });

  it('DAS off: no double after split', () => {
    const t = play(setup('8S 9H 8D 7C 3S 3H', { rules: { das: false } }), DEAL, SPLIT);
    expect(legal(t)).not.toContain('double');
    expect(legal(t)).toContain('hit');
  });
});

describe('split', () => {
  it('splits by rank: K+Q not splittable, K+K splittable', () => {
    expect(legal(play(setup('KS 9H QD 7C'), DEAL))).not.toContain('split');
    expect(legal(play(setup('KS 9H KD 7C'), DEAL))).toContain('split');
  });

  it('requires affordability', () => {
    const t = play(setup('8S 9H 8D 7C', { caps: 150, bet: 100 }), DEAL);
    expect(legal(t)).not.toContain('split');
  });

  it('up to 4 hands', () => {
    let t = play(setup('8S 9H 8D 7C 8H 8C 8S 10D 10H 10C 10S'), DEAL, SPLIT);
    expect(round(t).hands).toHaveLength(2);
    expect(round(t).hands[0].cards).toHaveLength(2); // 8S 8H
    expect(legal(t)).toContain('split');
    t = play(t, SPLIT);
    expect(round(t).hands).toHaveLength(3);
    t = play(t, SPLIT);
    expect(round(t).hands).toHaveLength(4);
    expect(legal(t)).not.toContain('split'); // 8+8 again but max hands reached
    expect(t.state.caps).toBe(600);
    t = play(t, STAND, STAND, STAND, STAND);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.hands.map((h) => evaluate(h.cards).total)).toEqual([16, 18, 18, 18]);
    expect(summaryOf(t).dealerBust).toBe(true);
    expect(r.hands.every((h) => h.outcome === 'win')).toBe(true);
    expect(t.state.caps).toBe(1400);
    expect(summaryOf(t).split).toBe(true);
  });

  it('maxHands limits splitting', () => {
    const t = play(setup('8S 9H 8D 7C 8H', { rules: { maxHands: 2 } }), DEAL, SPLIT);
    expect(legal(t)).not.toContain('split');
    const none = play(setup('8S 9H 8D 7C', { rules: { maxHands: 1 } }), DEAL);
    expect(legal(none)).not.toContain('split');
  });

  it('split aces get one card each and stand; 21 after split pays 1:1', () => {
    const t = play(setup('AS 9H AD 7C 10S 9D 10C'), DEAL, SPLIT);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.hands.map((h) => h.cards.length)).toEqual([2, 2]);
    expect(r.hands[0]).toMatchObject({ outcome: 'win', returned: 200 }); // A+10 = 21, not blackjack
    expect(r.hands[1]).toMatchObject({ outcome: 'win', returned: 200 });
    expect(summaryOf(t).playerBlackjack).toBe(false);
    expect(t.state.caps).toBe(1200);
  });

  it('split aces cannot be resplit by default', () => {
    const t = play(setup('AS 9H AD 7C AH 5S 10C'), DEAL, SPLIT);
    const r = round(t);
    expect(r.phase).toBe('settled');
    expect(r.hands).toHaveLength(2);
    expect(evaluate(r.hands[0].cards).total).toBe(12);
  });

  it('split aces can be resplit when resplitAces is on (but not hit)', () => {
    const t = play(setup('AS 9H AD 7C AH 5S', { rules: { resplitAces: true } }), DEAL, SPLIT);
    expect(round(t).phase).toBe('player');
    expect(legal(t)).toEqual(['stand', 'split']);
  });

  it('split aces can be hit when hitSplitAces is on', () => {
    const t = play(setup('AS 9H AD 7C 5H 5S', { rules: { hitSplitAces: true } }), DEAL, SPLIT);
    expect(round(t).phase).toBe('player');
    expect(legal(t)).toContain('hit');
  });

  it('21 after split (non-aces) pays 1:1 and auto-stands', () => {
    let t = play(setup('10S 9H 10D 7C AS 9S 2S'), DEAL, SPLIT);
    // h1 10S+AS = 21 auto-stands, h2 10D+9S = 19 active
    expect(round(t).active).toBe(1);
    expect(round(t).hands[0].stood).toBe(true);
    t = play(t, STAND);
    const r = round(t);
    // dealer 16 + 2 = 18
    expect(r.hands[0]).toMatchObject({ outcome: 'win', returned: 200 });
    expect(r.hands[1]).toMatchObject({ outcome: 'win', returned: 200 });
  });

  it('second split card is dealt when the hand becomes active', () => {
    let t = play(setup('8S 9H 8D 7C 3S 10S 5D'), DEAL, SPLIT);
    expect(round(t).hands[1].cards).toHaveLength(1);
    t = play(t, STAND);
    expect(round(t).active).toBe(1);
    expect(round(t).hands[1].cards).toHaveLength(2);
  });
});

describe('auto-advance', () => {
  it('a hit to 21 stands automatically', () => {
    const t = play(setup('5S 9H 6D 8C 10S'), DEAL, HIT);
    expect(round(t).phase).toBe('settled');
    expect(evaluate(round(t).hands[0].cards).total).toBe(21);
  });

  it('a bust moves to the next hand', () => {
    const t = play(setup('8S 9H 8D 7C 6S 10D 10H 10C 10S'), DEAL, SPLIT, HIT);
    // h1 8+6=14, hit 10 -> 24 bust; h2 active with 8+10
    expect(round(t).hands[0].outcome).toBeUndefined();
    expect(round(t).active).toBe(1);
    expect(round(t).phase).toBe('player');
  });

  it('legal actions are always hit/stand for an active hand', () => {
    const t = play(setup('2S 9H 3D 7C 2H 2D'), DEAL, HIT, HIT);
    expect(legal(t)).toEqual(['hit', 'stand']);
  });
});
