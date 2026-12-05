// MENU (root, title / pause screen):
//   hdr  'W21 TERMINAL ┃ LVL 4              ┃ CAPS 1,250'
//   logo image
//   body '[ CONTINUE ]  STATS  PERKS  HELP  RULES'   (4)
//   desc  status of the selected option             (3, overlay on body line 2)
//   hint  '6 DECKS · S17 · BJ 3:2 · BET 10-500'     (2, overlay on body line 3)
//   foot '▲▼ SELECT · TAP OPEN · 2×TAP EXIT'
import { isBroke, isRoundActive } from '../../domain/game';
import { PERK_IDS } from '../../domain/progression';
import { t, type MessageKey } from '../../i18n';
import { LAYOUT_MENU } from '../layouts';
import { logoPng } from '../sprites';
import type { HudRenderState } from '../types';
import { rulesSummary, selectorLine } from './action-bar';
import { boxPx, contextMenu, finalize, firstFit, headerRow } from './common';
import { rulesInForce } from './info';
import { MENU_OPTIONS, type MenuOption, type ViewInput } from './types';

const OPTION_KEYS: Readonly<Record<Exclude<MenuOption, 'play'>, MessageKey>> = {
  stats: 'menu.stats',
  perks: 'menu.perks',
  help: 'menu.help',
  rules: 'menu.rules',
};

export function menuIndexOf(index: number): number {
  const n = MENU_OPTIONS.length;
  return ((Math.floor(index) % n) + n) % n;
}

export function composeMenu(input: ViewInput): HudRenderState {
  const { game, lang, ui } = input;
  const active = isRoundActive(game);
  const selected = menuIndexOf(ui.menuIndex);
  const labels = MENU_OPTIONS.map((o) => (o === 'play' ? t(lang, active ? 'menu.continue' : 'menu.play') : t(lang, OPTION_KEYS[o])));
  const bodyPx = boxPx(LAYOUT_MENU, 'body');
  const options = selectorLine(
    labels.map((l) => ({ full: l, short: l })),
    selected,
    bodyPx,
  );

  let status: string;
  switch (MENU_OPTIONS[selected]) {
    case 'play':
      if (active && game.round) {
        const stake = game.round.hands.reduce((sum, h) => sum + h.bet, 0) + game.round.insurance.bet;
        status = t(lang, 'menu.status.hand', { bet: stake });
      } else status = t(lang, isBroke(game) ? 'menu.status.broke' : 'menu.status.play');
      break;
    case 'stats':
      status = t(lang, 'menu.status.stats');
      break;
    case 'perks':
      status = t(lang, 'menu.status.perks', { n: game.progression.perks.length, total: PERK_IDS.length });
      break;
    case 'help':
      status = t(lang, 'menu.status.help');
      break;
    default:
      status = t(lang, 'menu.status.rules');
  }

  const hdrPx = boxPx(LAYOUT_MENU, 'hdr');
  const hdr = headerRow(
    `${t(lang, 'hdr.terminal')} ┃ ${t(lang, 'hdr.level', { n: game.progression.level })}`,
    `┃ ${t(lang, 'hdr.caps', { n: game.caps })}`,
    hdrPx,
  );
  const foot = firstFit([t(lang, 'menu.foot')], boxPx(LAYOUT_MENU, 'foot'));

  return {
    screen: 'menu',
    variant: MENU_OPTIONS[selected],
    layout: LAYOUT_MENU,
    textContents: finalize(LAYOUT_MENU, {
      hdr,
      body: options,
      desc: firstFit([status], boxPx(LAYOUT_MENU, 'desc')),
      hint: rulesSummary(lang, rulesInForce(game), boxPx(LAYOUT_MENU, 'hint')),
      foot,
    }),
    images: { logo: logoPng(input.scanlines) },
    menu: contextMenu(lang),
  };
}
