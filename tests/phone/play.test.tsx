import { afterEach, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import App from '../../src/App';
import { GameStore } from '../../src/store/game-store';
import { memoryBackend } from '../../src/store/storage';
import { seededRng } from '../../src/domain/rng';
import { cards } from '../unit/domain/helpers';

afterEach(() => vi.useRealTimers());

function mount(stack = '8S TH 6C 8D 5C', connected = true) {
  const store = new GameStore(memoryBackend(), seededRng(7), 'es', { stack: cards(stack) });
  store.connect(connected);
  render(<App store={store} />);
  return store;
}
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
it('blocks play offline, reconnects and alternates glasses and phone controls', () => {
  vi.useFakeTimers();
  const g = mount(undefined, false);
  expect(screen.getByText('Conecta tus G2 para jugar')).toBeTruthy();
  expect(screen.queryByText(/Repartir/)).toBeNull();
  act(() => {
    g.connect(true);
    g.confirm(g.getSnapshot().revision);
    vi.advanceTimersByTime(450);
  });
  expect(screen.getByText('14')).toBeTruthy();
  expect(document.querySelectorAll('.back')).toHaveLength(1);
  tap('Pedir');
  expect(screen.getByText('19')).toBeTruthy();
  tap('Ajustes');
  act(() => {
    vi.advanceTimersByTime(500);
    g.scroll(1);
    g.confirm(g.getSnapshot().revision);
    vi.advanceTimersByTime(1000);
  });
  tap('Inicio');
  expect(screen.getByText('Ganas +10')).toBeTruthy();
  tap('Estadísticas');
  expect(screen.getByText('100 %')).toBeTruthy();
  tap('Inicio');
  tap('Repartir · 10');
  expect(g.getSnapshot().game.stats.hands).toBe(1);
});
it('supports a split, masks the hole, disables play on disconnect and restores the active hand', () => {
  const g = mount('JH KD JS 8H 4C 9C');
  tap('20');
  tap('Repartir · 20');
  tap('Dividir');
  expect(document.querySelectorAll('.seat')).toHaveLength(2);
  expect(screen.queryByText('Dividir')).toBeNull();
  tap('Plantarse');
  act(() => g.connect(false));
  expect(screen.queryByText('Pedir')).toBeNull();
  act(() => g.connect(true));
  expect(screen.getByText('19')).toBeTruthy();
  expect(g.getSnapshot().game.balance).toBe(960);
});
it('moves help into Settings and confirms data reset', () => {
  const g = mount();
  tap('20');
  tap('Ajustes');
  expect(screen.getByText('Reglas')).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });
  tap('Reset game');
  tap('Cancel');
  expect(g.getSnapshot().game.bet).toBe(20);
  tap('Reset game');
  tap('Erase');
  expect(g.getSnapshot().game.bet).toBe(10);
  expect(screen.getByText('English')).toBeTruthy();
});

it('plays an entire phone round and keeps the result private until the dealer finishes', () => {
  vi.useFakeTimers();
  const g = mount();
  tap('Repartir · 10');
  tap('Pedir');
  tap('Plantarse');
  tap('Estadísticas');
  expect(g.getSnapshot().game.stats.hands).toBe(0);
  expect(g.getSnapshot().game.balance).toBe(990);
  act(() => vi.advanceTimersByTime(1500));
  expect(screen.getByText('100 %')).toBeTruthy();
  tap('Inicio');
  expect(screen.getByText('Ganas +10')).toBeTruthy();
});
