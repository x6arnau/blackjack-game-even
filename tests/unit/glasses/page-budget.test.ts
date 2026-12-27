import { expect, it } from 'vitest';
import { fallback, tableLayout } from '../../../src/glasses/layouts';
for (const layout of [fallback, tableLayout(false), tableLayout(true)]) {
  it('respects page and tile budgets for ' + layout.key, () => {
    const all = [...layout.text, ...layout.image];
    expect(new Set(all.map((c) => c.zOrderIndex)).size).toBe(all.length);
    expect(new Set(all.map((c) => c.containerID)).size).toBe(all.length);
    expect(layout.text.length).toBeLessThanOrEqual(8);
    expect(layout.image.length).toBeLessThanOrEqual(4);
    expect(layout.text.filter((c) => c.isEventCapture)).toHaveLength(1);
    for (const c of all) {
      expect(c.xPosition + c.width).toBeLessThanOrEqual(576);
      expect(c.yPosition + c.height).toBeLessThanOrEqual(288);
    }
    for (const d of layout.image) {
      expect(d.width).toBeLessThanOrEqual(288);
      expect(d.height).toBeLessThanOrEqual(144);
      expect(Math.min(d.width, d.height)).toBeGreaterThanOrEqual(20);
    }
  });
}
