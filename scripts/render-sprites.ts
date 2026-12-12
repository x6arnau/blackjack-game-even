// Writes every sprite as a PNG for review (mockups, README, store art):
//   npx tsx scripts/render-sprites.ts [outDir]   (default tests/hud/out/sprites)
// Also writes 4× upscaled copies (suffix @4x) with the green phosphor palette for viewing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { GreyRaster } from '../src/glasses/raster/grey-raster';
import { renderCascade, renderSplitColumns, type SpriteCard } from '../src/glasses/raster/card-sprites';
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

save('cascade-dealer-hole', renderCascade([c('K', 'S'), null]));
save('cascade-dealer-ace-hole', renderCascade([c('A', 'C'), null]));
save('cascade-dealer-bust', renderCascade([c('6', 'D'), c('10', 'C'), c('K', 'H')]));
save('cascade-player-soft18', renderCascade([c('A', 'H'), c('7', 'D')]));
save('cascade-player-bj', renderCascade([c('A', 'S'), c('K', 'H')]));
save('cascade-player-qj', renderCascade([c('Q', 'H'), c('J', 'C')]));
save('cascade-player-5', renderCascade([c('2', 'C'), c('3', 'H'), c('10', 'D'), c('4', 'S'), c('2', 'D')]));
save('cascade-player-8', renderCascade([c('A', 'C'), c('2', 'H'), c('A', 'D'), c('3', 'S'), c('2', 'D'), c('A', 'H'), c('2', 'S'), c('4', 'C')]));
save('cascade-empty', renderCascade([]));
save('cascade-dealer-header', renderCascade([c('10', 'C'), null], { dealerValue: '10' }));
save(
  'split-a',
  renderSplitColumns([
    { cards: [c('8', 'S'), c('J', 'H')], label: '1', active: true, dim: 1, value: '18', bet: 10 },
    { cards: [c('8', 'D'), c('5', 'S'), c('6', 'C')], label: '2', active: false, dim: 0.3, value: '19', bet: 20, doubled: true },
  ]),
);
save(
  'split-b',
  renderSplitColumns([
    { cards: [c('8', 'C'), c('3', 'H')], label: '3', active: false, dim: 1, value: '+10', bet: 10 },
    null,
  ]),
);
console.log(`sprites written to ${out}`);
