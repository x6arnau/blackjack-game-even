// BOOT: the typed start-up sequence (text only, so the glasses never show a black screen).
// Revealed in 3 chunks by the controller; the last visible line ends with the '_' cursor.
import { effectiveRules } from '../../domain/game';
import { t } from '../../i18n';
import { formatCaps } from '../../i18n/format';
import { LAYOUT_BOOT } from '../layouts';
import type { HudRenderState } from '../types';
import { boxPx, contextMenu, finalize, leader } from './common';
import type { ViewInput } from './types';

export const BOOT_CHUNKS = 3;

/** Right edge of the dot-leader rows: OK / ONLINE / ERROR / the caps all end here. */
export const LEADER_PX = 470;

/** Boot lines grouped by chunk. */
export function bootChunks(input: ViewInput): string[][] {
  const { lang, game } = input;
  const px = Math.min(LEADER_PX, boxPx(LAYOUT_BOOT, 'body'));
  return [
    [t(lang, 'boot.title'), '', leader(t(lang, 'boot.load'), t(lang, 'boot.ok'), px), leader(t(lang, 'boot.unit'), t(lang, 'boot.online'), px)],
    [
      leader(t(lang, 'boot.shuffle', { n: String(effectiveRules(game).decks) }), t(lang, 'boot.ok'), px),
      leader(t(lang, 'boot.luck'), t(lang, 'boot.error'), px),
      t(lang, 'boot.ignored'),
    ],
    [leader(t(lang, 'boot.caps'), formatCaps(game.caps, lang), px), t(lang, 'boot.welcome')],
  ];
}

export function composeBoot(input: ViewInput): HudRenderState {
  const chunk = Math.max(1, Math.min(BOOT_CHUNKS, input.ui.bootChunk));
  const lines = bootChunks(input).slice(0, chunk).flat();
  if (input.ui.bootCursor) lines[lines.length - 1] = `${lines[lines.length - 1]}_`;
  return {
    screen: 'boot',
    variant: `chunk${chunk}`,
    layout: LAYOUT_BOOT,
    textContents: finalize(LAYOUT_BOOT, { body: lines.join('\n') }),
    images: {},
    menu: contextMenu(input.lang),
  };
}
