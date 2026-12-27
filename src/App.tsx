import { useEffect, useState, useSyncExternalStore } from 'react';
import { labels } from './i18n';
import { PlayScreen } from './phone/play';
import { StatsScreen } from './phone/stats';
import { SettingsScreen } from './phone/settings';
import type { GameStore } from './store/game-store';

const tabs = ['home', 'stats', 'settings'] as const;
const paths = [
  'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  'M4 20v-6h3v6zM10 20V4h4v16zM17 20V9h3v11z',
  'M3 7h6m4 0h8M3 17h10m4 0h4M9 4h4v6H9zM13 14h4v6h-4z',
];

export default function App({ store }: { store: GameStore }) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [tab, setTab] = useState<(typeof tabs)[number]>('home');
  const t = labels(state.lang);
  useEffect(() => {
    document.documentElement.lang = state.lang;
  }, [state.lang]);
  return (
    <div className="shell">
      <header>
        <span className="brand">
          <i aria-hidden="true">21</i>Twenty One
        </span>
        <span className={state.connected ? 'online' : 'offline'}>
          {state.connected ? t.connected : state.lang === 'es' ? 'Sin conexión' : 'Offline'}
        </span>
      </header>
      {!state.saved && <div role="alert">{t.unsaved}</div>}
      <main key={tab}>
        {tab === 'home' ? (
          <PlayScreen state={state} store={store} />
        ) : tab === 'stats' ? (
          <StatsScreen state={state} />
        ) : (
          <SettingsScreen store={store} state={state} />
        )}
      </main>
      <nav aria-label={state.lang === 'es' ? 'Navegación' : 'Navigation'}>
        {tabs.map((name, i) => (
          <button key={name} onClick={() => setTab(name)} aria-current={tab === name ? 'page' : undefined}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d={paths[i]} />
            </svg>
            {t[name]}
          </button>
        ))}
      </nav>
    </div>
  );
}
