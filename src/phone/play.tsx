// PLAY tab: bankroll, bet, level / XP, whether a hand is in progress, how to start on the glasses
// and the play-money disclaimer. Read-only: the game itself is played on the glasses.
import { Card, Progress } from 'even-toolkit/web';
import { effectiveRules, isBroke, isRoundActive } from '../domain/game';
import { levelProgress } from '../domain/progression';
import { usePhone } from './context';
import { ScreenTitle, SectionTitle } from './ui';

export function PlayScreen() {
  const { state, t, n } = usePhone();
  const lp = levelProgress(state.progression.xp);
  const active = isRoundActive(state);
  const rules = effectiveRules(state);
  const pct = lp.needed > 0 ? Math.round((lp.into / lp.needed) * 100) : 0;

  let table: string;
  if (active && state.round?.phase === 'insurance') table = t('play.handInsurance');
  else if (active) table = t('play.handActive', { bet: n(state.bet) });
  else if (isBroke(state)) table = t('play.broke', { n: n(rules.refillCaps) });
  else table = t('play.handIdle', { bet: n(state.bet) });

  return (
    <div className="px-3 pb-8">
      <ScreenTitle title={t('play.title')} />

      <SectionTitle>{t('play.bankroll')}</SectionTitle>
      <Card>
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-[13px] tracking-[-0.13px] text-text-dim">{t('play.caps')}</dt>
            <dd className="font-mono text-[32px] leading-tight tabular-nums text-text" data-testid="caps">
              {n(state.caps)}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] tracking-[-0.13px] text-text-dim">{t('play.bet')}</dt>
            <dd className="font-mono text-[32px] leading-tight tabular-nums text-text" data-testid="bet">
              {n(state.bet)}
            </dd>
          </div>
        </dl>
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[15px] tracking-[-0.15px] text-text" data-testid="level">
              {t('play.level', { n: lp.level })}
            </p>
            <p className="font-mono text-[13px] tabular-nums text-text-dim">{t('play.xp', { into: n(lp.into), needed: n(lp.needed), next: lp.level + 1 })}</p>
          </div>
          <Progress
            value={pct}
            className="mt-2"
            role="progressbar"
            aria-label={t('play.xpLabel', { next: lp.level + 1 })}
            aria-valuemin={0}
            aria-valuemax={lp.needed}
            aria-valuenow={lp.into}
          />
        </div>
      </Card>

      <SectionTitle>{t('play.table')}</SectionTitle>
      <Card padding="sm">
        <p className="text-[15px] tracking-[-0.15px] text-text" data-testid="table-status">
          {table}
        </p>
        {state.pendingRules && <p className="mt-1 text-[13px] tracking-[-0.13px] text-text-dim">{t('play.pendingRules')}</p>}
      </Card>

      <SectionTitle>{t('play.howTo')}</SectionTitle>
      <Card padding="sm">
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px] tracking-[-0.15px] text-text">
          <li>{t('play.step1')}</li>
          <li>{t('play.step2')}</li>
          <li>{t('play.step3')}</li>
          <li>{t('play.step4')}</li>
        </ol>
      </Card>

      <SectionTitle>{t('play.playMoney')}</SectionTitle>
      <p className="rounded-[6px] border border-border bg-surface-light px-4 py-3 text-[15px] tracking-[-0.15px] text-text" data-testid="disclaimer">
        {t('play.disclaimer')}
      </p>
    </div>
  );
}
