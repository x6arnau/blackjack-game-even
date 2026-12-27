import { useState } from 'react';
import { labels } from '../i18n';
import type { GameStore, Snapshot } from '../store/game-store';

export function SettingsScreen({ state, store }: { state: Snapshot; store: GameStore }) {
  const [confirm, setConfirm] = useState(false);
  const { game, lang } = state,
    t = labels(lang),
    es = lang === 'es';
  const busy = game.round && game.round.phase !== 'settled';
  return (
    <section className="details">
      <h1>{t.settings}</h1>
      <label>
        {es ? 'Idioma' : 'Language'}
        <select value={lang} onChange={(e) => store.language(e.target.value === 'es' ? 'es' : 'en')}>
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </label>
      <details>
        <summary>{es ? 'Controles' : 'Controls'}</summary>
        <p>
          {es
            ? 'Conecta las G2. Desliza para cambiar la apuesta o la acción y toca para confirmar. El doble toque abre el diálogo de salida. También puedes pulsar los botones de Inicio.'
            : 'Connect your G2. Swipe to choose a bet or action and tap to confirm. Double tap for the exit dialog. You can also use the Home controls.'}
        </p>
        <p>
          {es
            ? 'Tras el resultado, toca para repetir la apuesta o desliza para cambiarla. Con menos de 10 fichas puedes recargar 1.000 gratis.'
            : 'After a round, tap to repeat your bet or swipe to change it. Below 10 chips you can refill 1,000 for free.'}
        </p>
      </details>
      <details>
        <summary>{es ? 'Reglas' : 'Rules'}</summary>
        <p>
          {es
            ? 'Supera al crupier sin pasar de 21. El as vale 1 u 11. Las figuras valen 10. Se usan seis barajas. El crupier se planta con 17, incluso con un as que vale 11.'
            : 'Beat the dealer without going over 21. Aces count as 1 or 11. Face cards count as 10. Six decks. The dealer stands on all 17s.'}
        </p>
        <p>
          {es
            ? 'El blackjack natural paga 3 a 2. Una victoria normal paga 1 a 1 y el empate devuelve la apuesta. Pide otra carta o plántate. Con dos cartas puedes doblar la apuesta y recibir una sola carta.'
            : 'A natural blackjack pays 3 to 2, a win pays even money and a push returns your stake. Hit to draw or stand to stop. Double on two cards for one final card.'}
        </p>
        <p>
          {es
            ? 'Divide una pareja del mismo rango una vez con otra apuesta igual. Puedes doblar después de dividir. Los ases divididos reciben una carta cada uno. Un 21 tras dividir cuenta como victoria normal si supera al crupier.'
            : 'Split equal ranks once for a matching stake. Doubling after splitting is allowed. Split aces get one card each. A winning split 21 pays even money.'}
        </p>
      </details>
      <p>
        {es
          ? 'Fichas virtuales sin valor real. La partida, el idioma y las estadísticas se guardan en este dispositivo.'
          : 'Virtual chips have no cash value. Your game, language and statistics stay on this device.'}
      </p>
      {busy ? (
        <p>{es ? 'Termina la ronda para reiniciar los datos.' : 'Finish the round before resetting.'}</p>
      ) : confirm ? (
        <div role="group">
          <p>{es ? '¿Borrar la partida y las estadísticas?' : 'Erase the game and statistics?'}</p>
          <button onClick={() => setConfirm(false)}>{es ? 'Cancelar' : 'Cancel'}</button>
          <button
            onClick={() => {
              store.reset();
              setConfirm(false);
            }}
          >
            {es ? 'Borrar' : 'Erase'}
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)}>{t.reset}</button>
      )}
    </section>
  );
}
