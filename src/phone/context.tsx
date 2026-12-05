// Phone UI state: the shared GameStore (game state + settings, both read through
// useSyncExternalStore), the resolved language and the translator. Screens never call the SDK:
// they dispatch to the store or update its settings, and the glasses HUD (subscribed to the same
// store) reacts.
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { GameState } from '../domain/game';
import type { RulesConfig } from '../domain/rules';
import { formatNumber, pt, resolvePhoneLang, type PhoneKey, type PhoneLang } from '../i18n/phone';
import { rulesFromSettings, type GameStore } from '../store/game-store';
import type { Settings } from '../store/settings';

export interface PhoneContextValue {
  store: GameStore;
  state: GameState;
  settings: Settings;
  /** DEFAULT_RULES + the user's overrides (what the next round uses). */
  ruleSettings: RulesConfig;
  lang: PhoneLang;
  t: (key: PhoneKey, params?: Record<string, string | number>) => string;
  /** Whole number in the language's format. */
  n: (value: number) => string;
}

const PhoneContext = createContext<PhoneContextValue | null>(null);

export interface PhoneProviderProps {
  store: GameStore;
  navigatorLanguage?: string;
  children: ReactNode;
}

export function PhoneProvider({ store, navigatorLanguage, children }: PhoneProviderProps) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const settings = useSyncExternalStore(store.subscribe, store.getSettings);
  const lang = resolvePhoneLang(settings.lang, navigatorLanguage);
  const value = useMemo<PhoneContextValue>(
    () => ({
      store,
      state,
      settings,
      ruleSettings: rulesFromSettings(settings),
      lang,
      t: (key, params) => pt(lang, key, params),
      n: (v) => formatNumber(v, lang),
    }),
    [store, state, settings, lang],
  );
  return <PhoneContext.Provider value={value}>{children}</PhoneContext.Provider>;
}

export function usePhone(): PhoneContextValue {
  const ctx = useContext(PhoneContext);
  if (!ctx) throw new Error('usePhone outside PhoneProvider');
  return ctx;
}
