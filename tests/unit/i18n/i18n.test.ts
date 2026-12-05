// HUD copy: key parity, placeholders, interpolation, formats, glyph coverage in the glasses font,
// quip / perk completeness and fit, terminal style, and the forbidden-terms guard.
import { readFileSync } from 'node:fs';
import { getAdvW, getTextWidth } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import { PERK_IDS } from '../../../src/domain/progression';
import { QUIP_CATEGORIES, QUIP_COUNT } from '../../../src/domain/quips';
import { LAYOUT_PERKS, LAYOUT_TABLE, textBox } from '../../../src/glasses/layouts';
import { MENU_ITEM_BYTES, utf8Bytes, wrapText } from '../../../src/glasses/utils';
import { en, type MessageKey } from '../../../src/i18n/en';
import { es } from '../../../src/i18n/es';
import { formatCaps, formatPct, formatRatio, formatSigned, GAUGE_CELLS, gauge, streakRamp } from '../../../src/i18n/format';
import { LANGS, MESSAGES, perkKey, perkText, quipKey, quipText, resolveLang, t } from '../../../src/i18n';
import { perkNameKey, pt } from '../../../src/i18n/phone';

const KEYS = Object.keys(en) as MessageKey[];
const placeholders = (s: string) => [...s.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]).sort();

/** Sample values for every placeholder used in the copy (long ones, to stress widths). */
const SAMPLE: Record<string, string | number> = {
  n: 88_888,
  total: 12,
  bet: 500,
  caps: 999_990,
  card: '10',
  hand: 'SOFT 18',
  min: 10,
  max: 500,
  from: '16',
  to: '21',
  name: 'CALCULATED RISK',
  cond: 'WIN AFTER 5 LOSSES IN A ROW',
  ratio: '3:2',
  pct: '75',
  level: 88,
  cards: '5',
};

function filled(lang: 'en' | 'es', key: MessageKey): string {
  return t(lang, key, SAMPLE);
}

describe('i18n tables', () => {
  it('es and en have exactly the same keys', () => {
    expect(Object.keys(es).sort()).toEqual([...KEYS].sort());
  });

  it('both languages use the same placeholders per key, and every placeholder has a sample', () => {
    for (const key of KEYS) {
      expect(placeholders(es[key]), key).toEqual(placeholders(en[key]));
      for (const p of placeholders(en[key])) expect(SAMPLE[p], `${key} {${p}}`).toBeDefined();
    }
  });

  it('every string (with sample params) only uses glyphs of the glasses font', () => {
    const bad: string[] = [];
    for (const lang of LANGS) {
      for (const key of KEYS) {
        for (const ch of filled(lang, key)) {
          if (ch === '\t') continue; // help column separator, replaced by spaces in the view
          if (!(getAdvW(ch.codePointAt(0)!) > 0)) bad.push(`${lang}:${key} U+${ch.codePointAt(0)!.toString(16)} (${ch})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('never uses the missing glyphs (♦ ║╔╗╚╝ ░▓▐▀ ✓✔✗✘ ▸► ☢☠) nor emoji', () => {
    // Emoji live in the supplementary planes (or need the U+FE0F presentation selector).
    const missing = /[♦║╔╗╚╝░▓▐▀✓✔✗✘▸►☢☠️]|[\u{1F000}-\u{1FFFF}]/u;
    for (const lang of LANGS) for (const key of KEYS) expect(MESSAGES[lang][key], `${lang}:${key}`).not.toMatch(missing);
  });

  it('terminal style: ALL CAPS (the OS version tag aside)', () => {
    for (const lang of LANGS) {
      for (const key of KEYS) {
        if (key === 'boot.title') continue;
        const text = MESSAGES[lang][key].replace(/\{[a-zA-Z]+\}/g, '');
        expect(text, `${lang}:${key}`).toBe(text.toUpperCase());
      }
    }
  });

  it('has 8 quips per category in both languages, all different, each fitting the message line', () => {
    const msg = textBox(LAYOUT_TABLE, 'msg');
    const act = textBox(LAYOUT_TABLE, 'act');
    for (const lang of LANGS) {
      for (const category of QUIP_CATEGORIES) {
        const texts = new Set<string>();
        for (let i = 0; i < QUIP_COUNT; i++) {
          const key = quipKey(category, i);
          expect(KEYS, key).toContain(key);
          const text = quipText(lang, category, i);
          texts.add(text);
          // '> ' prompt + '_' cursor in the message line; level-up quips also show on the action bar.
          expect(getTextWidth(`> ${text}_`), `${lang}:${key}`).toBeLessThanOrEqual(msg.px);
          if (category === 'levelUp') expect(getTextWidth(`> ${text}`)).toBeLessThanOrEqual(act.px);
        }
        expect(texts.size, `${lang}:${category}`).toBe(QUIP_COUNT);
      }
    }
    expect(quipKey('win', 9)).toBe('quip.win.1');
    expect(quipKey('win', -1)).toBe('quip.win.7');
  });

  it('every perk has a name, a condition and a flavour line that fit the HUD', () => {
    const desc = textBox(LAYOUT_PERKS, 'desc');
    const body = textBox(LAYOUT_PERKS, 'body');
    const msg = textBox(LAYOUT_TABLE, 'msg');
    const hint = textBox(LAYOUT_TABLE, 'hint');
    for (const lang of LANGS) {
      const names = new Set<string>();
      for (const id of PERK_IDS) {
        for (const field of ['name', 'cond', 'desc'] as const) expect(KEYS, perkKey(id, field)).toContain(perkKey(id, field));
        const name = perkText(lang, id, 'name');
        const cond = perkText(lang, id, 'cond');
        names.add(name);
        expect(getTextWidth(`▶ ★ ${name}`), `${lang}:${id}`).toBeLessThanOrEqual(body.px);
        // Unlock banner: the name on the message line, level + condition on the hint line.
        expect(getTextWidth(`> ${t(lang, 'msg.perk', { name })}`), `${lang}:${id}`).toBeLessThanOrEqual(msg.px);
        expect(getTextWidth(`${t(lang, 'hint.level', { n: 88 })} · ${cond}`), `${lang}:${id}`).toBeLessThanOrEqual(hint.px);
        // Side panel: the condition, then the flavour line, both whole in the 3 lines.
        const lines = [...wrapText(cond, desc.px, 99), ...wrapText(perkText(lang, id, 'desc'), desc.px, 99)];
        expect(lines.length, `${lang}:${id} ${lines.join(' / ')}`).toBeLessThanOrEqual(desc.lines);
        for (const line of lines) expect(getTextWidth(line), `${lang}:${id} "${line}"`).toBeLessThanOrEqual(desc.px);
      }
      expect(names.size).toBe(PERK_IDS.length);
    }
  });

  it('a perk\'s flavour line does not restate its condition', () => {
    const words = (s: string) => new Set(s.split(/[^A-ZÁÉÍÓÚÑÜ0-9]+/).filter((w) => w.length >= 5 || /\d/.test(w)));
    for (const lang of LANGS) {
      for (const id of PERK_IDS) {
        const cond = words(perkText(lang, id, 'cond'));
        const shared = [...words(perkText(lang, id, 'desc'))].filter((w) => cond.has(w));
        expect(shared, `${lang}:${id}`).toEqual([]);
      }
    }
  });

  it('Spanish gestures and currency are Spanish (TOCA, DESLIZA, MANTÉN; CHAPAS)', () => {
    for (const key of KEYS) {
      expect(es[key], `es:${key}`).not.toMatch(/\b(TAP|SWIPE|HOLD|CAPS)\b/);
      // 'coger' is vulgar in much of Latin America.
      expect(es[key], `es:${key}`).not.toMatch(/\bCOG[EI]/);
    }
    expect(es['hdr.caps']).toBe('CHAPAS {n}');
    expect(es['bar.caps']).toBe('CHAPAS');
  });

  it('English uses one refill verb (SCAVENGE) and no poker FOLD', () => {
    for (const key of KEYS) {
      expect(en[key], `en:${key}`).not.toMatch(/\bREFILL|\bFOLD/);
      expect(es[key], `es:${key}`).not.toMatch(/\bRECARG/);
    }
  });

  it('perk names are identical on the HUD and the phone, in both languages', () => {
    for (const lang of LANGS) {
      for (const id of PERK_IDS) {
        expect(pt(lang, perkNameKey(id)).toLocaleUpperCase(lang), `${lang}:${id}`).toBe(perkText(lang, id, 'name'));
      }
    }
  });

  it('the STATS screen has one name: tab, title menu, contextual menu and phone', () => {
    for (const lang of LANGS) {
      const name = t(lang, 'tab.stats');
      expect(t(lang, 'menu.stats')).toBe(name);
      expect(t(lang, 'cmenu.stats')).toBe(name);
      expect(pt(lang, 'nav.stats').toLocaleUpperCase(lang)).toBe(name);
      expect(pt(lang, 'stats.title').toLocaleUpperCase(lang)).toBe(name);
    }
    // A full word (no trailing period that reads like stray punctuation in '[ESTAD.]').
    expect(t('es', 'tab.stats')).toBe('CIFRAS');
    for (const lang of LANGS) expect(t(lang, 'tab.stats')).not.toMatch(/\./);
  });

  it('contextual menu labels fit 32 bytes', () => {
    for (const lang of LANGS) {
      for (const key of ['cmenu.stats', 'cmenu.help', 'cmenu.rules', 'cmenu.menu'] as const) {
        expect(utf8Bytes(t(lang, key)), `${lang}:${key}`).toBeLessThanOrEqual(MENU_ITEM_BYTES);
      }
    }
  });
});

describe('forbidden terms', () => {
  const FORBIDDEN = /fallout|pip-?boy|vault|nuka|robco|bethesda|wanderer|♦/i;
  const files = ['../../../src/i18n/en.ts', '../../../src/i18n/es.ts', '../../../app.json'];

  for (const file of files) {
    it(`${file.split('/').pop()} has no franchise terms nor ♦`, () => {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(text.match(FORBIDDEN)?.[0] ?? null).toBeNull();
    });
  }

  it('no translated string mentions real money', () => {
    for (const lang of LANGS) {
      for (const key of KEYS) expect(MESSAGES[lang][key], `${lang}:${key}`).not.toMatch(/[$€£]|\b(USD|EUR|DOLLARS?|EUROS?|D[OÓ]LAR(ES)?)\b/);
    }
  });
});

describe('t() and resolveLang()', () => {
  it('fills placeholders and formats numbers per language', () => {
    expect(t('en', 'hdr.caps', { n: 1250 })).toBe('CAPS 1,250');
    expect(t('es', 'hdr.caps', { n: 1250 })).toBe('CHAPAS 1.250');
    expect(t('en', 'act.deal', { bet: 50 })).toBe('DEAL 50');
    expect(t('es', 'act.refill', { n: 1000 })).toBe('CARROÑEAR +1.000 CHAPAS');
    expect(t('en', 'msg.draws', { from: '14', to: '19' })).toBe('DEALER DRAWS… 14 ▶ 19');
    expect(t('en', 'plr.you', {})).toBe('YOU · {hand}');
    expect(t('en', 'menu.play')).toBe('PLAY');
  });

  it('resolves the HUD language: setting first, then the device (es* → es), else en', () => {
    expect(resolveLang('en', 'es-ES')).toBe('en');
    expect(resolveLang('es', 'en-US')).toBe('es');
    expect(resolveLang(null, 'es-MX')).toBe('es');
    expect(resolveLang(null, 'ES')).toBe('es');
    expect(resolveLang(undefined, 'de-DE')).toBe('en');
    expect(resolveLang(null, undefined)).toBe('en');
  });
});

describe('format', () => {
  it('groups thousands per language', () => {
    expect(formatCaps(0, 'en')).toBe('0');
    expect(formatCaps(999, 'en')).toBe('999');
    expect(formatCaps(1250, 'en')).toBe('1,250');
    expect(formatCaps(1250, 'es')).toBe('1.250');
    expect(formatCaps(1_234_567, 'en')).toBe('1,234,567');
    expect(formatCaps(-1500, 'es')).toBe('-1.500');
    expect(formatCaps(Number.NaN, 'en')).toBe('0');
  });

  it('signs, ratios and percentages', () => {
    expect(formatSigned(75, 'en')).toBe('+75');
    expect(formatSigned(-1000, 'es')).toBe('-1.000');
    expect(formatSigned(0, 'en')).toBe('0');
    expect(formatRatio(1.5)).toBe('3:2');
    expect(formatRatio(1.2)).toBe('6:5');
    expect(formatRatio(2)).toBe('2:1');
    expect(formatRatio(1)).toBe('1:1');
    expect(formatPct(0.4567)).toBe('46%');
    expect(formatPct(2)).toBe('100%');
  });

  it('gauges and streak ramps', () => {
    expect(gauge(0, 4)).toBe('▒▒▒▒');
    expect(gauge(1, 4)).toBe('████');
    expect(gauge(0.5, 4)).toBe('██▒▒');
    expect(gauge(0.01, 4)).toBe('█▒▒▒');
    expect(gauge(0.99, 4)).toBe('███▒');
    expect(gauge(5, 3)).toBe('███');
    // Fixed length (the gauge always ends at the same x) and two clearly different glyphs.
    for (const f of [0, 0.3, 0.7, 1]) expect(Array.from(gauge(f))).toHaveLength(GAUGE_CELLS);
    expect(gauge(0)).not.toMatch(/[━─]/);
    expect(streakRamp(0)).toBe('');
    expect(streakRamp(1)).toBe('');
    expect(streakRamp(2)).toBe('▃');
    expect(streakRamp(3)).toBe('▃▅');
    expect(streakRamp(9)).toBe('▃▅▇');
    for (let n = 0; n < 12; n++) expect(streakRamp(n)).not.toContain('▁');
  });
});
