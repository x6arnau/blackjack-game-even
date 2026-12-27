import { labels, number } from '../i18n';
import type { Snapshot } from '../store/game-store';

export function StatsScreen({ state }: { state: Snapshot }) {
  const s = state.game.stats,
    es = state.lang === 'es';
  const lines = [
    [es ? 'Manos jugadas' : 'Hands played', s.hands],
    [es ? 'Victorias' : 'Wins', s.wins],
    [es ? 'Derrotas' : 'Losses', s.losses],
    [es ? 'Empates' : 'Pushes', s.pushes],
    ['Blackjacks', s.blackjacks],
    [es ? 'Mejor racha' : 'Best streak', s.bestStreak],
    [es ? 'Mayor ganancia' : 'Biggest win', s.biggestWin],
    [es ? 'Saldo máximo' : 'Peak balance', s.peak],
    [es ? 'Recargas' : 'Refills', s.refills],
  ] as const;
  return (
    <section className="details">
      <h1>{labels(state.lang).stats}</h1>
      <div className="metric">
        <strong>
          {s.hands
            ? Intl.NumberFormat(state.lang, { style: 'percent', maximumFractionDigits: 1 }).format(
                s.wins / s.hands,
              )
            : '—'}
        </strong>
        {es ? 'Porcentaje de victorias' : 'Win rate'}
      </div>
      <dl>
        {lines.map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{number(n, state.lang)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
