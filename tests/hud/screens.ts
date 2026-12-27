// npm run screens [-- --skip-run]
// Runs every HUD scenario in English and Spanish on the simulator (unless --skip-run), then:
//   docs/screenshots/<lang>/NN-<slug>.png   576×288, original simulator RGBA with transparency
//   README.md                               the table between the screens markers, rewritten
// Every capture is checked first (size, not blank); nothing is written if one is missing.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { decodePng, litPixels } from './lib/png';
import { APP_DIR } from './lib/sim';
import { OUT_DIR, runScenarios } from './run-hud';
import { README_SCREENS } from './scenarios';

const LANGS = ['en', 'es'] as const;
const DOCS = path.join(APP_DIR, 'docs', 'screenshots');
const README = path.join(APP_DIR, 'README.md');
const START = '<!-- screens:start -->';
const END = '<!-- screens:end -->';

export function fileName(index: number, slug: string): string {
  return `${String(index + 1).padStart(2, '0')}-${slug}.png`;
}

/** The README gallery: one row per screen, title in both languages, EN and ES shots. */
export function readmeTable(): string {
  const rows = README_SCREENS.map((s, i) => {
    const f = fileName(i, s.slug);
    return `| **${s.en}**<br>${s.es} | ![${s.en}](docs/screenshots/en/${f}) | ![${s.es}](docs/screenshots/es/${f}) |`;
  });
  return ['| Screen / Pantalla | English | Español |', '| --- | --- | --- |', ...rows].join('\n');
}

export function replaceTable(readme: string, table: string): string {
  const a = readme.indexOf(START);
  const b = readme.indexOf(END);
  if (a < 0 || b < a) throw new Error(`README.md has no ${START} … ${END} block`);
  return `${readme.slice(0, a + START.length)}\n${table}\n${readme.slice(b)}`;
}

async function main(): Promise<void> {
  if (!process.argv.includes('--skip-run')) {
    const ok = await runScenarios(null, [...LANGS]);
    if (!ok) {
      console.error('screens: a scenario failed; nothing exported');
      process.exit(1);
    }
  }
  const sets = LANGS.map((lang) => ({
    lang,
    files: README_SCREENS.map((s, i) => {
      const src = path.join(OUT_DIR, lang, `${s.slug}.png`);
      if (!existsSync(src)) throw new Error(`missing capture ${lang}/${s.slug}.png`);
      const raw = readFileSync(src);
      const png = decodePng(raw);
      if (png.width !== 576 || png.height !== 288)
        throw new Error(`${lang}/${s.slug}: ${png.width}×${png.height}`);
      if (litPixels(raw) === 0) throw new Error(`${lang}/${s.slug}: blank`);
      if (litPixels(raw) === png.width * png.height)
        throw new Error('Missing transparent background: ' + src);
      return { name: fileName(i, s.slug), data: raw };
    }),
  }));
  const mobile = LANGS.flatMap((lang) =>
    ['player-turn', 'split'].map((slug) => {
      const data = readFileSync(path.join(OUT_DIR, lang, slug + '-phone.png'));
      if (!litPixels(data)) throw new Error('Empty phone capture');
      return { name: lang + '-' + slug + '.png', data };
    }),
  );
  const phoneDir = path.join(APP_DIR, 'docs', 'mobile');
  mkdirSync(phoneDir, { recursive: true });
  for (const file of mobile) writeFileSync(path.join(phoneDir, file.name), file.data);
  for (const { lang, files } of sets) {
    const dir = path.join(DOCS, lang);
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) if (/^\d\d-[\w-]+\.png$/.test(f)) rmSync(path.join(dir, f));
    for (const f of files) writeFileSync(path.join(dir, f.name), f.data);
    console.log(`screens: ${files.length} → docs/screenshots/${lang}`);
  }
  writeFileSync(README, replaceTable(readFileSync(README, 'utf8'), readmeTable()));
  console.log('screens: README table updated');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? ''))
  void main();
