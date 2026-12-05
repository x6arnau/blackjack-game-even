// Writes every sprite as a PNG for review (mockups, README, store art):
//   npx tsx scripts/render-sprites.ts [outDir]   (default tests/hud/out/sprites)
// Also writes 4× upscaled copies (suffix @4x) with the green phosphor palette for viewing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { GreyRaster } from '../src/glasses/raster/grey-raster';
import { renderHandRow, renderSplitImage, type SpriteCard } from '../src/glasses/raster/card-sprites';
import { EXPRESSIONS, renderDealtron } from '../src/glasses/raster/dealtron';
import { renderLogo } from '../src/glasses/raster/logo';
import { PERK_ART_IDS, renderPerkArt } from '../src/glasses/raster/perk-art';

const out = process.argv[2] ?? 'tests/hud/out/sprites';
mkdirSync(out, { recursive: true });

function save(name: string, r: GreyRaster): void {
  writeFileSync(join(out, `${name}.png`), Buffer.from(r.toPng()));
  // Green phosphor preview, 4× nearest-neighbour.
  const s = 4;
  const png = new PNG({ width: r.width * s, height: r.height * s });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const v = r.data[Math.floor(y / s) * r.width + Math.floor(x / s)] / 15;
      const i = (y * png.width + x) * 4;
      png.data[i] = Math.round(20 * v);
      png.data[i + 1] = Math.round(250 * v);
      png.data[i + 2] = Math.round(70 * v);
      png.data[i + 3] = 255;
    }
  }
  writeFileSync(join(out, `${name}@4x.png`), PNG.sync.write(png));
}

const c = (rank: NonNullable<SpriteCard>['rank'], suit: NonNullable<SpriteCard>['suit']): SpriteCard => ({ rank, suit });

save('logo', renderLogo());
for (const e of EXPRESSIONS) save(`bot-${e}`, renderDealtron(e));
for (const id of PERK_ART_IDS) save(`perk-${id}`, renderPerkArt(id, true));
save('perk-locked', renderPerkArt('lucky_streak', false));

save('row-dealer-hole', renderHandRow([c('K', 'S'), null]));
save('row-dealer-19', renderHandRow([c('K', 'S'), c('9', 'D'), null].slice(0, 2)));
save('row-player-soft18', renderHandRow([c('A', 'H'), c('7', 'D')]));
save('row-player-5', renderHandRow([c('2', 'C'), c('3', 'H'), c('10', 'D'), c('4', 'S'), c('2', 'D')]));
save('row-player-bj', renderHandRow([c('A', 'S'), c('K', 'H')]));
save('row-player-q-j', renderHandRow([c('Q', 'H'), c('J', 'C')]));
save('row-compact-14', renderHandRow(Array.from({ length: 14 }, (_, i) => c((['A', '2', '3', '4'] as const)[i % 4], (['S', 'H', 'D', 'C'] as const)[i % 4]))));
save('row-empty', renderHandRow([]));
save('row-dealer-ace-hole', renderHandRow([c('A', 'C'), null]));
save('row-dealer-17', renderHandRow([c('K', 'S'), c('7', 'C')]));
save('row-dealer-bust', renderHandRow([c('6', 'D'), c('10', 'C'), c('9', 'H')]));
save('row-player-20', renderHandRow([c('Q', 'H'), c('K', 'C')]));
save(
  'split-a',
  renderSplitImage([
    { cards: [c('8', 'S'), c('J', 'H')], label: '1', active: true, dim: 1 },
    { cards: [c('8', 'D'), c('5', 'S')], label: '3', active: false, dim: 0.5 },
  ]),
);
save(
  'split-b',
  renderSplitImage([
    { cards: [c('8', 'C'), c('3', 'H')], label: '2', active: false, dim: 0.5 },
    null,
  ]),
);
console.log(`sprites written to ${out}`);
