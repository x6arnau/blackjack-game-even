// HELP tab: the glasses controls and a summary of the table rules currently set (DEFAULT_RULES +
// the overrides from Settings).
import { Card, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'even-toolkit/web';
import type { PhoneKey } from '../i18n/phone';
import { usePhone } from './context';
import { ScreenTitle, SectionTitle } from './ui';

const CONTROLS: ReadonlyArray<{ gesture: PhoneKey; action: PhoneKey }> = [
  { gesture: 'help.swipe', action: 'help.swipeDo' },
  { gesture: 'help.tap', action: 'help.tapDo' },
  { gesture: 'help.double', action: 'help.doubleDo' },
  { gesture: 'help.long', action: 'help.longDo' },
  { gesture: 'help.menu', action: 'help.menuDo' },
];

/** Blackjack payout multiplier as odds: 1.5 -> 3:2, 1.2 -> 6:5, 2 -> 2:1. */
export function payoutOdds(multiplier: number): string {
  for (let den = 1; den <= 10; den++) {
    const num = multiplier * den;
    if (Math.abs(num - Math.round(num)) < 1e-9) return `${Math.round(num)}:${den}`;
  }
  return `${multiplier}:1`;
}

export function HelpScreen() {
  const { ruleSettings: r, t, n } = usePhone();
  const rules: string[] = [
    t('rules.goal'),
    t('rules.blackjack', { payout: payoutOdds(r.blackjackPayout) }),
    r.decks === 1 ? t('rules.shoe.one') : t('rules.shoe.other', { n: r.decks }),
    t(r.hitSoft17 ? 'rules.dealer.h17' : 'rules.dealer.s17'),
    t(r.das ? 'rules.double.das' : 'rules.double.noDas'),
    t('rules.split', { n: r.maxHands }),
    t(r.lateSurrender ? 'rules.surrender.on' : 'rules.surrender.off'),
    ...(r.insurance ? [t('rules.insurance')] : []),
    t('rules.bets', { min: n(r.minBet), max: n(r.maxBet), start: n(r.startCaps), refill: n(r.refillCaps) }),
  ];

  return (
    <div className="px-3 pb-8">
      <ScreenTitle title={t('help.title')} />

      <SectionTitle>{t('help.controls')}</SectionTitle>
      <Table aria-label={t('help.controls')}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{t('help.gesture')}</TableHead>
            <TableHead scope="col">{t('help.action')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {CONTROLS.map((row) => (
            <TableRow key={row.gesture}>
              <TableHead scope="row" className="align-top whitespace-normal font-mono text-[13px] uppercase text-text">
                {t(row.gesture)}
              </TableHead>
              <TableCell className="whitespace-normal text-text">{t(row.action)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-2 text-[13px] tracking-[-0.13px] text-text-dim">{t('help.ring')}</p>

      <SectionTitle>{t('help.rules')}</SectionTitle>
      <p className="mb-2 text-[13px] tracking-[-0.13px] text-text-dim">{t('help.rulesNote')}</p>
      <Card padding="sm">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] tracking-[-0.15px] text-text" data-testid="rules">
          {rules.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>
      <p className="mt-3 text-[13px] tracking-[-0.13px] text-text-dim">{t('play.disclaimer')}</p>
    </div>
  );
}
