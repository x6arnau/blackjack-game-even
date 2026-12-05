// Contextual menu helpers (adapted from routex, MIT). The menu must stay identical for the whole
// round: changing it forces a page rebuild, which clears every image. Labels come from the caller
// (i18n lives outside the glasses layer); items are numbered 1…n in the given order.
import { MenuContainerProperty, MenuItemProperty } from '@evenrealities/even_hub_sdk';
import type { MenuItem } from './types';
import { MENU_ITEM_BYTES, truncateBytes } from './utils';

/** Wasteland 21 menu item ids (plan: Stats, Help, Rules, Menu; no exit item). */
export const MENU_ITEM = {
  stats: 1,
  help: 2,
  rules: 3,
  menu: 4,
} as const;

export type MenuItemId = (typeof MENU_ITEM)[keyof typeof MENU_ITEM];

/** SDK limit: at most 10 items per contextual menu. */
export const MENU_MAX_ITEMS = 10;

/** Labels → menu items (ids 1…n, names cut to 32 UTF-8 bytes, at most 10 items). */
export function menuItems(labels: readonly string[]): MenuItem[] {
  return labels
    .slice(0, MENU_MAX_ITEMS)
    .map((label, i) => ({ itemID: i + 1, itemName: truncateBytes(label || ' ', MENU_ITEM_BYTES) }));
}

export function toMenuContainer(items: readonly MenuItem[]): MenuContainerProperty {
  return new MenuContainerProperty({
    menuItems: items.map((item) => new MenuItemProperty({ itemID: item.itemID, itemName: item.itemName })),
  });
}

export function isMenuItemId(value: number): value is MenuItemId {
  return Number.isInteger(value) && value >= 1 && value <= 4;
}
