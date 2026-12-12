// PERKS: the 12 cosmetic perks. Left: a scrolling 7-line list ('▶' selected, ★ unlocked, ☆ locked,
// real names shown so the player knows what to chase). Right: the perk art (128×112) and below it
// how to unlock the perk (its condition), plus a flavour line once unlocked. Foot: level + XP gauge
// and hints. Header: the tab strip and 'UNLOCKED n/12'.
import { levelProgress, PERK_IDS } from '../../domain/progression';
import { perkText, t } from '../../i18n';
import { formatCaps, gauge } from '../../i18n/format';
import { LAYOUT_PERKS, textBox } from '../layouts';
import { perkPng } from '../sprites';
import type { HudRenderState } from '../types';
import { wrapText } from '../utils';
import { boxPx, contextMenu, finalize, firstFit, tabHeader } from './common';
import type { ViewInput } from './types';

export function perkIndexOf(index: number): number {
  const n = PERK_IDS.length;
  return ((Math.floor(index) % n) + n) % n;
}

/** Visible slice of the list: [start, start + count) plus scroll markers. */
export function perkWindow(selected: number, total: number, lines: number): { start: number; count: number; above: boolean; below: boolean } {
  if (total <= lines) return { start: 0, count: total, above: false, below: false };
  const edge = lines - 1;
  if (selected < edge) return { start: 0, count: edge, above: false, below: true };
  if (selected >= total - edge) return { start: total - edge, count: edge, above: true, below: false };
  const count = lines - 2;
  const start = Math.max(1, Math.min(total - 1 - count, selected - Math.floor(count / 2)));
  return { start, count, above: true, below: true };
}

export function composePerks(input: ViewInput): HudRenderState {
  const { game, lang } = input;
  const selected = perkIndexOf(input.ui.perkIndex);
  const unlocked = new Set(game.progression.perks);
  const lines = textBox(LAYOUT_PERKS, 'body').lines;
  const win = perkWindow(selected, PERK_IDS.length, lines);
  const list: string[] = [];
  if (win.above) list.push(`     ${t(lang, 'perks.above', { n: win.start })}`);
  for (let i = win.start; i < win.start + win.count; i++) {
    const id = PERK_IDS[i];
    list.push(`${i === selected ? '▶ ' : '     '}${unlocked.has(id) ? '★' : '☆'} ${perkText(lang, id, 'name')}`);
  }
  if (win.below) list.push(`     ${t(lang, 'perks.more', { n: PERK_IDS.length - win.start - win.count })}`);

  const id = PERK_IDS[selected];
  const descBox = textBox(LAYOUT_PERKS, 'desc');
  const cond = wrapText(perkText(lang, id, 'cond'), descBox.px, descBox.lines);
  const flavour = unlocked.has(id) ? wrapText(perkText(lang, id, 'desc'), descBox.px, Math.max(0, descBox.lines - cond.length)) : [];
  const desc = [...cond, ...flavour].join('\n');

  const lp = levelProgress(game.progression.xp);
  const frac = lp.needed ? lp.into / lp.needed : 0;
  const level = t(lang, 'hdr.level', { n: lp.level });
  const xpText = `XP ${formatCaps(lp.into, lang)}/${formatCaps(lp.needed, lang)}`;
  const hints = t(lang, 'perks.foot');
  // The gauge keeps its fixed length (same as the status bar); without room it goes whole.
  const foot = firstFit(
    [`${level} ${gauge(frac)} ${xpText} · ${hints}`, `${level} · ${xpText} · ${hints}`, `${level} ${gauge(frac)} ${xpText}`],
    boxPx(LAYOUT_PERKS, 'foot'),
  );
  const hdr = tabHeader(lang, 'perks', t(lang, 'hdr.perks', { n: unlocked.size, total: PERK_IDS.length }), boxPx(LAYOUT_PERKS, 'hdr'));

  return {
    screen: 'perks',
    variant: id,
    layout: LAYOUT_PERKS,
    textContents: finalize(LAYOUT_PERKS, { hdr, body: list.join('\n'), desc, foot }),
    textColors: unlocked.has(id) ? { desc: 3 } : { desc: 2 },
    images: { imgPerk: perkPng(id, unlocked.has(id), input.scanlines) },
    menu: contextMenu(lang),
  };
}
