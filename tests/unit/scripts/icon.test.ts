import { readFileSync } from 'node:fs';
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
});
