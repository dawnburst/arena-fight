import { describe, expect, it } from 'vitest';
import { gridMove } from '../src/gridNav.js';

describe('gridMove (Monsters card grid)', () => {
  const N = 14;
  const C = 5;
  it('moves a whole row on Up/Down', () => {
    expect(gridMove(0, N, C, 'down')).toBe(5);
    expect(gridMove(5, N, C, 'down')).toBe(10);
    expect(gridMove(10, N, C, 'up')).toBe(5);
  });
  it('ragged last row selects the last card', () => {
    expect(gridMove(9, N, C, 'down')).toBe(13);
  });
  it('does not move with no row below or above (no wrap)', () => {
    expect(gridMove(13, N, C, 'down')).toBe(13);
    expect(gridMove(2, N, C, 'up')).toBe(2);
  });
  it('Left/Right wrap by one', () => {
    expect(gridMove(0, N, C, 'left')).toBe(13);
    expect(gridMove(13, N, C, 'right')).toBe(0);
    expect(gridMove(4, N, C, 'right')).toBe(5);
  });
  it('works on the bosses sub-grid by its own count', () => {
    for (const n of [1, 3, 5, 7, 10]) {
      for (let i = 0; i < n; i++) {
        for (const d of ['up', 'down', 'left', 'right']) {
          const r = gridMove(i, n, C, d);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThan(n);
        }
      }
    }
    expect(gridMove(3, 7, C, 'down')).toBe(6);
    expect(gridMove(0, 3, C, 'down')).toBe(0);
  });
});
