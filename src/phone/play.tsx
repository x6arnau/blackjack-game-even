import { rankOf, suitOf, type Card } from '../domain/cards';
import { evaluate } from '../domain/hand';
import { affordable } from '../domain/rules';
import { labels, number, status } from '../i18n';
import type { GameStore, Snapshot } from '../store/game-store';

const suits = { S: '♠', H: '♥', C: '♣', D: '♦' };
function Cards({ cards, hidden = false }: { cards: Card[]; hidden?: boolean }) {
  const count = cards.length + Number(hidden);
  return (
    <div className={'cards' + (count > 4 ? ' many' : '') + (count > 6 ? ' long' : '')}>
      {cards.map((card, i) => (
        <div key={i} className={'face ' + suitOf(card)}>
          <b>{rankOf(card)}</b>
          <span>{suits[suitOf(card)]}︎</span>
        </div>
      ))}
      {hidden && <div className="face back" aria-hidden="true" />}
    </div>
  );
}

export function PlayScreen({ state, store }: { state: Snapshot; store: GameStore }) {
  const { game: g, lang, connected, options, revision } = state;
  const r = g.round,
    t = labels(lang);
  const bets = affordable(g.balance);
  const act = (move: (typeof options)[number]) => store.act(move, revision, 'phone');
  const settled = r?.phase === 'settled';
  return (
    <section className="play">
      <div className="bank">
        <span>{t.balance}</span>
        <strong>
          {number(g.balance, lang)} {t.chips}
        </strong>
      </div>
      {!connected ? (
        <div className="welcome">
          <div className="mark">21</div>
          <h1>{t.connect}</h1>
          {r && <p>{t.paused}</p>}
        </div>
      ) : (
        <>
          {r ? (
            <div className="felt">
              <div className="dealer">
                <div className="count">
                  {t.dealer} <b>{evaluate(r.dealer).total}</b>
                </div>
                <Cards cards={r.dealer} hidden={r.phase === 'player'} />
              </div>
              <div className="result" role="status">
                {status(state)}
              </div>
              <div className={'players' + (r.hands.length === 2 ? ' split' : '')}>
                {r.hands.map((h, i) => {
                  const active = r.phase !== 'player' || r.active === i;
                  return (
                    <div
                      key={i}
                      className={active ? 'seat' : 'seat inactive'}
                      aria-current={active && !settled ? 'step' : undefined}
                    >
                      <span className="chip">{h.stake}</span>
                      <Cards cards={h.cards} />
                      <div className="count">
                        {h.outcome
                          ? h.outcome === 'win'
                            ? t.win
                            : h.outcome === 'loss'
                              ? t.lost
                              : t[h.outcome]
                          : r.hands.length === 2
                            ? t.hand + ' ' + (i + 1)
                            : t.player}{' '}
                        <b>{evaluate(h.cards).total}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="welcome">
              <Cards cards={[12, 13]} />
              <h1>{status(state)}</h1>
              {bets.length > 0 && <span className="chip hero">{g.bet}</span>}
            </div>
          )}
          <div className="controls">
            {options.includes('deal') && (
              <div className="stakes" role="group" aria-label={settled ? t.next : t.bet}>
                {bets.map((b) => (
                  <button key={b} aria-pressed={g.bet === b} onClick={() => act(b)}>
                    {b}
                  </button>
                ))}
              </div>
            )}
            <div className="actions">
              {options.map((m) =>
                typeof m === 'number' || m === 'reveal' ? null : (
                  <button
                    key={m}
                    onClick={() => act(m)}
                    className={m === 'deal' || m === 'refill' ? 'primary' : ''}
                  >
                    {t[m]}
                    {m === 'deal' ? ' · ' + g.bet : ''}
                  </button>
                ),
              )}
              {!options.length && <span aria-live="polite">{t.dealer}…</span>}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
