import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { checkIcon, makeIcon } from '../../../scripts/make-icon';

describe('store icon', () => {
  it('generated icon follows the Even Hub rules', () => {
    expect(checkIcon(makeIcon())).toEqual([]);
  });

  it('public/icon.png is the generated icon', () => {
    expect(checkIcon(readFileSync('public/icon.png'))).toEqual([]);
    expect(readFileSync('public/icon.png').equals(makeIcon())).toBe(true);
  });

  it('every row is stored unfiltered (filter type 0), as the Even Hub portal check expects', () => {
    const buf = readFileSync('public/icon.png');
    const idat: Buffer[] = [];
    for (let o = 8; o < buf.length; ) {
      const len = buf.readUInt32BE(o);
      if (buf.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
      o += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const stride = 24 * 4 + 1;
    for (let y = 0; y < 24; y++) {
      expect(raw[y * stride], `row ${y} filter`).toBe(0);
      // Raw bytes, no decoding: every pixel is #F4F4F4FF or 00000000.
      for (let x = 0; x < 24; x++) {
        const px = Array.from(raw.subarray(y * stride + 1 + x * 4, y * stride + 5 + x * 4)).join(',');
        expect(['244,244,244,255', '0,0,0,0'], `pixel ${x},${y}`).toContain(px);
      }
    }
  });

  it('keeps the 2-px padding of the Even design guidelines (nothing lit on the outer 2 px)', () => {
    const png = PNG.sync.read(readFileSync('public/icon.png'));
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        if (x >= 2 && x < 22 && y >= 2 && y < 22) continue;
        expect(png.data[(y * 24 + x) * 4 + 3], `pixel ${x},${y}`).toBe(0);
      }
    }
  });
});
