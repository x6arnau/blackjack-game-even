// SETTINGS tab: language, scanlines and rule overrides persist in the store's settings; every
// reset waits for a confirmation.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { memoryBackend, STORAGE_KEYS } from '../../src/store/storage';
import { makeStore, playRounds, renderApp } from './helpers';

const dialog = (name: RegExp | string) => screen.getByRole('dialog', { name });

describe('phone SETTINGS', () => {
  it('language: Auto follows the phone, a choice switches the whole UI at once and is stored', () => {
    const { store } = renderApp({ tab: 'settings' });
    expect(screen.getByRole('radio', { name: 'Auto' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Español' }));
    expect(store.getSettings().lang).toBe('es');
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Secciones' })).toBeTruthy();
    expect(screen.getByTestId('tab-play').textContent).toBe('Jugar');
    expect(document.documentElement.lang).toBe('es');
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(store.getSettings().lang).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
  });

  it('language Auto uses a Spanish phone language', () => {
    renderApp({ navigatorLanguage: 'es-ES' });
    expect(screen.getByRole('heading', { level: 1, name: 'Jugar' })).toBeTruthy();
    expect(screen.getByTestId('disclaimer').textContent).toMatch(/^Solo dinero de juego/);
  });

  it('language radios: arrow keys move the choice', () => {
    const { store } = renderApp({ tab: 'settings' });
    const group = screen.getByRole('radiogroup', { name: 'Language' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(store.getSettings().lang).toBe('en');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'English' }));
  });

  it('scanlines toggle persists across a reload', () => {
    const storage = memoryBackend();
    const store = makeStore(storage);
    renderApp({ store, tab: 'settings' });
    const sw = screen.getByRole('switch', { name: 'CRT scanlines' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    expect(store.getSettings().scanlines).toBe(false);
    expect(screen.getByRole('switch', { name: 'CRT scanlines' }).getAttribute('aria-checked')).toBe('false');
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.settings) ?? '{}').scanlines).toBe(false);
    expect(makeStore(storage).getSettings().scanlines).toBe(false);
  });

  it('switches are described by their hint', () => {
    renderApp({ tab: 'settings' });
    const sw = screen.getByRole('switch', { name: 'Dealer hits soft 17' });
    const hintId = sw.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId ?? '')?.textContent).toBe('Off: the dealer stands on every 17.');
  });

  it('rule toggles and decks are stored as ruleOverrides and reach the game rules', () => {
    const { store } = renderApp({ tab: 'settings' });
    fireEvent.click(screen.getByRole('switch', { name: 'Dealer hits soft 17' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Late surrender' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Double after split' }));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Decks in the shoe' })).getByRole('radio', { name: '2' }));
    expect(store.getSettings().ruleOverrides).toEqual({ hitSoft17: true, lateSurrender: false, das: false, decks: 2 });
    const rules = store.getSnapshot().rules;
    expect([rules.hitSoft17, rules.lateSurrender, rules.das, rules.decks]).toEqual([true, false, false, 2]);
    expect(screen.getByRole('switch', { name: 'Dealer hits soft 17' }).getAttribute('aria-checked')).toBe('true');
    // Back to the default: the override is dropped.
    fireEvent.click(screen.getByRole('switch', { name: 'Dealer hits soft 17' }));
    expect(store.getSettings().ruleOverrides).toEqual({ lateSurrender: false, das: false, decks: 2 });
  });

  it('a rule change during a hand is held for the next round', () => {
    const store = makeStore();
    let guard = 0;
    // Deal until a round stays open (not settled on the deal).
    do {
      act(() => void store.dispatch({ type: 'clearRound' }));
      store.dispatch({ type: 'deal' });
    } while (store.getSnapshot().round?.phase === 'settled' && ++guard < 20);
    renderApp({ store, tab: 'settings' });
    fireEvent.click(screen.getByRole('switch', { name: 'Dealer hits soft 17' }));
    expect(store.getSnapshot().rules.hitSoft17).toBe(false);
    expect(store.getSnapshot().pendingRules?.hitSoft17).toBe(true);
    expect(screen.getByText(/A hand is in progress: it keeps its rules/)).toBeTruthy();
  });

  it('reset bankroll asks first: cancel keeps the caps, confirm restores the starting caps', () => {
    const store = makeStore();
    store.devSetCaps(40);
    renderApp({ store, tab: 'settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset bankroll' }));
    expect(store.getSnapshot().caps).toBe(40);
    const d = dialog('Reset your bankroll?');
    expect(within(d).getByText(/Your caps go back to 1,000/)).toBeTruthy();
    expect(document.activeElement).toBe(within(d).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    expect(store.getSnapshot().caps).toBe(40);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reset bankroll' }));
    // Escape closes it too, without resetting.
    fireEvent.click(screen.getByRole('button', { name: 'Reset bankroll' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.getSnapshot().caps).toBe(40);

    fireEvent.click(screen.getByRole('button', { name: 'Reset bankroll' }));
    fireEvent.click(within(dialog('Reset your bankroll?')).getByRole('button', { name: 'Yes, reset' }));
    expect(store.getSnapshot().caps).toBe(1000);
    expect(screen.getByText('Bankroll reset to 1,000 caps.')).toBeTruthy();
  });

  it('the confirm dialog is described by its body and keeps Tab on its buttons', () => {
    renderApp({ tab: 'settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset everything' }));
    const d = dialog('Reset everything?');
    const descId = d.getAttribute('aria-describedby');
    expect(document.getElementById(descId ?? '')?.textContent).toMatch(/This cannot be undone/);
    const cancel = within(d).getByRole('button', { name: 'Cancel' });
    const confirm = within(d).getByRole('button', { name: 'Yes, reset' });
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(document.activeElement).toBe(cancel);
  });

  it('reset result: numbers follow the current language and a repeat is announced again', () => {
    const store = makeStore();
    store.devSetCaps(40);
    renderApp({ store, tab: 'settings' });
    const resetBankroll = () => {
      fireEvent.click(screen.getByTestId('reset-bankroll'));
      fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button')[1]);
    };
    resetBankroll();
    const status = () => screen.getAllByRole('status').at(-1);
    expect(status()?.textContent).toBe('Bankroll reset to 1,000 caps.');
    const first = status()?.firstChild;
    fireEvent.click(screen.getByRole('radio', { name: 'Español' }));
    expect(status()?.textContent).toBe(`Chapas reiniciadas a ${new Intl.NumberFormat('es-ES').format(1000)}.`);
    expect(screen.getByRole('button', { name: 'Reiniciar chapas' })).toBeTruthy();
    store.devSetCaps(40);
    resetBankroll();
    expect(status()?.firstChild).not.toBe(first);
    expect(status()?.textContent).toBe(`Chapas reiniciadas a ${new Intl.NumberFormat('es-ES').format(1000)}.`);
  });

  it('reset stats asks first and keeps caps and progression', () => {
    const store = makeStore();
    playRounds(store, 5);
    const before = store.getSnapshot();
    expect(before.stats.roundsPlayed).toBe(5);
    renderApp({ store, tab: 'settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset stats' }));
    expect(store.getSnapshot().stats.roundsPlayed).toBe(5);
    fireEvent.click(within(dialog('Reset your stats?')).getByRole('button', { name: 'Yes, reset' }));
    const after = store.getSnapshot();
    expect(after.stats.roundsPlayed).toBe(0);
    expect(after.caps).toBe(before.caps);
    expect(after.progression).toEqual(before.progression);
  });

  it('reset everything asks first and wipes game and settings', () => {
    const storage = memoryBackend();
    const store = makeStore(storage);
    playRounds(store, 3);
    store.updateSettings({ lang: 'en', scanlines: false, ruleOverrides: { decks: 1 } });
    renderApp({ store, tab: 'settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset everything' }));
    expect(store.getSnapshot().stats.roundsPlayed).toBe(3);
    fireEvent.click(within(dialog('Reset everything?')).getByRole('button', { name: 'Yes, reset' }));
    expect(store.getSnapshot().stats.roundsPlayed).toBe(0);
    expect(store.getSnapshot().caps).toBe(1000);
    expect(store.getSettings()).toEqual({ v: 1, lang: null, scanlines: true, ruleOverrides: {} });
    expect(screen.getByRole('switch', { name: 'CRT scanlines' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Everything reset. Fresh start.')).toBeTruthy();
  });
});
