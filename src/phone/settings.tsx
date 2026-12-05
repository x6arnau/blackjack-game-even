// SETTINGS tab: language, CRT scanlines, table rules (stored as ruleOverrides; the store applies
// them through `setRules`, so a hand in progress keeps its rules and they start with the next
// round) and the resets, each behind a confirmation.
import { useState } from 'react';
import { isRoundActive } from '../domain/game';
import { DEFAULT_RULES, type RulesConfig } from '../domain/rules';
import type { PhoneKey } from '../i18n/phone';
import type { Lang } from '../store/settings';
import { usePhone } from './context';
import { ConfirmAction, Group, RadioRow, ScreenTitle, SectionTitle, Status, SwitchRow } from './ui';

type LangChoice = 'auto' | Lang;
const LANGS: readonly LangChoice[] = ['auto', 'en', 'es'];
const DECKS: readonly number[] = [1, 2, 6, 8];

type BoolRule = 'hitSoft17' | 'lateSurrender' | 'das';
const BOOL_RULES: ReadonlyArray<{ key: BoolRule; label: PhoneKey; hint: PhoneKey }> = [
  { key: 'hitSoft17', label: 'settings.hitSoft17', hint: 'settings.hitSoft17Hint' },
  { key: 'lateSurrender', label: 'settings.lateSurrender', hint: 'settings.lateSurrenderHint' },
  { key: 'das', label: 'settings.das', hint: 'settings.dasHint' },
];

export function SettingsScreen() {
  const { store, state, settings, ruleSettings, t, n } = usePhone();
  // Result of the last reset, rendered (numbers included) in the current language, since resetAll
  // or a later language switch may change it. `id` grows on every reset, so repeating the same
  // reset replaces the status text node and screen readers announce it again.
  const [done, setDone] = useState<{ key: PhoneKey; caps?: number; id: number } | null>(null);
  const report = (key: PhoneKey, caps?: number) =>
    setDone((prev) => ({ key, id: (prev?.id ?? 0) + 1, ...(caps !== undefined ? { caps } : {}) }));

  /** Writes one rule override; a value equal to the default drops the override. */
  const setRule = <K extends keyof RulesConfig>(key: K, value: RulesConfig[K]) => {
    const overrides: Partial<RulesConfig> = { ...settings.ruleOverrides };
    if (value === DEFAULT_RULES[key]) delete overrides[key];
    else overrides[key] = value;
    store.updateSettings({ ruleOverrides: overrides });
  };

  return (
    <div className="px-3 pb-8">
      <ScreenTitle title={t('settings.title')} />

      <SectionTitle>{t('settings.language')}</SectionTitle>
      <RadioRow<LangChoice>
        label={t('settings.language')}
        testId="language"
        options={LANGS.map((value) => ({ value, label: t(`settings.lang.${value}`) }))}
        value={settings.lang ?? 'auto'}
        onChange={(value) => store.updateSettings({ lang: value === 'auto' ? null : value })}
      />
      <p className="mt-1 text-[13px] tracking-[-0.13px] text-text-dim">{t('settings.languageHint')}</p>

      <SectionTitle>{t('settings.display')}</SectionTitle>
      <Group>
        <SwitchRow
          label={t('settings.scanlines')}
          hint={t('settings.scanlinesHint')}
          checked={settings.scanlines}
          onChange={(on) => store.updateSettings({ scanlines: on })}
        />
      </Group>

      <SectionTitle>{t('settings.rules')}</SectionTitle>
      <p className="mb-2 text-[13px] tracking-[-0.13px] text-text-dim">{t('settings.rulesHint')}</p>
      <Group>
        {BOOL_RULES.map((rule) => (
          <SwitchRow key={rule.key} label={t(rule.label)} hint={t(rule.hint)} checked={ruleSettings[rule.key]} onChange={(on) => setRule(rule.key, on)} />
        ))}
        <div className="bg-surface px-4 py-3">
          <p aria-hidden="true" className="mb-2 text-[15px] tracking-[-0.15px] text-text">
            {t('settings.decks')}
          </p>
          <RadioRow<number>
            label={t('settings.decks')}
            testId="decks"
            options={DECKS.map((value) => ({ value, label: String(value) }))}
            value={ruleSettings.decks}
            onChange={(value) => setRule('decks', value)}
          />
        </div>
      </Group>
      {isRoundActive(state) && state.pendingRules && <Status className="mt-2">{t('settings.rulesPending')}</Status>}

      <SectionTitle>{t('settings.data')}</SectionTitle>
      <div className="flex flex-col gap-2">
        <ConfirmAction
          label={t('settings.resetBankroll')}
          title={t('settings.resetBankrollTitle')}
          description={t('settings.resetBankrollBody', { n: n(ruleSettings.startCaps) })}
          confirmLabel={t('settings.confirm')}
          cancelLabel={t('settings.cancel')}
          testId="reset-bankroll"
          onConfirm={() => {
            store.dispatch({ type: 'resetBankroll' });
            report('settings.doneBankroll', store.getSnapshot().caps);
          }}
        />
        <ConfirmAction
          label={t('settings.resetStats')}
          title={t('settings.resetStatsTitle')}
          description={t('settings.resetStatsBody')}
          confirmLabel={t('settings.confirm')}
          cancelLabel={t('settings.cancel')}
          testId="reset-stats"
          onConfirm={() => {
            store.dispatch({ type: 'resetStats' });
            report('settings.doneStats');
          }}
        />
        <ConfirmAction
          label={t('settings.resetAll')}
          title={t('settings.resetAllTitle')}
          description={t('settings.resetAllBody')}
          confirmLabel={t('settings.confirm')}
          cancelLabel={t('settings.cancel')}
          testId="reset-all"
          onConfirm={() => {
            store.resetAll();
            report('settings.doneAll');
          }}
        />
      </div>
      <Status className="mt-2">{done && <span key={done.id}>{t(done.key, done.caps !== undefined ? { n: n(done.caps) } : undefined)}</span>}</Status>
      <p className="mt-4 text-[13px] tracking-[-0.13px] text-text-dim">{t('settings.stored')}</p>
    </div>
  );
}
