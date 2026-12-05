// HELP tab: the glasses controls table and the rules summary, which follows the rule settings.
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { payoutOdds } from '../../src/phone/help';
import { makeStore, renderApp } from './helpers';

describe('phone HELP', () => {
  it('lists every glasses gesture', () => {
    renderApp({ tab: 'help' });
    const table = screen.getByRole('table', { name: 'Glasses controls' });
    for (const gesture of ['Swipe up / down', 'Tap', 'Double tap', 'Long press', 'Tap, then press and hold']) {
      expect(within(table).getByRole('rowheader', { name: gesture })).toBeTruthy();
    }
  });

  it('summarises the current rules (defaults, then overrides)', () => {
    const store = makeStore();
    const { unmount } = renderApp({ store, tab: 'help' });
    const rules = () => screen.getByTestId('rules').textContent ?? '';
    expect(rules()).toContain('6 decks');
    expect(rules()).toContain('stands on soft 17');
    expect(rules()).toContain('pays 3:2');
    expect(rules()).toContain('Late surrender');
    expect(rules()).toContain('pays 2:1 if the dealer has blackjack');
    unmount();
    store.updateSettings({ ruleOverrides: { decks: 1, hitSoft17: true, lateSurrender: false } });
    renderApp({ store, tab: 'help' });
    expect(rules()).toContain('One deck');
    expect(rules()).toContain('hits soft 17');
    expect(rules()).toContain('No surrender.');
  });

  it('payout odds', () => {
    expect(payoutOdds(1.5)).toBe('3:2');
    expect(payoutOdds(1.2)).toBe('6:5');
    expect(payoutOdds(2)).toBe('2:1');
    expect(payoutOdds(1)).toBe('1:1');
  });
});
