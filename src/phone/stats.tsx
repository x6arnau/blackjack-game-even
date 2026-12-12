// STATS tab: every lifetime counter, level / XP, and the perks (unlocked count + names).
import { Badge } from 'even-toolkit/web';
import { levelProgress, PERK_IDS } from '../domain/progression';
import type { Stats } from '../domain/stats';
import { perkDescKey, perkNameKey, STAT_LABEL } from '../i18n/phone';
import { usePhone } from './context';
import { DataList, ScreenTitle, SectionTitle } from './ui';

const HANDS: readonly (keyof Stats)[] = ['roundsPlayed', 'handsPlayed', 'wins', 'losses', 'pushes', 'blackjacks', 'surrenders', 'busts', 'dealerBusts'];
const MOVES: readonly (keyof Stats)[] = ['doublesWon', 'splits', 'insuranceWins'];
const RECORDS: readonly (keyof Stats)[] = ['biggestWin', 'bestStreak', 'currentStreak', 'lossStreak', 'peakCaps', 'refills'];

export function StatsScreen() {
  const { state, t, n, lang } = usePhone();
  const { stats, progression } = state;
  const lp = levelProgress(progression.xp);
  const rows = (keys: readonly (keyof Stats)[]) => keys.map((key) => ({ key, label: t(STAT_LABEL[key]), value: n(stats[key]) }));
  const winRate = stats.handsPlayed > 0 ? new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-US', { style: 'percent', maximumFractionDigits: 1 }).format(stats.wins / stats.handsPlayed) : '—';
  const unlocked = new Set(progression.perks);

  return (
    <div className="px-3 pb-8">
      <ScreenTitle title={t('stats.title')} {...(stats.roundsPlayed === 0 ? { subtitle: t('stats.empty') } : {})} />

      <SectionTitle>{t('stats.progress')}</SectionTitle>
      <DataList
        label={t('stats.progress')}
        rows={[
          { key: 'level', label: t('stats.level'), value: n(lp.level) },
          { key: 'xp', label: t('stats.xpTotal'), value: n(progression.xp) },
          { key: 'toNext', label: t('stats.toNext'), value: n(lp.needed - lp.into) },
        ]}
      />

      <SectionTitle>{t('stats.hands')}</SectionTitle>
      <DataList label={t('stats.hands')} rows={[...rows(HANDS), { key: 'winRate', label: t('stats.winRate'), value: winRate }]} />

      <SectionTitle>{t('stats.moves')}</SectionTitle>
      <DataList label={t('stats.moves')} rows={rows(MOVES)} />

      <SectionTitle>{t('stats.records')}</SectionTitle>
      <DataList label={t('stats.records')} rows={rows(RECORDS)} />

      <SectionTitle>{t('stats.perks')}</SectionTitle>
      <p className="mb-2 text-[15px] tracking-[-0.15px] text-text" data-testid="perks-count">
        {t('stats.perksCount', { n: unlocked.size, total: PERK_IDS.length })}
      </p>
      <ul className="flex flex-col gap-px overflow-hidden rounded-[6px] bg-border" aria-label={t('stats.perks')}>
        {PERK_IDS.map((id) => {
          const on = unlocked.has(id);
          return (
            <li key={id} className="flex items-center gap-3 bg-surface px-4 py-2.5" data-testid={`perk-${id}`}>
              <span aria-hidden="true" className={`font-mono text-[15px] ${on ? 'text-text' : 'text-text-dim'}`}>
                {on ? '★' : '☆'}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] tracking-[-0.15px] ${on ? 'text-text' : 'text-text-dim'}`}>{t(perkNameKey(id))}</span>
                <span className="block text-[13px] tracking-[-0.13px] text-text-dim">{t(perkDescKey(id))}</span>
              </span>
              <Badge variant={on ? 'accent' : 'neutral'}>{on ? t('stats.perkUnlocked') : t('stats.perkLocked')}</Badge>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[13px] tracking-[-0.13px] text-text-dim">{t('stats.perksNote')}</p>
    </div>
  );
}
