import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { it, expect } from 'vitest';
import manifest from '../../../app.json';
import pkg from '../../../package.json';
import { README_SCREENS } from '../../hud/scenarios';
import { fileName, readmeTable } from '../../hud/screens';

it('keeps the manifest, pinned SDK and CLI packaging version consistent', () => {
  const sdk = pkg.dependencies['@evenrealities/even_hub_sdk'];
  expect(sdk).toMatch(/^\d+\.\d+\.\d+$/);
  expect(pkg.scripts.pack).toContain('--sdk-ver ' + sdk);
  expect(manifest.min_sdk_version).toBe(sdk);
  expect(manifest.name).toBe('Twenty One');
  expect(manifest.version).toBe(pkg.version);
  expect(manifest.permissions).toEqual([]);
  expect(manifest.supported_languages).toEqual(['en', 'es']);
  expect(manifest).not.toHaveProperty('min_app_version');
});

it('keeps visible, monochrome store layers and a transparent cover', () => {
  for (const layer of ['foreground', 'background']) {
    const { data } = PNG.sync.read(readFileSync('docs/store/' + layer + '.png'));
    const levels = new Set<number>();
    let clear = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) {
        clear++;
        continue;
      }
      if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) throw Error(layer + ' contains color');
      levels.add(data[i]);
    }
    expect(levels.size).toBeGreaterThan(1);
    if (layer === 'foreground') expect(clear).toBeGreaterThan(0);
  }
});

it('ships the current bilingual gallery with the original G2 dimensions and transparency', () => {
  expect(readFileSync('README.md', 'utf8').replaceAll('\r\n', '\n')).toContain(readmeTable());
  for (const lang of manifest.supported_languages) {
    README_SCREENS.forEach(({ slug }, i) => {
      const png = PNG.sync.read(readFileSync('docs/screenshots/' + lang + '/' + fileName(i, slug)));
      expect([png.width, png.height]).toEqual([576, 288]);
      const alpha = png.data.filter((_, n) => n % 4 === 3);
      expect(alpha.includes(0)).toBe(true);
      expect(alpha.some((v) => v > 0)).toBe(true);
    });
  }
});
