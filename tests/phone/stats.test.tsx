// STATS tab: every Stats counter, level / XP and the perks with their names.
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PERK_IDS } from '../../src/domain/progression';
import { STAT_KEYS } from '../../src/domain/stats';
import { phoneEn, STAT_LABEL } from '../../src/i18n/phone';
import { makeStore, playRounds, renderApp } from './helpers';

describe('phone STATS', () => {
  it('renders every stat from the store', () => {
    const store = makeStore();
    playRounds(store, 12);
    const { stats, progression } = store.getSnapshot();
    renderApp({ store, tab: 'stats' });
    expect(screen.getByRole('heading', { level: 1, name: 'Stats' })).toBeTruthy();
    for (const key of STAT_KEYS) {
      const row = screen.getByTestId(`row-${key}`);
      expect(within(row).getByText(phoneEn[STAT_LABEL[key]])).toBeTruthy();
      expect(row.querySelector('dd')?.textContent).toBe(stats[key].toLocaleString('en-US'));
    }
    expect(stats.roundsPlayed).toBe(12);
    expect(screen.getByTestId('row-xp').querySelector('dd')?.textContent).toBe(progression.xp.toLocaleString('en-US'));
    expect(screen.getByTestId('row-level').querySelector('dd')?.textContent).toBe(String(progression.level));
  });

  it('perks: count and names, unlocked ones marked', () => {
    const store = makeStore();
    store.devSetCaps(0);
    store.dispatch({ type: 'refill' }); // scavenger unlocks on the first refill
    expect(store.getSnapshot().progression.perks).toEqual(['scavenger']);
    renderApp({ store, tab: 'stats' });
    expect(screen.getByTestId('perks-count').textContent).toBe(`1 of ${PERK_IDS.length} unlocked`);
    expect(within(screen.getByTestId('perk-scavenger')).getByText('Scavenger')).toBeTruthy();
    expect(within(screen.getByTestId('perk-scavenger')).getByText('Unlocked')).toBeTruthy();
    expect(within(screen.getByTestId('perk-lucky_streak')).getByText('Locked')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Perks' })).getAllByRole('listitem')).toHaveLength(PERK_IDS.length);
  });

  it('an empty game says how to start, in Spanish too', () => {
    renderApp({ tab: 'stats', navigatorLanguage: 'es' });
    expect(screen.getByRole('heading', { level: 1, name: 'Cifras' })).toBeTruthy();
    expect(screen.getByText('Aún no hay rondas. Reparte tu primera mano en las gafas.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tab-play'));
    expect(screen.getByRole('heading', { level: 1, name: 'Jugar' })).toBeTruthy();
  });
});
