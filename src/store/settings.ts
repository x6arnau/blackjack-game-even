// User settings (key `w21.settings`): language, CRT scanlines and rule overrides.
import { sanitizeRulesPatch, type RulesConfig } from '../domain/rules';
import { readKey, writeKey, type StorageBackend } from './storage';

export type Lang = 'en' | 'es';

export interface Settings {
  v: 1;
  /** null = follow the device language. */
  lang: Lang | null;
  scanlines: boolean;
  /** Rule changes on top of DEFAULT_RULES. */
  ruleOverrides: Partial<RulesConfig>;
}

export const SETTINGS_VERSION = 1;

export function defaultSettings(): Settings {
  return { v: 1, lang: null, scanlines: true, ruleOverrides: {} };
}

export function sanitizeSettings(input: unknown): Settings {
  const d = defaultSettings();
  if (typeof input !== 'object' || input === null) return d;
  const src = input as Record<string, unknown>;
  return {
    v: 1,
    lang: src.lang === 'en' || src.lang === 'es' ? src.lang : null,
    scanlines: typeof src.scanlines === 'boolean' ? src.scanlines : d.scanlines,
    ruleOverrides: sanitizeRulesPatch(src.ruleOverrides),
  };
}

/** Stored settings, or defaults when missing / unreadable / another schema version. */
export function loadSettings(backend: StorageBackend): Settings {
  const raw = readKey(backend, 'settings');
  if (raw === null) return defaultSettings();
  try {
    const value = JSON.parse(raw) as unknown;
    if (typeof value !== 'object' || value === null || (value as { v?: unknown }).v !== SETTINGS_VERSION) return defaultSettings();
    return sanitizeSettings(value);
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(backend: StorageBackend, settings: Settings): boolean {
  return writeKey(backend, 'settings', JSON.stringify(sanitizeSettings(settings)));
}
