// Bottom status bar (TABLE / SPLIT 2 hands, brightness 2):
//   CAPS 1,250 · STREAK ▃▅ ×3 · LVL 4 ██▒▒▒▒                    +45 XP
// The streak ramp starts at ▃ (a lone ▁ reads like the '_' cursor); ×0 shows no ramp. The level
// gauge has a fixed length (GAUGE_CELLS), so it ends at the same x on every screen; the XP gain of
// the last round is right-aligned to the row's end (COL_R). When the row is too narrow (huge caps),
// the XP gain goes first, then the gauge.
import type { GameState } from '../../domain/game';
import { levelProgress } from '../../domain/progression';
import { t, type Lang } from '../../i18n';
import { formatCaps, gauge, streakRamp } from '../../i18n/format';
import { fits } from './common';
import { alignRow, fitLine } from '../utils';

export function statusBar(game: GameState, lang: Lang, px: number, xpGain?: number): string {
  const streak = game.stats.currentStreak;
  const ramp = streakRamp(streak);
  const streakPart = `${t(lang, 'bar.streak')} ${ramp ? `${ramp} ` : ''}×${streak}`;
  const lp = levelProgress(game.progression.xp);
  const levelFrac = lp.needed > 0 ? lp.into / lp.needed : 0;
  const head = `${t(lang, 'bar.caps')} ${formatCaps(game.caps, lang)} · ${streakPart} · ${t(lang, 'bar.level', { n: lp.level })}`;
  const withGauge = `${head} ${gauge(levelFrac)}`;
  if (xpGain && xpGain > 0) {
    const xp = t(lang, 'bar.xp', { n: xpGain });
    if (fits(`${withGauge}   ${xp}`, px)) return alignRow(withGauge, xp, px);
  }
  if (fits(withGauge, px)) return withGauge;
  return fitLine(head, px);
}
