// npx tsx tests/hud/contact-sheet.ts <lang> [cols]  →  tests/hud/out/<lang>-sheet.png
// All README screenshots (plus the 3- and 4-hand splits) of one language in a labelled-order grid (green on black), for review.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { decodePng } from './lib/png';
import { OUT_DIR } from './run-hud';
import { REVIEW_SCREENS } from './scenarios';

const lang = process.argv[2] ?? 'en';
const cols = Number(process.argv[3] ?? 3);
const W = 576;
const H = 288;
const GAP = 12;
const shots = REVIEW_SCREENS.map((s) => path.join(OUT_DIR, lang, `${s.slug}.png`)).filter((f) => existsSync(f));
const rows = Math.ceil(shots.length / cols);
const out = new PNG({ width: cols * (W + GAP), height: rows * (H + GAP) });
for (let i = 0; i < out.data.length; i += 4) { out.data[i] = 40; out.data[i + 1] = 40; out.data[i + 2] = 40; out.data[i + 3] = 255; }
shots.forEach((file, i) => {
  const png = decodePng(readFileSync(file));
  const ox = (i % cols) * (W + GAP);
  const oy = Math.floor(i / cols) * (H + GAP);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (y * png.width + x) * 4;
    const d = ((oy + y) * out.width + ox + x) * 4;
    const a = png.data[s + 3];
    out.data[d] = 0; out.data[d + 1] = Math.round((png.data[s + 1] * a) / 255); out.data[d + 2] = 0; out.data[d + 3] = 255;
  }
});
const dest = path.join(OUT_DIR, `${lang}-sheet.png`);
writeFileSync(dest, PNG.sync.write(out));
console.log(dest);
