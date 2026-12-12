// Phone UI shell: even-toolkit AppShell with a header and a bottom tab bar (Play, Stats, Settings,
// Help). The game is played on the glasses; the phone shows the bankroll and stats and holds the
// settings. Tabs live in component state (no router): the packaged app loads index.html from the
// Even app's local package and nothing here needs a deep link.
import { AppShell } from 'even-toolkit/web';
import { useEffect, useRef, useState } from 'react';
import { gameStore } from './app-store';
import type { PhoneKey } from './i18n/phone';
import { PhoneProvider, usePhone } from './phone/context';
import { HelpScreen } from './phone/help';
import { PlayScreen } from './phone/play';
import { SettingsScreen } from './phone/settings';
import { StatsScreen } from './phone/stats';
import type { GameStore } from './store/game-store';

export type Tab = 'play' | 'stats' | 'settings' | 'help';

const TABS: ReadonlyArray<{ id: Tab; key: PhoneKey }> = [
  { id: 'play', key: 'nav.play' },
  { id: 'stats', key: 'nav.stats' },
  { id: 'settings', key: 'nav.settings' },
  { id: 'help', key: 'nav.help' },
];

function Header() {
  const { t, n, state } = usePhone();
  return (
    <header className="flex items-center justify-between gap-3 px-3 pt-3 pb-2">
      <div className="min-w-0">
        <p className="font-mono text-[18px] uppercase tracking-[0.06em] text-text">{t('app.name')}</p>
        <p className="truncate text-[13px] tracking-[-0.13px] text-text-dim">{t('app.subtitle')}</p>
      </div>
      <p className="shrink-0 font-mono text-[13px] uppercase tabular-nums text-text-dim">
        {t('play.caps')} <span className="text-text">{n(state.caps)}</span>
      </p>
    </header>
  );
}

function TabBar({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }) {
  const { t } = usePhone();
  return (
    <nav aria-label={t('nav.label')} className="border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="flex">
        {TABS.map((tab) => {
          const current = active === tab.id;
          return (
            <li key={tab.id} className="flex-1">
              <button
                type="button"
                onClick={() => onSelect(tab.id)}
                aria-current={current ? 'page' : undefined}
                data-testid={`tab-${tab.id}`}
                className={`flex h-14 w-full flex-col items-center justify-center text-[15px] tracking-[-0.15px] cursor-pointer transition-colors ${
                  current ? 'text-text' : 'text-text-dim hover:text-text'
                }`}
              >
                <span>{t(tab.key)}</span>
                <span aria-hidden="true" className={`mt-1 h-0.5 w-6 rounded-full ${current ? 'bg-accent' : 'bg-transparent'}`} />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Screens({ initialTab }: { initialTab: Tab }) {
  const { lang } = usePhone();
  const [tab, setTab] = useState<Tab>(initialTab);
  const main = useRef<HTMLElement>(null);
  const shownTab = useRef(tab);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // A tab switch moves focus to the new screen's h1 (announced by screen readers); the first
  // render leaves focus alone.
  useEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [tab]);

  return (
    <AppShell header={<Header />} footer={<TabBar active={tab} onSelect={setTab} />}>
      <main ref={main}>
        {tab === 'play' && <PlayScreen />}
        {tab === 'stats' && <StatsScreen />}
        {tab === 'settings' && <SettingsScreen />}
        {tab === 'help' && <HelpScreen />}
      </main>
    </AppShell>
  );
}

export interface AppProps {
  /** Defaults to the store shared with the glasses HUD; tests inject their own. */
  store?: GameStore;
  /** Defaults to `navigator.language` (used when the language setting is Auto). */
  navigatorLanguage?: string;
  initialTab?: Tab;
}

export default function App({ store = gameStore, navigatorLanguage, initialTab = 'play' }: AppProps) {
  const navLang = navigatorLanguage ?? (typeof navigator !== 'undefined' ? navigator.language : undefined);
  return (
    <PhoneProvider store={store} {...(navLang !== undefined ? { navigatorLanguage: navLang } : {})}>
      <Screens initialTab={initialTab} />
    </PhoneProvider>
  );
}
