// Domain cards → raster sprites → PNG bytes, memoized by content. The same key always returns the
// same `number[]` instance, so re-rendering an unchanged table is cheap and the session's hash
// dedupe never resends a frame. The cache is a small LRU (cascades, split columns, DEALTRON, logo,
// perks).
import { rankOf, suitOf, type Card } from '../domain/cards';
import type { PerkId } from '../domain/progression';
import { renderCascade, renderSplitColumns, type SplitCellArt, type SpriteCard } from './raster/card-sprites';
import { renderDealtron, type Expression } from './raster/dealtron';
import { renderLogo } from './raster/logo';
import { renderPerkArt } from './raster/perk-art';

/** A card as the HUD sees it: null = face down. */
export type TableCard = Card | null;

export interface SplitCell {
  cards: readonly TableCard[];
  label: string;
  active: boolean;
  /** 1 = full brightness, 0.3 inactive, 0.25 lost. */
  dim: number;
  /** Total while playing, signed net once settled. */
  value?: string;
  bet?: number;
  doubled?: boolean;
}

export const SPRITE_CACHE_MAX = 96;

const cache = new Map<string, number[]>();

function memo(key: string, make: () => number[]): number[] {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const png = make();
  cache.set(key, png);
  while (cache.size > SPRITE_CACHE_MAX) {
    const oldest = cache.keys().next().value as string;
    cache.delete(oldest);
  }
  return png;
}

export function clearSpriteCache(): void {
  cache.clear();
}

export function spriteCacheSize(): number {
  return cache.size;
}

export function toSpriteCard(card: TableCard): SpriteCard {
  if (card === null) return null;
  return { rank: rankOf(card), suit: suitOf(card) };
}

function cardsKey(cards: readonly TableCard[]): string {
  return cards.map((c) => (c === null ? 'x' : String(c))).join('.');
}

/**
 * One hand as a diagonal cascade (100×144). `dealerValue` (split mode) draws the dealer header
 * (mini DEALTRON + total) above the cards.
 */
export function cascadePng(cards: readonly TableCard[], opts: { dim?: number; scanlines: boolean; dealerValue?: string }): number[] {
  const dim = opts.dim ?? 1;
  const header = opts.dealerValue === undefined ? '-' : `h${opts.dealerValue}`;
  const key = `cascade|${cardsKey(cards)}|${dim}|${header}|${opts.scanlines ? 1 : 0}`;
  return memo(key, () =>
    renderCascade(cards.map(toSpriteCard), { dim, scanlines: opts.scanlines, dealerValue: opts.dealerValue }).toPng(),
  );
}

function cellKey(c: SplitCell): string {
  return `${cardsKey(c.cards)}:${c.label}:${c.active ? 1 : 0}:${c.dim}:${c.value ?? ''}:${c.bet ?? ''}:${c.doubled ? 1 : 0}`;
}

function cellArt(c: SplitCell): SplitCellArt {
  return { ...c, cards: c.cards.map(toSpriteCard) };
}

/** A 226×144 split image: two hand columns (header + cascade); null leaves a column empty. */
export function splitColumnsPng(cells: readonly (SplitCell | null)[], scanlines: boolean): number[] {
  const key = `split|${cells
    .slice(0, 2)
    .map((c) => (c ? cellKey(c) : '-'))
    .join('/')}|${scanlines ? 1 : 0}`;
  return memo(key, () => renderSplitColumns(cells.slice(0, 2).map((c) => (c ? cellArt(c) : null)), scanlines).toPng());
}

export function botPng(expression: Expression, scanlines: boolean): number[] {
  return memo(`bot|${expression}|${scanlines ? 1 : 0}`, () => renderDealtron(expression, scanlines).toPng());
}

export function logoPng(scanlines: boolean): number[] {
  return memo(`logo|${scanlines ? 1 : 0}`, () => renderLogo(scanlines).toPng());
}

export function perkPng(id: PerkId, unlocked: boolean, scanlines: boolean): number[] {
  return memo(`perk|${id}|${unlocked ? 1 : 0}|${scanlines ? 1 : 0}`, () => renderPerkArt(id, unlocked, scanlines).toPng());
}
