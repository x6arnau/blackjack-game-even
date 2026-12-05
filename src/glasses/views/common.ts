// Shared view helpers: measured line fitting (pretext), header rows, leaders and columns, the
// contextual menu, and `finalize`, the last guard that cuts every text container to its box.
import { t, type Lang, type MessageKey } from '../../i18n';
import { textBox } from '../layouts';
import { MENU_ITEM, menuItems } from '../menu';
import type { LayoutDescriptor, MenuItem } from '../types';
import { alignRow, fitLine, getTextWidth, pxTruncate } from '../utils';

export { getTextWidth };

export function fits(text: string, px: number): boolean {
  return getTextWidth(text) <= px;
}

/** The first candidate that fits `px`; the last one cut to `px` when none does. */
export function firstFit(candidates: readonly string[], px: number): string {
  for (const c of candidates) if (fits(c, px)) return c;
  return fitLine(candidates[candidates.length - 1] ?? '', px);
}

/** Joins `parts` with `sep`, dropping parts from the end until the line fits. */
export function joinFit(parts: readonly string[], sep: string, px: number): string {
  for (let n = parts.length; n > 0; n--) {
    const line = parts.slice(0, n).join(sep);
    if (fits(line, px)) return line;
  }
  return fitLine(parts[0] ?? '', px);
}

const SPACE_PX = getTextWidth(' ') || 5;
const DOT_PX = getTextWidth('.') || 4;

/** `LEFT ........ RIGHT` filling `px` (dot leaders, terminal style). */
export function leader(left: string, right: string, px: number): string {
  const room = px - getTextWidth(left) - getTextWidth(right) - 2 * SPACE_PX - 2;
  if (room < DOT_PX * 2) return alignRow(left, right, px);
  return `${left} ${'.'.repeat(Math.floor(room / DOT_PX))} ${right}`;
}

/** A `LEFT\tRIGHT` line as two columns: the right part starts at `colPx`. */
export function columns(line: string, colPx: number, px: number): string {
  const tab = line.indexOf('\t');
  if (tab < 0) return fitLine(line, px);
  const left = line.slice(0, tab);
  const right = line.slice(tab + 1);
  const pad = Math.max(SPACE_PX * 2, colPx - getTextWidth(left));
  // Nearest space count: the column starts within ±2 px of colPx (spaces are 5 px wide).
  return fitLine(`${left}${' '.repeat(Math.max(2, Math.round(pad / SPACE_PX)))}${right}`, px);
}

/** Header row: tabs on the left, a status block on the right (left part cut first). */
export function headerRow(left: string, right: string, px: number): string {
  if (fits(`${left}  ${right}`, px)) return alignRow(left, right, px);
  return alignRow(pxTruncate(left, Math.max(0, px - getTextWidth(right) - 3 * SPACE_PX)), right, px);
}

export type TabId = 'table' | 'stats' | 'perks' | 'help' | 'rules';

/** The tab strip shown on TABLE, STATS, PERKS, HELP and RULES (same order everywhere). */
export const TAB_IDS: readonly TabId[] = ['table', 'stats', 'perks', 'help', 'rules'];

const TAB_KEYS: Readonly<Record<TabId, MessageKey>> = {
  table: 'tab.table',
  stats: 'tab.stats',
  perks: 'tab.perks',
  help: 'tab.help',
  rules: 'tab.rules',
};

/** Gap from one tab label's end to the next one's start: room for ']' + '[' and a space. */
export const TAB_GAP_PX = 17;

/**
 * `[TABLE] STATS  PERKS  HELP  RULES`: the selected tab in brackets. Every label after the first
 * starts at a fixed, measured x (previous labels + TAB_GAP_PX), whatever is selected: the spaces
 * before it (and before its '[') are chosen to land closest to that x, so labels move at most a
 * few px (5-px spaces, kerned brackets) when the selection changes. The first label starts the row
 * (same x as every other row); selected, it gets its '[' in front.
 */
export function tabStrip(lang: Lang, selected: TabId): string {
  const labels = TAB_IDS.map((id) => t(lang, TAB_KEYS[id]));
  let out = '';
  let target = 0;
  labels.forEach((label, i) => {
    const sel = TAB_IDS[i] === selected;
    const open = sel ? '[' : '';
    if (i > 0) {
      let best = 1;
      let err = Infinity;
      for (let n = 1; n <= 8; n++) {
        const e = Math.abs(getTextWidth(`${out}${' '.repeat(n)}${open}`) - target);
        if (e < err) {
          err = e;
          best = n;
        }
      }
      out += ' '.repeat(best);
    }
    out += `${open}${label}${sel ? ']' : ''}`;
    target += getTextWidth(label) + TAB_GAP_PX;
  });
  return out;
}

/** Tab strip on the left, `┃ STATUS` right-aligned (the '┃ ' goes first when the row is full). */
export function tabHeader(lang: Lang, selected: TabId, status: string, px: number): string {
  const strip = tabStrip(lang, selected);
  for (const right of [`┃ ${status}`, status]) {
    if (fits(`${strip}  ${right}`, px)) return alignRow(strip, right, px);
  }
  return headerRow(strip, status, px);
}

/** Contextual menu: the same on every page (changing it forces a rebuild). */
export function contextMenu(lang: Lang): MenuItem[] {
  const labels: string[] = [];
  labels[MENU_ITEM.stats - 1] = t(lang, 'cmenu.stats');
  labels[MENU_ITEM.help - 1] = t(lang, 'cmenu.help');
  labels[MENU_ITEM.rules - 1] = t(lang, 'cmenu.rules');
  labels[MENU_ITEM.menu - 1] = t(lang, 'cmenu.menu');
  return menuItems(labels);
}

/**
 * Cuts every text container of `layout` to its measured box: each line fits the inner width and
 * there are no more lines than the box holds. Missing containers get ' ' (never empty).
 */
export function finalize(layout: LayoutDescriptor, contents: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of layout.text) {
    const name = d.containerName;
    const raw = contents[name];
    if (name === 'evt' || raw === undefined || raw === '') {
      out[name] = ' ';
      continue;
    }
    const box = textBox(layout, name);
    out[name] = raw
      .split('\n')
      .slice(0, box.lines)
      .map((line) => (fits(line, box.px) ? line : fitLine(line, box.px)))
      .join('\n');
  }
  return out;
}

/** Inner width of a text container. */
export function boxPx(layout: LayoutDescriptor, name: string): number {
  return textBox(layout, name).px;
}
