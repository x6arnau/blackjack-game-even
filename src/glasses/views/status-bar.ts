// Player stats block under the YOU text (TABLE only, 2 lines, brightness 2):
//   STREAK ▃▅ ×3  +45 XP
//   LVL 4 ██▒▒▒
// The streak ramp starts at ▃ (a lone ▁ reads like the '_' cursor); ×0 shows no ramp. The level
// gauge has a fixed length (BAR_GAUGE_CELLS, sized so two-digit levels keep it in the 180-px
// column). After a round the XP gain follows the streak; when that line is full it replaces the
// gauge instead ('LVL 4  +45 XP'). The caps live in the header.
import type { GameState } from '../../domain/game';
import { levelProgress } from '../../domain/progression';
import { t, type Lang } from '../../i18n';
import { gauge, streakRamp } from '../../i18n/format';
import { fits } from './common';
import { fitLine } from '../utils';

export const BAR_GAUGE_CELLS = 5;

export function statusBar(game: GameState, lang: Lang, px: number, xpGain?: number): string {
  const streak = game.stats.currentStreak;
  const ramp = streakRamp(streak);
  let streakLine = `${t(lang, 'bar.streak')} ${ramp ? `${ramp} ` : ''}×${streak}`;
  const lp = levelProgress(game.progression.xp);
  const levelFrac = lp.needed > 0 ? lp.into / lp.needed : 0;
  const level = t(lang, 'bar.level', { n: lp.level });
  const withGauge = `${level} ${gauge(levelFrac, BAR_GAUGE_CELLS)}`;
  let levelLine = fits(withGauge, px) ? withGauge : level;
  if (xpGain && xpGain > 0) {
    const xp = t(lang, 'bar.xp', { n: xpGain });
    if (fits(`${streakLine}  ${xp}`, px)) streakLine = `${streakLine}  ${xp}`;
    else if (fits(`${level}  ${xp}`, px)) levelLine = `${level}  ${xp}`;
  }
  return `${fitLine(streakLine, px)}\n${fitLine(levelLine, px)}`;
}
