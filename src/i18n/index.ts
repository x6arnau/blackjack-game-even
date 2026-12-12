// Typed HUD message lookup: t(lang, key, params) with `{name}` placeholders. Number params are
// formatted as caps (thousands separator per language); strings are inserted as they are.
import type { PerkId } from '../domain/progression';
import { QUIP_COUNT, type QuipCategory } from '../domain/quips';
import type { Lang } from '../store/settings';
import { en, type MessageKey } from './en';
import { es } from './es';
import { formatCaps } from './format';

export type { MessageKey } from './en';
export type { Lang } from '../store/settings';

export const LANGS: readonly Lang[] = ['en', 'es'];

export const MESSAGES: Readonly<Record<Lang, Readonly<Record<MessageKey, string>>>> = { en, es };

export type MsgParams = Record<string, string | number>;

/** Looks up `key` and fills `{name}` placeholders. Unknown placeholders are left as they are. */
export function t(lang: Lang, key: MessageKey, params?: MsgParams): string {
  const template = MESSAGES[lang][key] ?? en[key];
  if (!params) return template;
  return template.replace(/\{([a-zA-Z]+)\}/g, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? formatCaps(value, lang) : value;
  });
}

/** HUD language: the setting when set, else the device language (es* → es), else en. */
export function resolveLang(setting: string | null | undefined, navigatorLanguage: string | undefined): Lang {
  if (setting === 'es' || setting === 'en') return setting;
  return navigatorLanguage?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

/** Message key of a dealer quip (`index` wraps into 0..QUIP_COUNT-1). */
export function quipKey(category: QuipCategory, index: number): MessageKey {
  const i = ((Math.floor(index) % QUIP_COUNT) + QUIP_COUNT) % QUIP_COUNT;
  return `quip.${category}.${i}` as MessageKey;
}

export function quipText(lang: Lang, category: QuipCategory, index: number): string {
  return t(lang, quipKey(category, index));
}

export type PerkField = 'name' | 'cond' | 'desc';

export function perkKey(id: PerkId, field: PerkField): MessageKey {
  return `perk.${id}.${field}` as MessageKey;
}

export function perkText(lang: Lang, id: PerkId, field: PerkField): string {
  return t(lang, perkKey(id, field));
}
