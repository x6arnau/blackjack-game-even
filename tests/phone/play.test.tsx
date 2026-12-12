// PLAY tab: bankroll, bet, level / XP, hand-in-progress state and the play-money disclaimer, all
// read live from the shared store.
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeStore, renderApp } from './helpers';

describe('phone PLAY', () => {
  it('shows the caps and bet from the store, level 1 and the play-money disclaimer', () => {
    const store = makeStore();
    store.devSetCaps(1250);
    renderApp({ store });
    expect(screen.getByRole('heading', { level: 1, name: 'Play' })).toBeTruthy();
    expect(screen.getByTestId('caps').textContent).toBe('1,250');
    expect(screen.getByTestId('bet').textContent).toBe('10');
    expect(screen.getByTestId('level').textContent).toBe('Level 1');
    expect(screen.getByRole('progressbar', { name: 'Progress to level 2' }).getAttribute('aria-valuemax')).toBe('100');
    expect(screen.getByTestId('disclaimer').textContent).toBe('Play money only — caps have no real value and cannot be bought or cashed out.');
    expect(screen.getByTestId('table-status').textContent).toContain('No hand in progress');
    expect(screen.getByText(/Open Wasteland 21 from the Even app/)).toBeTruthy();
  });

  it('follows the store live: a deal on the glasses shows a hand in progress', () => {
    const { store } = renderApp();
    act(() => {
      store.dispatch({ type: 'stepBet', dir: 1 });
      store.dispatch({ type: 'deal' });
    });
    const round = store.getSnapshot().round;
    if (round && round.phase !== 'settled') {
      expect(screen.getByTestId('table-status').textContent).toMatch(/Hand in progress/);
    } else {
      expect(screen.getByTestId('table-status').textContent).toContain('No hand in progress');
    }
    expect(screen.getByTestId('caps').textContent).toBe(store.getSnapshot().caps.toLocaleString('en-US'));
    expect(screen.getByTestId('bet').textContent).toBe('20');
  });

  it('says how to scavenge when the bankroll is empty', () => {
    const store = makeStore();
    store.devSetCaps(0);
    renderApp({ store });
    expect(screen.getByTestId('table-status').textContent).toBe('Out of caps. Tap on the glasses to scavenge 1,000 free caps.');
  });

  it('tab bar: one current tab, switching moves focus to the new title', () => {
    renderApp();
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeTruthy();
    expect(screen.getByTestId('tab-play').getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByTestId('tab-help'));
    expect(screen.getByTestId('tab-play').getAttribute('aria-current')).toBeNull();
    expect(screen.getByTestId('tab-help').getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Help' }));
  });
});
