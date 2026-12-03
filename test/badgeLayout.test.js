import { describe, expect, it } from 'vitest';
import { layoutBadges } from '../src/badgeLayout.js';

const W = 450; // 800 - 280 - 8 - 62
const H = 116; // 600 - 84 - 4 - 396 (deepest box, no kills block)

describe('layoutBadges', () => {
  it('keeps the original row for up to 7 badges', () => {
    for (let n = 1; n <= 7; n++) {
      const l = layoutBadges(n, W, H);
      expect(l.size).toBe(48);
      expect(l.gap).toBe(16);
      l.positions.forEach((p, i) => {
        expect(p).toEqual({ x: 24 + i * 64, y: 24 });
      });
    }
  });

  it('fits every badge inside the box for N=1..24 at several widths/heights', () => {
    for (const [w, h] of [
      [W, H],
      [W + 44, H],
      [W, 96],
    ]) {
      for (let n = 1; n <= 24; n++) {
        const l = layoutBadges(n, w, h);
        expect(l.positions).toHaveLength(n);
        for (const p of l.positions) {
          expect(p.x + l.size / 2).toBeLessThanOrEqual(w);
          expect(p.y + l.size / 2).toBeLessThanOrEqual(h);
          expect(l.size).toBeGreaterThanOrEqual(28);
        }
      }
    }
  });

  it('does not overlap badges', () => {
    const l = layoutBadges(24, W, H);
    const keys = new Set(l.positions.map((p) => `${p.x},${p.y}`));
    expect(keys.size).toBe(24);
  });
});
