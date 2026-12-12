// Writes the install QR codes shown in the README:
//   npm run make:qr                      → docs/qr/github-pages.png (the hosted web build)
//   npm run make:qr -- --evenhub <url>   → also docs/qr/even-hub.png (the Even Hub listing)
// Black modules on white with a 4-module quiet zone, so any scanner (the Even app's Scan QR
// included) reads it on GitHub's light and dark themes alike.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';

/** The web build deployed by .github/workflows/deploy.yml (GitHub Pages). */
export const PAGES_URL = 'https://x6arnau.github.io/blackjack-game-even/';
export const QR_DIR = 'docs/qr';

export async function makeQr(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 4,
    scale: 8,
    color: { dark: '#000000ff', light: '#ffffffff' },
  });
}

async function main(): Promise<void> {
  mkdirSync(QR_DIR, { recursive: true });
  const targets: Array<[string, string]> = [['github-pages.png', PAGES_URL]];
  const i = process.argv.indexOf('--evenhub');
  if (i >= 0) {
    const url = process.argv[i + 1];
    if (!url || !/^https:\/\//.test(url)) throw new Error('--evenhub needs an https:// URL');
    targets.push(['even-hub.png', url]);
  }
  for (const [file, url] of targets) {
    writeFileSync(path.join(QR_DIR, file), await makeQr(url));
    console.log(`${QR_DIR}/${file} → ${url}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? '')) void main();
