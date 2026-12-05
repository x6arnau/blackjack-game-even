// Number and gauge formats for the HUD. Thousands are grouped with ',' (en) or '.' (es);
// signs use ASCII '+' / '-'. Gauges use only glyphs the glasses font has (█ ▒ ▃▅▇).
import type { Lang } from '../store/settings';

/** 1250 → '1,250' (en) / '1.250' (es). Rounds to whole caps. */
export function formatCaps(n: number, lang: Lang): string {
  const v = Number.isFinite(n) ? Math.round(n) : 0;
  const digits = String(Math.abs(v));
  const sep = lang === 'es' ? '.' : ',';
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += sep;
    out += digits[i];
  }
  return v < 0 ? `-${out}` : out;
}

/** '+75', '-50', '0'. */
export function formatSigned(n: number, lang: Lang): string {
  const v = Number.isFinite(n) ? Math.round(n) : 0;
  if (v > 0) return `+${formatCaps(v, lang)}`;
  return formatCaps(v, lang);
}

/** Payout multiplier as a ratio: 1.5 → '3:2', 1.2 → '6:5', 2 → '2:1'. */
export function formatRatio(multiplier: number): string {
  for (let d = 1; d <= 20; d++) {
    const n = multiplier * d;
    if (Math.abs(n - Math.round(n)) < 1e-9) return `${Math.round(n)}:${d}`;
  }
  return `${multiplier}:1`;
}

/** 0.4567 → '46%'. */
export function formatPct(fraction: number): string {
  const v = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  return `${Math.round(v * 100)}%`;
}

/** Cells of the level gauge everywhere (status bar, perks foot): a fixed length, so it always ends at the same x. */
export const GAUGE_CELLS = 6;
export const GAUGE_FULL = '█';
/** Empty cell: a shaded block, so an empty gauge reads as a track, never as a divider line. */
export const GAUGE_EMPTY = '▒';

/** A gauge of `cells` cells: '██▒▒▒▒'. At least one filled cell once the value is above 0. */
export function gauge(fraction: number, cells = GAUGE_CELLS): string {
  const n = Math.max(0, Math.floor(cells));
  const f = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  let full = Math.round(f * n);
  if (f > 0 && full === 0 && n > 0) full = 1;
  if (f < 1 && full === n && n > 0) full = n - 1;
  return GAUGE_FULL.repeat(full) + GAUGE_EMPTY.repeat(n - full);
}

// Starts at ▃: a lone ▁ reads like the '_' prompt cursor.
const STREAK_RAMP = ['▃', '▅', '▇'];

/** Rising blocks for a win streak (one block per win after the first): 0–1 → '', 3 → '▃▅', 9 → '▃▅▇'. */
export function streakRamp(streak: number): string {
  const n = Math.max(0, Math.min(STREAK_RAMP.length, Math.floor(streak) - 1));
  return STREAK_RAMP.slice(0, n).join('');
}
