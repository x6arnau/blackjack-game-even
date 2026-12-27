import { it, expect } from 'vitest';
import { Framebuffer } from 'g2-kit/core';
import { PNG } from 'pngjs';
import { drawHand } from '../../../src/glasses/raster/card-sprites';
import { encodeGreyPng } from '../../../src/glasses/raster/grey-raster';

it('distinguishes all cards in monochrome and encodes a valid grayscale tile', () => {
  const tiles = new Set();
  for (let i = 0; i < 52; i++) {
    const f = new Framebuffer(288, 144);
    drawHand(f, [i], false);
    const bytes = Buffer.from(encodeGreyPng(f.data, f.width, f.height));
    const decoded = PNG.sync.read(bytes);
    expect([decoded.width, decoded.height]).toEqual([288, 144]);
    tiles.add(bytes.toString('base64'));
  }
  expect(tiles.size).toBe(52);
});
it('dims the inactive split and handles unusually long hands', () => {
  const f = new Framebuffer(246, 144);
  drawHand(f, Array(15).fill(0), false, false);
  expect(Math.max(...f.data)).toBe(6);
});
