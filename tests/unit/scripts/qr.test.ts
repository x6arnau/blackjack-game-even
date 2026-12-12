import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { makeQr, PAGES_URL } from '../../../scripts/make-qr';

function decode(buf: Buffer): string | null {
  const png = PNG.sync.read(buf);
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
}

describe('install QR', () => {
  it('encodes the GitHub Pages URL', async () => {
    expect(decode(await makeQr(PAGES_URL))).toBe(PAGES_URL);
  });

  it('docs/qr/github-pages.png is the generated QR and decodes to the hosted build', async () => {
    const committed = readFileSync('docs/qr/github-pages.png');
    expect(decode(committed)).toBe(PAGES_URL);
    expect(committed.equals(await makeQr(PAGES_URL))).toBe(true);
  });

  it('the README shows the QR next to the URL', () => {
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain('docs/qr/github-pages.png');
    expect(readme).toContain(PAGES_URL);
  });
});
