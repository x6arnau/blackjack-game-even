// HUD layout and render-state types (slim, generic version of routex's types.ts).
// The session only knows layouts and contents; screen view models live with the views.

/** `textColor` brightness 0–4 (SDK 0.0.14+). */
export type TextColor = 0 | 1 | 2 | 3 | 4;

interface ContainerGeometry {
  containerID: number;
  containerName: string;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  /** Set on every container of a page or on none (all-or-nothing). */
  zOrderIndex?: number;
}

export interface TextDescriptor extends ContainerGeometry {
  borderWidth: number;
  borderColor: number;
  borderRadius: number;
  paddingLength: number;
  isEventCapture: 0 | 1;
  /** Default brightness at create/rebuild; `textColors` in the render state overrides it. */
  textColor?: TextColor;
}

export interface ListDescriptor extends ContainerGeometry {
  borderWidth: number;
  borderColor: number;
  borderRadius: number;
  paddingLength: number;
  isEventCapture: 0 | 1;
  itemWidth: number;
  isItemSelectBorderEn: 0 | 1;
}

export type ImageDescriptor = ContainerGeometry;

export interface LayoutDescriptor {
  /** Stable page key, e.g. `menu`, `table`, `table.text`. Used in logs and the page signature. */
  key: string;
  text: TextDescriptor[];
  list: ListDescriptor[];
  image: ImageDescriptor[];
}

export interface MenuItem {
  itemID: number;
  itemName: string;
}

export interface HudRenderState {
  /** Screen id (e.g. `boot`, `menu`, `table`, `info`, `perks`). */
  screen: string;
  /** Builder variant (e.g. `insurance`, `dealer`, `stats`). Logged as `screen:variant`. */
  variant?: string;
  layout: LayoutDescriptor;
  /** Text by containerName (every text container of the layout). */
  textContents: Record<string, string>;
  /** Brightness overrides by containerName; changes are sent with textContainerUpgrade. */
  textColors?: Record<string, TextColor>;
  /** List items by containerName (lists cannot be updated in place: a change rebuilds). */
  listItems?: Record<string, string[]>;
  /** PNG bytes by image containerName; `null` = nothing to send yet. */
  images: Record<string, number[] | null>;
  /** Contextual menu; omitted = no menu (a rebuild without menuObject clears it). */
  menu?: MenuItem[];
  /** Image containers to send first (e.g. the active hand). */
  imagePriority?: string[];
}
