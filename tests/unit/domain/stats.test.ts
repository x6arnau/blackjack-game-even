import { describe, expect, it } from 'vitest';
import { applyRefill, applyRound, emptyStats } from '../../../src/domain/stats';
import { hand, summary } from './helpers';

describe('stats', () => {
  it('counts per-hand outcomes', () => {
    let s = emptyStats(1000);
    s = applyRound(s, summary(100, [hand('win', { doubled: true }), hand('bust'), hand('push'), hand('lose')], { dealerBust: false }));
    s = applyRound(s, summary(150, [hand('blackjack')]));
    s = applyRound(s, summary(-50, [hand('surrender')]));
    s = applyRound(s, summary(0, [hand('lose')], { insurancePaid: true, dealerBust: true }));
    expect(s).toMatchObject({
      roundsPlayed: 4,
      handsPlayed: 7,
      wins: 2,
      losses: 3,
      pushes: 1,
      blackjacks: 1,
      surrenders: 1,
      busts: 1,
      dealerBusts: 1,
      doublesWon: 1,
      splits: 3,
      insuranceWins: 1,
      biggestWin: 150,
    });
  });

  it('streaks: wins extend, losses break, pushes do neither', () => {
    let s = emptyStats();
    const win = summary(10, [hand('win')]);
    const loss = summary(-10, [hand('lose')]);
    const push = summary(0, [hand('push')]);
    s = applyRound(s, win);
    s = applyRound(s, win);
    expect(s.currentStreak).toBe(2);
    s = applyRound(s, push);
    expect(s.currentStreak).toBe(2);
    expect(s.lossStreak).toBe(0);
    s = applyRound(s, win);
    expect(s.currentStreak).toBe(3);
    expect(s.bestStreak).toBe(3);
    s = applyRound(s, loss);
    expect(s.currentStreak).toBe(0);
    expect(s.lossStreak).toBe(1);
    s = applyRound(s, push);
    s = applyRound(s, loss);
    expect(s.lossStreak).toBe(2);
    s = applyRound(s, win);
    expect(s.lossStreak).toBe(0);
    expect(s.currentStreak).toBe(1);
    expect(s.bestStreak).toBe(3);
  });

  it('net of a split round decides the streak, not the hands', () => {
    const s = applyRound(emptyStats(), summary(-100, [hand('win'), hand('lose'), hand('lose')]));
    expect(s.currentStreak).toBe(0);
    expect(s.lossStreak).toBe(1);
  });

  it('peak caps and refills', () => {
    let s = emptyStats(1000);
    s = applyRound(s, summary(500, [hand('win')], { capsAfter: 1500 }));
    s = applyRound(s, summary(-500, [hand('lose')], { capsAfter: 1000 }));
    expect(s.peakCaps).toBe(1500);
    s = applyRefill(s, 1000);
    expect(s.refills).toBe(1);
    expect(s.peakCaps).toBe(1500);
  });

  it('applyRound does not mutate its input', () => {
    const s = emptyStats();
    applyRound(s, summary(10, [hand('win')]));
    expect(s).toEqual(emptyStats());
  });
});
